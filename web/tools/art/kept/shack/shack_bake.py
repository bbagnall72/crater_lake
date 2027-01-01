"""Pack rectangular islands and bake irradiance in linear space."""

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image, ImageFilter


def charts(faces):
    islands = {}
    for i, (_, uv, _, w, h, _) in enumerate(faces):
        if uv[0][0] < 9 or (i - start) % 40 == 0:
            start = i
            islands[i] = []
        islands[start].append(i)
    order = sorted(islands, key=lambda i: -faces[i][4])
    for density in range(55, 5, -1):
        x = y = row = 0
        coords = {}
        for i in order:
            w, h = [max(2, round(v * density)) for v in faces[i][3:5]]
            if x + w + 4 > 1024:
                x = 0
                y += row
                row = 0
            for j in islands[i]:
                coords[j] = [
                    ((x + 2.5 + u * (w - 1)) / 1024, (y + 2.5 + v * (h - 1)) / 1024) for u, v in faces[j][2]
                ]
            x += w + 4
            row = max(row, h + 4)
        if y + row <= 1024:
            print("pixels/m", density, flush=True)
            return coords
    raise ValueError("atlas full")


def mesh(name, faces):
    data = bpy.data.meshes.new(name)
    points = [(p.x + 8.6, 10.2 - p.z, p.y) for f in faces for p in f[0]]
    data.from_pydata(points, [], [range(i, i + 4) for i in range(0, len(points), 4)])
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (0.29, 0.22, 0.16, 1)
    data.materials.append(mat)
    if name == "props":
        return obj
    coords = charts(faces)
    data.uv_layers.new(name="Grain")
    data.uv_layers.new(name="Light")
    grain, light = data.uv_layers
    for i, (_, uv, _, _, _, tint) in enumerate(faces):
        for j, (u, v) in enumerate(uv):
            grain.data[i * 4 + j].uv = (u, 1 - v)
            light.data[i * 4 + j].uv = coords[i][j]
    color = data.color_attributes.new(name="Tint", type="BYTE_COLOR", domain="CORNER")
    for i, f in enumerate(faces):
        for j in range(4):
            color.data[i * 4 + j].color = (min(1, f[5] * 0.84),) * 3 + (1,)
    data.uv_layers.active_index = 1
    return obj


def bake(art, obj, name, samples):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    nodes = obj.data.materials[0].node_tree.nodes
    node = nodes.new("ShaderNodeTexImage")
    nodes.active = node
    image = bpy.data.images.new(name, 1024, 1024, float_buffer=True)
    image.colorspace_settings.name = "Non-Color"
    node.image = image
    bpy.context.scene.cycles.samples = samples
    bpy.ops.object.bake(
        type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=2, margin_type="EXTEND", uv_layer="Light"
    )
    pixels = np.array(image.pixels[:]).reshape(1024, 1024, 4)[::-1, :, :3]
    print(name, np.percentile(pixels, [25, 50, 90, 99, 100]), flush=True)
    # Square-root encoding preserves the low light in the back room.
    rgb = Image.fromarray((255 * np.sqrt(np.clip(pixels / 2, 0, 1))).astype("uint8"))
    rgb.filter(ImageFilter.GaussianBlur(0.72)).save(art / ("shack-" + name + ".webp"), quality=93)
    nodes.remove(node)


def build(art, layout, outside, inside, blockers, unity=None):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.max_bounces = 4
    world = scene.world = bpy.data.worlds.new("Afternoon")
    world.use_nodes = True
    sky = world.node_tree.nodes.get("Background")
    sky.inputs[0].default_value = (0.5, 0.52, 0.56, 1)
    bpy.ops.object.light_add(type="SUN")
    sun = bpy.context.object
    x, y, z = layout["sun"]
    sun.rotation_euler = Vector((x, -z, y)).to_track_quat("Z", "Y").to_euler()
    sun.data.color = (0.82, 0.74, 0.62)
    sun.data.energy = 3.14
    sun.data.angle = 0.05
    mesh("props", blockers)
    outer = mesh("Outside", outside)
    inner = mesh("Inside", inside)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in (outer, inner):
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str((unity or art / "shack.glb").resolve()),
        use_selection=True,
        export_materials="NONE",
        export_normals=unity is not None,
        export_vertex_color="ACTIVE",
        export_active_vertex_color_when_no_material=True,
    )
    if unity is not None:
        return
    bake(art, outer, "day", 16)
    # Soft sky fill through the broken west sash and reflected sunlight from the floor.
    sun.data.energy = 6
    bpy.ops.object.light_add(type="AREA", location=(8.5, 6.88, 1.73))
    window = bpy.context.object
    window.rotation_euler = Vector((1, -0.25, -0.54)).to_track_quat("-Z", "Y").to_euler()
    window.data.size = 0.78
    window.data.energy = 7
    window.data.color = (1, 0.81, 0.59)
    bpy.ops.object.light_add(type="POINT", location=(9.74, 6.48, 0.48))
    bounce = bpy.context.object.data
    bounce.energy = 2.3
    bounce.shadow_soft_size = 0.65
    bounce.color = (1, 0.62, 0.31)
    # Project narrow shafts from gaps in the west siding onto the south wall.
    # Keep the backing solid for visibility and collision tests.
    shafts = []
    for height, north in [(2.59, 5.27), (2.33, 5.26), (2.12, 5.24)]:
        bpy.ops.object.light_add(type="SPOT", location=(8.82, north, height))
        shaft = bpy.context.object
        shaft.rotation_euler = Vector((-x, z, -y)).to_track_quat("-Z", "Y").to_euler()
        shaft.data.spot_size = 0.104
        shaft.data.spot_blend = 0.55
        shaft.data.shadow_soft_size = 0.012
        shaft.data.color = sun.data.color
        shaft.data.energy = 290
        shafts.append(shaft)
    bake(art, inner, "room", 40)
    for shaft in shafts:
        shaft.data.energy = 0
    bounce.energy = window.data.energy = 0
    sun.data.energy = 0
    sky.inputs[1].default_value = 0
    bpy.ops.object.light_add(type="POINT", location=(14.45, 6.9, 2.07))
    lamp = bpy.context.object.data
    lamp.color = (1, 0.69, 0.35)
    lamp.energy = 29
    lamp.shadow_soft_size = 0.12
    bake(art, inner, "lamp", 24)

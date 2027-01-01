"""One OpenGame person, light enough for the headset: python3 prepare.py in.glb out.glb triangles

Faces and hands are worth more triangles than trousers. What is lost in shape comes back from a bake: colour, and the folds and
wrinkles as soft light of a room, in one picture. The skeleton keeps its names, so every OpenGame move still fits.
"""
import sys
import bpy, bmesh
import numpy as np
from mathutils import Vector

source, target, count = sys.argv[1], sys.argv[2], int(sys.argv[3])
SIZE = 1024
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source, merge_vertices=True)
scene = bpy.context.scene
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
high = max(meshes, key=lambda o: len(o.data.polygons))
for o in meshes:
    if o != high: bpy.data.objects.remove(o)
for action in list(bpy.data.actions): bpy.data.actions.remove(action)
low = high.copy(); low.data = high.data.copy(); scene.collection.objects.link(low)
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active = low; low.select_set(True)
b = bmesh.new(); b.from_mesh(low.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5); b.to_mesh(low.data); b.free()
while low.data.uv_layers: low.data.uv_layers.remove(low.data.uv_layers[0])
if low.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
fine = {g.index for g in low.vertex_groups if 'Head' in g.name or 'Hand' in g.name}
keep = low.vertex_groups.new(name='keep')
for v in low.data.vertices:
    keep.add([v.index], .25 if any(g.group in fine and g.weight > .5 for g in v.groups) else 1, 'REPLACE')
low.data.calc_loop_triangles()
fewer = low.modifiers.new('fewer', 'DECIMATE'); fewer.ratio = count / len(low.data.loop_triangles)
fewer.vertex_group = 'keep'; fewer.vertex_group_factor = 1
low.modifiers.move(len(low.modifiers) - 1, 0); bpy.ops.object.modifier_apply(modifier='fewer')
low.vertex_groups.remove(low.vertex_groups['keep']); bpy.ops.object.shade_smooth()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.3, island_margin=.003); bpy.ops.object.mode_set(mode='OBJECT')

paint = bpy.data.materials.new('person'); paint.use_nodes = True
nodes, links = paint.node_tree.nodes, paint.node_tree.links
low.data.materials.clear(); low.data.materials.append(paint)
for o in (high, low):
    for m in o.modifiers: m.show_render = m.show_viewport = False
for material in high.data.materials:  # metal hides colour from a colour bake
    for node in material.node_tree.nodes:
        if node.type == 'BSDF_PRINCIPLED':
            for link in list(node.inputs['Metallic'].links): material.node_tree.links.remove(link)
            node.inputs['Metallic'].default_value = 0

world = scene.world = bpy.data.worlds.new('room'); world.use_nodes = True
sky = world.node_tree.nodes.get('Background') or world.node_tree.nodes.new('ShaderNodeBackground')
sky.inputs[0].default_value = (1, .86, .70, 1); sky.inputs[1].default_value = .62
top = max((high.matrix_world @ Vector(c)).z for c in high.bound_box)
for at, power in (((.6, -1.5, top + .35), 46), ((-1.2, 1.1, top + .2), 20)):
    lamp = bpy.data.lights.new('lamp', 'AREA'); lamp.energy = power; lamp.size = .9; lamp.color = (1, .80, .58)
    o = bpy.data.objects.new('lamp', lamp); scene.collection.objects.link(o); o.location = at
    o.rotation_euler = (Vector((0, 0, top * .62)) - o.location).to_track_quat('-Z', 'Y').to_euler()
scene.render.engine = 'CYCLES'; scene.cycles.samples = 48; scene.cycles.use_denoising = False
bake = scene.render.bake
bake.use_selected_to_active = True; bake.cage_extrusion = .02; bake.max_ray_distance = .05; bake.margin = 0
image = bpy.data.images.new('person', SIZE, SIZE)
picture = nodes.new('ShaderNodeTexImage'); picture.image = image; nodes.active = picture
high.select_set(True)
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR', 'DIRECT', 'INDIRECT'})

# Where no ray met the original (between fingers, under a hem) the bake stays empty: spread what is next to it.
pixels = np.array(image.pixels[:], dtype=np.float32).reshape(SIZE, SIZE, 4)
known = pixels[..., :3].max(-1) > .004
for _ in range(64):
    total, near = np.zeros((SIZE, SIZE, 3), np.float32), np.zeros((SIZE, SIZE), np.float32)
    for step, axis in ((1, 0), (-1, 0), (1, 1), (-1, 1)):
        beside = np.roll(known, step, axis)
        total += np.roll(pixels[..., :3], step, axis) * beside[..., None]; near += beside
    fresh = ~known & (near > 0)
    pixels[fresh, :3] = total[fresh] / near[fresh][:, None]
    known |= fresh
pixels[..., 3] = 1
image.pixels[:] = pixels.ravel(); image.pack()
links.new(picture.outputs[0], nodes['Principled BSDF'].inputs['Base Color'])
for o in [o for o in bpy.data.objects if o.type == 'LIGHT'] + [high]: bpy.data.objects.remove(o)
for m in low.modifiers: m.show_render = m.show_viewport = True
bpy.ops.export_scene.gltf(filepath=target, export_image_format='JPEG', export_jpeg_quality=86, export_tangents=False, export_animations=False)
low.data.calc_loop_triangles(); print(target, len(low.data.loop_triangles), 'triangles')

import bpy
from mathutils import Vector, kdtree
from pathlib import Path
from motion import animate

scale = 1 / 360


def point(x, y, d=0):
    return Vector((x, -d, 701 - y)) * scale


def smooth_joins(mesh, joins):
    # Filter normals in rest space across the separate skinned panels.
    tree = kdtree.KDTree(len(joins))
    for i in joins:
        tree.insert(mesh.vertices[i].co, i)
    tree.balance()
    normals = [v.normal.copy() for v in mesh.vertices]
    result = normals.copy()
    radius = 22 * scale
    for i in joins:
        nearby = tree.find_range(mesh.vertices[i].co, radius)
        if any(joins[j] != joins[i] for _, j, _ in nearby):
            average = Vector()
            for _, j, dist in nearby:
                average += normals[j] * (1 - dist / radius) ** 2
            result[i] = average.normalized()
    mesh.normals_split_custom_set_from_vertices(result)


def build(name, parts, uv):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    bpy.ops.object.armature_add(enter_editmode=True)
    rig = bpy.context.object
    bones = rig.data.edit_bones
    bones.remove(bones[0])

    # Parallel rest axes allow the same local rotations on both sides.
    def bone(name, x, y, parent=None, d=0):
        b = bones.new(name)
        b.head = point(x, y, d)
        b.tail = b.head + Vector((0, 0, 0.05))
        if parent:
            b.parent = bones[parent]

    bone("hips", 0, 405)
    bone("spine", 0, 350, "hips")
    bone("chest", 0, 260, "spine")
    bone("neck", 0, 167, "chest")
    bone("head", 0, 137, "neck")
    for s, side in [(-1, "R"), (1, "L")]:
        bone("shoulder" + side, 40 * s, 185, "chest")
        bone("arm" + side, 78 * s, 195, "shoulder" + side)
        bone("lower" + side, 147 * s, 251, "arm" + side)
        bone("hand" + side, 215 * s, 312, "lower" + side)
        for g in ["digits", "index"]:
            bone(g + side, 237 * s, 326, "hand" + side)
        bone("tips" + side, 246 * s, 337, "digits" + side)
        bone("thigh" + side, 36 * s, 405, "hips")
        bone("shin" + side, 42 * s, 537, "thigh" + side)
        bone("foot" + side, 45 * s, 665, "shin" + side)
        bone("toe" + side, 45 * s, 688, "foot" + side, 38)
    bpy.ops.object.mode_set(mode="OBJECT")
    verts, faces, coords, weights = [], [], [], []
    joins = {}
    blink, mouth, relaxed = [], [], []
    for (kind, r, b), panel in zip(parts, uv):
        n = r.shape[1]
        base = len(verts)
        for j, ring in enumerate(r):
            for i, (x, y, d) in enumerate(ring):
                # Keep the sleeve cap under the line from collar to deltoid.
                if kind == "sleeve" and name != "bev":
                    y = max(y, 144 + 0.46 * abs(x))
                if kind == "shirt" and y < 205:
                    y = max(y, 143 + 0.56 * abs(x))
                p = point(x, y, d)
                correct = max(0, 1 - abs(y - 182) / 28) if kind == "sleeve" and name != "bev" else 0
                offset = Vector((0, 0, -0.012 * correct))
                if kind == "sleeve" and j == 2 and name.startswith("marshmallow"):
                    # Restore the cap diameter lost to the shoulder/arm blend.
                    offset.x = (x - ring[:, 0].mean()) * 0.37 * scale
                relaxed.append(p + offset)
                if kind in ("neck", "shirt", "sleeve", "head") and 110 < y < 244:
                    joins[len(verts)] = kind
                verts.append(p)
                side = b[-1]
                w = {b: 1}

                def blend(a, b, t):
                    t = max(0, min(1, t))
                    return {a: 1 - t, b: t}

                if kind == "shirt":
                    w = (
                        blend("chest", "spine", (y - 245) / 75)
                        if y < 320
                        else blend("spine", "hips", (y - 320) / 65)
                    )
                if kind == "shirt" and y < 250 and abs(x) > 50:
                    shoulder = "shoulder" + ("L" if x > 0 else "R")
                    w = blend("chest", shoulder, (abs(x) - 50) / 36)
                if kind == "skirt":
                    drop = min(1, max(0, (y - 365) / 54))
                    left = min(1, max(0, 0.5 + x / 75))
                    w = {"hips": 1 - drop, "thighL": left * drop, "thighR": (1 - left) * drop}
                if kind == "leg":
                    w = (
                        blend("hips", b, (y - 381) / 40)
                        if y < 470
                        else blend(b, "shin" + side, (y - 518) / 38)
                    )
                if kind == "sleeve":
                    u = ring[:, 1].mean()
                    w = (
                        blend("shoulder" + side, b, (u - 181) / 35)
                        if u < 225
                        else blend(b, "lower" + side, (u - 231) / 39)
                    )
                if kind == "finger" and not b.startswith("hand"):
                    w = blend("hand" + side, b, j / 1.5)
                    if b.startswith("digits") and j >= 2:
                        w = blend(b, "tips" + side, (j - 2) / 0.9)
                if kind == "boot":
                    w = blend(b, "toe" + side, (d - 32) / 24)
                weights.append(w)
                face = d > 25 and kind in ["head", "beard"]
                lid = kind == "head" and face and 5 < abs(x) < 24 and 99 <= y <= 104
                blink.append(p + Vector((0, 0, (y - 104) * scale if lid else 0)))
                mouth.append(p + Vector((0, 0, -0.012 if face and y >= 130 and abs(x) < 17 else 0)))
                if j:
                    a = base + j * n + i
                    c = base + j * n + (i + 1) % n
                    faces.append((a - n, a, c, c - n))
                    coords.extend([panel[j - 1][i], panel[j][i], panel[j][i + 1], panel[j - 1][i + 1]])
    print("Triangles", len(faces) * 2)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.polygons.foreach_set("use_smooth", [True] * len(faces))
    smooth_joins(mesh, joins)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    obj.parent = rig
    obj.modifiers.new("Skin", "ARMATURE").object = rig
    for b in rig.data.bones:
        obj.vertex_groups.new(name=b.name)
    for i, w in enumerate(weights):
        for b, v in w.items():
            if v:
                obj.vertex_groups[b].add([i], v, "REPLACE")
    obj.shape_key_add(name="Basis")
    for key, values in [("blink", blink), ("mouth", mouth), ("relax", relaxed)]:
        shape = obj.shape_key_add(name=key)
        shape.value = 0
        for v, p in zip(shape.data, values):
            v.co = p
    layer = mesh.uv_layers.new()
    for i, v in enumerate(coords):
        layer.data[i].uv = v
    mat = bpy.data.materials.new("Cloth")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(Path(f"tests/out/atlas-{name}.png").resolve()))
    mat.node_tree.links.new(tex.outputs[0], nodes.get("Principled BSDF").inputs[0])
    mesh.materials.append(mat)

    def export(file, **options):
        bpy.ops.export_scene.gltf(
            filepath=str(Path("src/objects", file + ".glb").resolve()),
            export_normals=True,
            export_morph_normal=False,
            export_image_format="WEBP",
            export_image_quality=94,
            **options,
        )

    export(name, export_animations=False)
    if name != "camping":
        return
    bpy.data.objects.remove(obj, do_unlink=True)
    animate(rig, scene)
    export(
        "people_actions",
        export_animation_mode="ACTIONS",
        export_force_sampling=True,
        export_def_bones=False,
        export_armature_object_remove=False,
    )

"""Run with /opt/blend/bin/python tools/art/widow.py from web."""
import bpy, bmesh

import numpy as np
from PIL import Image
from pathlib import Path
from tempfile import TemporaryDirectory
from mathutils.bvhtree import BVHTree

from math import sin, cos, pi
from mathutils import Vector as V

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
verts, faces, weights, coords = [], [], [], []
tau = 2 * pi


atlas = Image.new("RGB", (1024, 1024))
front, back = [
    np.array(Image.open("../docs/art_reference/03.Widower" + suffix + ".jpeg"), float)
    for suffix in (" front", ".back")
]


def panel(box, sample):
    x, y, w, h = box
    v, u = np.mgrid[-3 : h + 3, -3 : w + 3]
    rgb = sample(np.clip(u / (w - 1), 0, 1), np.clip(v / (h - 1), 0, 1))
    atlas.paste(Image.fromarray(np.clip(rgb, 0, 255).astype("uint8")), (x - 3, y - 3))


def photo(im, x, y):
    return im[np.rint(y).astype(int), np.rint(x).astype(int)]


def flowers(x, y):
    """Flannel for as far as one likes, out of an even piece of her back, turned over at its edges."""
    wave = lambda n, size: abs((n / size) % 2 - 1) * size
    return photo(back, 392 + wave(x, 84), 420 + wave(y, 120)) * [0.97, 1.0, 1.04]


def project(u, v, head=False):
    t = u * tau
    blend = np.clip(0.5 + np.sin(t) * 2.6, 0, 1)[..., None]
    if head:
        f = photo(front, 432 - 49 * np.cos(t), 121 + 128 * v)
        b = photo(back, 432 + 45 * np.cos(t), 148 + 109 * v)
    else:
        f = photo(front, 432 - (100 + 28 * v) * np.cos(t), 279 + 680 * v)
        b = photo(back, 432 + (100 + 26 * v) * np.cos(t), 297 + 638 * v)
    rgb = b + (f - b) * blend
    if head:
        return rgb
    # Match the exposure of the two photographs at the armhole.
    seam = np.clip((abs(np.cos(t)) - .44) * 4, 0, 1) * np.clip((.29-v)*11, 0, 1)
    return rgb + (flowers(u * 640, v * 660) - rgb) * seam[..., None] * .94


dress = (4, 4, 1016, 650)
face = (4, 664, 400, 192)
arm = (414, 664, 600, 202)
hair = (4, 870, 244, 147)
skin = (260, 880, 174, 132)
shoe = (446, 880, 120, 120)
panel(dress, project)
panel(face, lambda u, v: project(u, v, True))


def flannel(u, v):
    cloth = photo(back, 476 + 48 * v, 340 + 360 * u)
    sleeve = photo(back, 550 + 172 * u, 332 + 19 * u + 46 * v)
    blend = np.clip((u - 0.12) * 3, 0, 1)[..., None]
    rgb = cloth * (1 - blend) + sleeve * blend
    return rgb + (flowers(u * 330, v * 260) - rgb) * np.clip(1.5 - u * 5, 0, 1)[..., None]


panel(arm, flannel)


def pale(u, v):
    neck = photo(front, 412 + 42 * u, 254 + 24 * v).mean(-1, keepdims=True)
    return np.array([224, 178, 156]) * (0.8 + 0.2 * neck / neck.mean())


panel(skin, pale)
panel(shoe, lambda u, v: photo(front, 353 + 42 * u, 1051 + 27 * v))


def curler(u, v):
    top = np.array(Image.open("../docs/art_reference/03.Widower.top.jpeg"), float)
    strands = photo(top, 553 + 43 * u, 308 + 30 * v)
    edge = abs(u - 0.5)
    return np.where(
        (edge > 0.44)[..., None], [111, 61, 60], np.where((edge > 0.285)[..., None], [229, 169, 174], strands)
    )


panel(hair, curler)
work = TemporaryDirectory()
texture = str(Path(work.name) / "widow.png")
atlas.save(texture)


def uv(box, u, v, wrap=False):
    x, y, w, h = box
    return x + 0.5 + (w - 1) * u, y + 0.5 + (h - 1) * v, w - 1 if wrap else 0


def mix(a, b, t):
    t = max(0, min(1, t))
    return {a: 1 - t, b: t}


def drape(z):
    chain = ["hem", "skirt2", "skirt1", "hips", "spine", "chest"]
    for i, (a, b) in enumerate(zip([180, 400, 620, 810, 980], [400, 620, 810, 980, 1130])):
        if z <= b:
            return mix(chain[i], chain[i + 1], (z - a) / (b - a))
    return "chest"


def point(p, bone, uv=(0, 0)):
    verts.append(V(p) / 1000)
    weights.append({bone: 1} if isinstance(bone, str) else bone)
    coords.append(uv)
    return len(verts) - 1


def join(a, b, skip=()):
    for i in range(len(a)):
        if i not in skip:
            faces.append((a[i - 1], a[i], b[i], b[i - 1]))


def loft(rows, n, bone):
    last = None
    for j, (z, x, y, w, d) in enumerate(rows):
        ring = [
            point(
                (x + w * cos(t * tau / n), y + d * sin(t * tau / n), z),
                bone,
                (
                    uv(face, t / n, (1562 - z) / 234, True)
                    if bone == "head"
                    else uv(
                        shoe if bone == "feet" and len(rows) > 3 else skin,
                        0.5 + 0.45 * cos(t * tau / n),
                        1 - j / (len(rows) - 1),
                    )
                ),
            )
            for t in range(n)
        ]
        if last:
            join(last, ring)
        else:
            faces.append(ring[::-1])
        last = ring
    faces.append(last)


# Cross sections in millimetres, positive Y towards her face.
body = []
holes = {i % 48 for j in (0, 24) for i in range(j - 5, j + 7)}
for z, w, d, y in [
    (188, 224, 165, 0),
    (193, 226, 166, 0),
    (207, 224, 164, 0),
    (290, 221, 161, 0),
    (420, 215, 156, 0),
    (570, 210, 153, 0),
    (720, 205, 152, 0),
    (810, 204, 154, 0),
    (900, 193, 151, 1),
    (987, 184, 145, 3),
    (1050, 178, 144, 4),
    (1100, 176, 146, 6),
    (1140, 178, 148, 8),
    (1180, 181, 144, 10),
    (1220, 186, 135, 12),
    (1260, 190, 116, 15),
    (1290, 168, 94, 20),
    (1304, 135, 79, 24),
    (1313, 87, 68, 29),
    (1316, 70, 61, 30),
]:
    ring = []
    for i in range(48):
        t = tau * i / 48
        fold = (sin(12 * t + z * 0.002) + 0.47 * sin(19 * t - z * 0.003)) * min(7, max(1, (1210 - z) * 0.023))
        ring.append(
            point(
                ((w + fold) * cos(t), y + (d + fold) * sin(t), z + fold * 0.44),
                drape(z),
                uv(dress, i / 48, (1316 - z) / 1128, True),
            )
        )
    if body:
        join(body[-1], ring, holes if 1100 < z <= 1260 else ())
    body.append(ring)

armscye = {}
sleeves = {-1: [], 1: []}
for s in (-1, 1):

    def edge(row, j):
        return body[row][(j if s == 1 else 24 - j) % 48]

    last = (
        [edge(11, j) for j in range(-6, 6)]
        + [edge(i, 6) for i in range(11, 15)]
        + [edge(15, j) for j in range(6, -6, -1)]
        + [edge(i, -6) for i in range(15, 11, -1)]
    )
    for j, index in enumerate(last):
        armscye[index] = uv(arm, 0, 0.5 + 0.48 * sin(tau * (j - 6) / 32))
    tag = str(s)
    # The near forearm passes over the other at the sternum.
    if s > 0:
        path = [
            (201, 67, 1122, 73),
            (204, 89, 1072, 67),
            (202, 120, 1035, 62),
            (191, 164, 1006, 61),
            (174, 219, 994, 60),
            (153, 268, 1020, 61),
            (124, 311, 1033, 59),
            (88, 331, 1056, 56),
            (47, 337, 1084, 54),
            (6, 337, 1115, 52),
            (-36, 328, 1144, 50),
            (-80, 305, 1174, 48),
            (-117, 275, 1199, 46),
            (-150, 238, 1222, 43),
            (-174, 198, 1231, 41),
            (-184, 166, 1231, 40),
            (-185, 162, 1231, 41),
        ]
    else:
        path = [
            (202, 69, 1124, 76),
            (205, 88, 1081, 72),
            (205, 109, 1039, 69),
            (196, 132, 1001, 65),
            (177, 157, 974, 62),
            (149, 178, 964, 60),
            (115, 195, 966, 58),
            (80, 206, 980, 56),
            (44, 214, 1000, 54),
            (4, 217, 1024, 52),
            (-38, 216, 1051, 49),
            (-80, 223, 1095, 46),
            (-119, 231, 1133, 43),
            (-151, 224, 1160, 40),
            (-173, 209, 1171, 38),
            (-184, 191, 1175, 37),
            (-187, 187, 1176, 38),
        ]
    path = [(167, 14, 1197, 90), (183, 30, 1182, 86), (194, 52, 1161, 81)] + path
    centers = [V(row[:3]) for row in path]
    axis = V((1, 0, 0))
    for k, c in enumerate(centers):
        tangent = (centers[min(k + 1, len(path) - 1)] - centers[max(0, k - 1)]).normalized()
        if k:
            axis = previous.rotation_difference(tangent) @ axis
        else:
            axis = (axis - tangent * axis.dot(tangent)).normalized()
        previous = tangent
        across = axis.cross(tangent)
        ring = []
        for j in range(32):
            t = tau * (j - 6) / 32
            crease = (4 * sin(k * 2.7 + 2 * sin(t)) + 2 * sin(5 * t + k * 0.6)) if 2 < k < 17 else 0
            p = c + (path[k][3] + crease) * (-axis * cos(t) + across * sin(t))
            p.x *= s
            bone = (
                mix("shoulder" + tag, "upper" + tag, k / 4)
                if k < 5
                else (
                    mix("upper" + tag, "forearm" + tag, (k - 6) / 5)
                    if k < 15
                    else mix("forearm" + tag, "hand" + tag, (k - 16) / 5)
                )
            )
            ring.append(point(p, bone, uv(arm, (k + 1) / 20, 0.5 + 0.48 * sin(t))))
        join(last, ring)
        sleeves[s].append(ring)
        last = ring
    faces.append(last)
    # Compress the inside of each sleeve where it rests on the bodice.
    for k in range(9):
        for index in sleeves[s][k]:
            p = verts[index]
            d = ((p.x / 0.192) ** 2 + ((p.y - 0.006) / 0.157) ** 2) ** 0.5
            if d < 1:
                p.x /= d
                p.y = 0.006 + (p.y - 0.006) / d
    loft([(23, s * 73, 0, 33, 40), (110, s * 73, 0, 31, 36), (260, s * 73, 0, 47, 49)], 16, "feet")
    loft(
        [
            (1, s * 80, 42, 53, 117),
            (13, s * 80, 42, 57, 120),
            (38, s * 80, 45, 53, 111),
            (67, s * 80, 64, 42, 75),
            (79, s * 80, 64, 22, 39),
        ],
        20,
        "feet",
    )

loft([(1270, 0, 31, 58, 52), (1360, 0, 45, 54, 57), (1410, 0, 46, 63, 63)], 24, "neck")
loft(
    [
        (1328, 0, 97, 30, 36),
        (1352, 0, 74, 58, 75),
        (1390, 0, 61, 78, 98),
        (1440, 0, 55, 91, 104),
        (1500, 0, 49, 95, 98),
        (1546, 0, 48, 75, 69),
        (1562, 0, 48, 30, 35),
    ],
    32,
    "head",
)

# Relax the shoulder seams before fitting fingers against them.
neighbors = [set() for _ in verts]
for f in faces:
    for i, v in enumerate(f):
        neighbors[v].update([f[i - 1], f[(i + 1) % len(f)]])
shoulders = set(armscye)
for rings in sleeves.values():
    for row in rings[:4]:
        shoulders.update(row)
for _ in range(3):
    relaxed = {}
    for i in shoulders:
        mean = sum((verts[j] for j in neighbors[i]), V()) / len(neighbors[i])
        relaxed[i] = verts[i].lerp(mean, 0.48)
    for i, p in relaxed.items():
        verts[i] = p


def sweep(rows, n, bone):
    last = None
    for j, (c, axis, across) in enumerate(rows):
        ring = [
            point(
                c + axis * cos(tau * i / n) + across * sin(tau * i / n),
                bone,
                uv(hair if bone == "head" else skin, j / (len(rows) - 1), 0.5 + 0.47 * sin(tau * i / n)),
            )
            for i in range(n)
        ]
        if last:
            join(last, ring)
        else:
            faces.append(ring[::-1])
        last = ring
    faces.append(last)


for s in (-1, 1):
    tag = str(s)
    # Fit each digit to the opposite shoulder, leaving room for the finger pad.
    rings = sleeves[-s][:8]
    surface = BVHTree.FromPolygons(
        verts, [(a[i - 1], a[i], b[i], b[i - 1]) for a, b in zip(rings, rings[1:]) for i in range(32)]
    )

    def grip(a, h, width, depth):
        z = 1185 + s * (35 - 24 * sin(a)) + h
        radius = 89 - 0.12 * h
        c = V(
            (
                -s * (190 - 13 * s * sin(a) + radius * sin(a)),
                54 - 25 * s * sin(a) + radius * cos(a) - 0.63 * h,
                z,
            )
        )
        outward = V((-s * sin(a), cos(a), 0))
        if a < 0.2:
            c.y += 42 if s < 0 else 14
        else:
            hit, normal, _, _ = surface.find_nearest(c / 1000)
            if normal.dot(outward) < 0:
                normal.negate()
            c = hit * 1000 + normal * (depth + 3.6 + 2.5 * max(0, 1 - abs(a - 1.42) * 2))
            outward = normal
        return c, outward * depth, V((0, -0.45, 1)) * width

    first = len(verts)
    sweep(
        [
            grip(a, 0, w, d)
            for a, w, d in [(-0.28, 24, 14), (0.06, 29, 17), (0.51, 37, 18), (0.95, 38, 15), (1.19, 34, 12)]
        ],
        16,
        "hand" + tag,
    )
    for i, end in enumerate([2.26, 2.45, 2.49, 2.37]):
        h = (i - 1.5) * 18
        sweep(
            [
                grip(1.04 + (end - 1.04) * u, h * (1 + 0.18 * u) + 6 * u, 7.2 * r, 8.5 * r)
                for u, r in [(0, 1), (0.34, 1.07), (0.6, 0.94), (0.82, 0.92), (0.95, 0.78), (1, 0.34)]
            ],
            10,
            "fingers" + tag,
        )
    sweep(
        [
            grip(a, h, w, w)
            for a, h, w in [(0.12, 19, 14), (0.45, 34, 13), (0.76, 45, 11), (0.98, 50, 9), (1.06, 51, 5)]
        ],
        10,
        "fingers" + tag,
    )

    # Keep the palm and fingertips outside the cloth between knuckles.
    for i in range(first, len(verts)):
        hit, n, _, distance = surface.find_nearest(verts[i])
        if n.x * (-s) < 0 and abs(n.x) > 0.3:
            n.negate()
        if distance < 0.008 and (verts[i] - hit).dot(n) < 0.002:
            verts[i] = hit + n * 0.002

# Ribbed binding at the neck.
last = body[-1]
for z, w, d in [(1320, 72, 63), (1326, 70, 61), (1325, 63, 57)]:
    ring = []
    for i in range(48):
        t = tau * i / 48
        ring.append(
            point((w * cos(t), 30 + d * sin(t), z - 3 * sin(t)), "chest", uv(dress, i / 48, 0.018, True))
        )
    join(last, ring)
    last = ring

# Wound hair with recessed ends.
for level in range(3):
    for side in (-2, -1, 0, 1, 2):
        a = side * 0.86
        radius = [86, 97, 84][level]
        center = V(
            (radius * sin(a), 43 - radius * cos(a), 1401 + 62 * level + 5 * abs(side) + 3 * sin(side + level))
        )
        axis = V((cos(a * 1.34), sin(a * 1.34), -0.09 * side)).normalized()
        radial = V((-axis.y, axis.x, 0)).normalized()
        up = axis.cross(radial)
        sweep(
            [
                (center + axis * x, radial * r, up * r)
                for x, r in [
                    (-25, 15),
                    (-35, 17),
                    (-35, 25),
                    (-28, 25),
                    (-25, 29),
                    (0, 31),
                    (25, 29),
                    (28, 25),
                    (35, 25),
                    (35, 17),
                    (25, 15),
                ]
            ],
            16,
            "head",
        )
# The last roll lies across the parting, visible from above.
sweep(
    [
        (V((x, 48, 1553)), V((0, r, 0)), V((0, 0, r)))
        for x, r in [
            (-29, 16),
            (-35, 17),
            (-35, 23),
            (-28, 23),
            (-24, 27),
            (0, 29),
            (24, 27),
            (28, 23),
            (35, 23),
            (35, 17),
            (29, 16),
        ]
    ],
    16,
    "head",
)
data = bpy.data.meshes.new("Flannel")
data.from_pydata(verts, [], faces)
bm = bmesh.new()
bm.from_mesh(data)
bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
bm.to_mesh(data)
bm.free()
data.shade_smooth()
obj = bpy.data.objects.new("Widow", data)
scene.collection.objects.link(obj)
print("triangles", sum(len(p.vertices) - 2 for p in data.polygons))

uvmap = data.uv_layers.new()
for poly in data.polygons:
    # Split the UVs at the sewn shoulder seam, keeping shared vertices.
    sleeve = any(arm[0] <= coords[i][0] and arm[1] <= coords[i][1] < 870 for i in poly.vertices)
    corners = [armscye.get(i, coords[i]) if sleeve else coords[i] for i in poly.vertices]
    for index, (x, y, w) in zip(poly.loop_indices, corners):
        if w and max(q[0] for q in corners) - x > w / 2:
            x += w
        uvmap.data[index].uv = (x / 1024, 1 - y / 1024)

# Short visibility rays darken the sleeve creases and the nape.
tree = BVHTree.FromPolygons([v.co for v in data.vertices], [p.vertices[:] for p in data.polygons])
colors = data.color_attributes.new(name="Lamp", type="BYTE_COLOR", domain="POINT")
for p in data.vertices:
    n = p.normal
    at = p.co + n * 0.001
    lamp = (V((0.48, 0.75, 1.915)) - at).normalized()
    shade = 0
    for i in range(32):
        h = (i + 0.5) / 16 - 1
        r = (1 - h * h) ** 0.5
        ray = V((r * cos(i * 2.4), r * sin(i * 2.4), h))
        if ray.dot(n) < 0:
            ray.negate()
        hit = tree.ray_cast(at, ray, 0.105)[3]
        if hit is not None:
            shade += (1 - hit / 0.105) / 32
    light = (0.62 + 0.16 * n.z + 0.56 * max(0, n.dot(lamp)) + 0.08 * n.x) * (1 - 0.84 * shade)
    colors.data[p.index].color = (light * 0.97, light * 0.92, light * 0.87, 1)

mat = bpy.data.materials.new("Lamplight")
mat.use_nodes = True
nodes = mat.node_tree.nodes
link = mat.node_tree.links.new
tex = nodes.new("ShaderNodeTexImage")
tex.image = bpy.data.images.load(texture)
link(tex.outputs[0], nodes.get("Principled BSDF").inputs[0])
data.materials.append(mat)

# Use the embrace as the bind pose so the two hands follow the chest together.
rig = bpy.data.armatures.new("Widow")
armature = bpy.data.objects.new("Waltz", rig)
scene.collection.objects.link(armature)
bpy.context.view_layer.objects.active = armature
armature.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")


def bone(name, parent, start, end):
    b = rig.edit_bones.new(name)
    b.head, b.tail = V(start) / 1000, V(end) / 1000
    if parent:
        b.parent = rig.edit_bones[parent]


bone("feet", None, (0, 0, 0), (0, 0, 100))
bone("hips", "feet", (0, 0, 810), (0, 0, 940))
bone("spine", "hips", (0, 0, 940), (0, 0, 1090))
bone("chest", "spine", (0, 0, 1090), (0, 0, 1280))
bone("neck", "chest", (0, 32, 1280), (0, 32, 1360))
bone("head", "neck", (0, 48, 1360), (0, 48, 1540))
for i, name in enumerate(["skirt1", "skirt2", "hem"]):
    z = 810 - 200 * i
    bone(name, ["hips", "skirt1", "skirt2"][i], (0, 0, z), (0, 0, z - 200))
for s in (-1, 1):
    parent = "chest"
    start = (55 * s, 20, 1260)
    elbow = (153, 268, 1020) if s > 0 else (-149, 178, 964)
    wrist = (-185, 162, 1231) if s > 0 else (187, 187, 1176)
    for name, end in [
        ("shoulder", (178 * s, 20, 1200)),
        ("upper", elbow),
        ("forearm", wrist),
        ("hand", (-270 * s, 85, 1180 + s * 20)),
        ("fingers", (-256 * s, -12, 1180 + s * 18)),
    ]:
        bone(name + str(s), parent, start, end)
        parent, start = name + str(s), end
bpy.ops.object.mode_set(mode="OBJECT")
obj.parent = armature
obj.modifiers.new("Dance", "ARMATURE").object = armature
for b in rig.bones:
    group = obj.vertex_groups.new(name=b.name)
    for i, w in enumerate(weights):
        if w.get(b.name, 0) > 0:
            group.add([i], w[b.name], "REPLACE")

scene.render.fps = 12
scene.frame_start, scene.frame_end = 0, 96
for frame in range(0, 97, 2):
    t = tau * frame / 48

    def pose(name, x=0, y=0, z=0):
        b = armature.pose.bones[name]
        b.rotation_mode = "XYZ"
        b.rotation_euler = (x, y, z)
        b.keyframe_insert("rotation_euler", frame=frame)
        return b

    hip = pose("hips", 0, 0.11 * sin(t - 0.32), 0.024 * sin(t - 0.25))
    hip.location = (0.054 * sin(t), -0.012 * sin(t) ** 2 + 0.003 * cos(3 * t), 0.012 * sin(t * 2))
    hip.keyframe_insert("location", frame=frame)
    pose("spine", -0.042, 0.065 * sin(t - 0.61), -0.055 * sin(t - 0.55))
    pose("chest", -0.027, 0.103 * sin(t - 0.84), -0.05 * sin(t - 0.78))
    pose("neck", -0.065, 0.08, 0.15 + 0.037 * sin(t - 1))
    pose("head", -0.08, 0.06 * cos(t / 2), 0.16 + 0.044 * sin(t - 1.2))
    for i, name in enumerate(["skirt1", "skirt2", "hem"]):
        pose(name, 0, 0.038 * sin(t - 1.3 - i * 0.25), -0.033 * sin(t - 0.34 - i * 0.31))
armature.animation_data.action.name = "dance"
scene.frame_set(0)
bpy.ops.export_scene.gltf(
    filepath=str(Path("src/areas/campground/art/widow.glb").resolve()),
    export_image_format="WEBP",
    export_image_quality=87,
    export_vertex_color="ACTIVE",
    export_animation_mode="ACTIVE_ACTIONS",
    export_nla_strips_merged_animation_name="dance",
    export_frame_step=2,
    export_skins=True,
    export_normals=False,
)


def preview():
    mix_node = nodes.new("ShaderNodeMixRGB")
    mix_node.blend_type = "MULTIPLY"
    mix_node.inputs[0].default_value = 1
    link(tex.outputs[0], mix_node.inputs[1])
    link(nodes.new("ShaderNodeVertexColor").outputs[0], mix_node.inputs[2])
    emission = nodes.new("ShaderNodeEmission")
    link(mix_node.outputs[0], emission.inputs[0])
    link(emission.outputs[0], nodes.get("Material Output").inputs[0])
    scene.view_settings.view_transform = "Standard"
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 3
    scene.render.resolution_x = 640
    scene.render.resolution_y = 960
    scene.world = bpy.data.worlds.new("Studio")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes.get("Background").inputs[0].default_value = (0.78, 0.78, 0.78, 1)
    bpy.ops.object.camera_add()
    cam = scene.camera = bpy.context.object
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 1.72
    for a in [0, 35, -35, 180]:
        cam.location = (3 * sin(a * pi / 180), -3 * cos(a * pi / 180), 0.95)
        cam.rotation_euler = (V((0, 0, 0.79)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = f"//tests/out/widow{a}.png"
        bpy.ops.render.render(write_still=True)


preview()

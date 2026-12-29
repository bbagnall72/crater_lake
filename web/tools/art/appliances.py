"""Build the campground appliances. From web/: /opt/blend/bin/python tools/art/appliances.py"""
from math import cos, pi, sin
from pathlib import Path
from random import Random
from tempfile import TemporaryDirectory

import bpy
from mathutils import Vector
from PIL import Image, ImageEnhance, ImageOps, ImageStat

REFERENCE = Path("../docs/art_reference")
ART = Path("src/areas/campground/art")
SIZE = 512
atlas = Image.new("RGB", (SIZE, SIZE))
tiles = {}


def patch(name, at, size, file=None, crop=None, color=None, contrast=1):
    """Keep the finish and small variations from an unlettered part of the photograph."""
    if file:
        image = Image.open(REFERENCE / f"03.{file}.jpeg").crop(crop).resize(size, Image.Resampling.LANCZOS)
        if color:
            texture = ImageOps.grayscale(image)
            middle = ImageStat.Stat(texture).median[0]
            channels = [
                texture.point(lambda p: max(0, min(255, round(c + (p - middle) * contrast))))
                for c in color
            ]
            image = Image.merge("RGB", channels)
        else:
            image = ImageEnhance.Contrast(image).enhance(contrast)
    else:
        image = Image.new("RGB", size, color)
    atlas.paste(image, at)
    tiles[name] = (*at, *size)


def rounded(w, h, radius, cuts):
    return [
        (sx * (w / 2 - r) + r * cos(a), sy * (h / 2 - r) + r * sin(a))
        for i, (sx, sy) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)])
        for r in [min(radius if isinstance(radius, (float, int)) else radius[i], w / 2 - .0001, h / 2 - .0001)]
        for j in range(cuts)
        for a in [(i + j / (cuts - 1)) * pi / 2]
    ]


class Part:
    def __init__(self):
        self.vertices, self.faces, self.paint = [], [], []

    def loft(self, center, sections, finishes, caps, top=False, cuts=6):
        """Rounded sections from back to front, optionally continuing inside an open shell."""
        cx, cy, cz = center
        rings = []
        n = cuts * 4
        for z, w, h, r in sections:
            ring = [(x, y, z) for x, y in rounded(w, h, r, cuts)]
            rings.append(list(range(len(self.vertices), len(self.vertices) + n)))
            self.vertices.extend(
                (cx + x, cy + z, cz - y) if top else (cx + x, cy + y, cz + z)
                for x, y, z in ring
            )
        for left, right, finish in zip(rings, rings[1:], finishes):
            for i in range(n):
                j = (i + 1) % n
                self.face((left[i], left[j], right[j], right[i]), finish, center, top, True)
        if caps[0]:
            self.face(tuple(reversed(rings[0])), caps[0], center, top)
        if caps[1]:
            self.face(tuple(rings[-1]), caps[1], center, top)

    def face(self, indices, finish, center, top=False, smooth=False):
        self.faces.append(indices)
        self.paint.append((finish, center, top, smooth))

    def box(self, at, size, radius, edge, finish, face=None, top=False, cuts=3):
        w, h, d = size
        sections = [
            (-d / 2, w - 2 * edge, h - 2 * edge, max(.0003, radius - edge)),
            (-d / 2 + edge * .29, w - .59 * edge, h - .59 * edge, radius),
            (-d / 2 + edge, w, h, radius),
            (d / 2 - edge, w, h, radius),
            (d / 2 - edge * .29, w - .59 * edge, h - .59 * edge, radius),
            (d / 2, w - 2 * edge, h - 2 * edge, max(.0003, radius - edge)),
        ]
        self.loft(at, sections, [finish] * 5, (finish, face or finish), top, cuts)

    def rod(self, start, end, radius, finish, sides=6):
        along = Vector(end) - Vector(start)
        across = along.normalized().cross(Vector((0, 1, 0)) if abs(along.normalized().y) < .9 else Vector((1, 0, 0))).normalized()
        up = along.normalized().cross(across)
        first = len(self.vertices)
        for p in (Vector(start), Vector(end)):
            self.vertices.extend(tuple(p + radius * (across * cos(2*pi*i/sides) + up * sin(2*pi*i/sides))) for i in range(sides))
        for i in range(sides):
            j = (i + 1) % sides
            self.face((first+i, first+j, first+j+sides, first+i+sides), finish, start, smooth=True)
        self.face(tuple(first + i for i in reversed(range(sides))), finish, start)
        self.face(tuple(first + sides + i for i in range(sides)), finish, start)

    def mesh(self, name, material):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([(x, -z, y) for x, y, z in self.vertices], [], self.faces)
        mesh.update()
        uv = mesh.uv_layers.new()
        gloss = mesh.attributes.new("_gloss", "FLOAT", "POINT")
        shine = {"steel": .52, "lid": .42, "chrome": .89, "turquoise": .64, "ivory": .12, "liner": .21}
        for polygon, (finish, center, top, smooth) in zip(mesh.polygons, self.paint):
            polygon.use_smooth = smooth
            for vertex in polygon.vertices:
                gloss.data[vertex].value = max(gloss.data[vertex].value, shine.get(finish[0], .08))
            tile, width, height = finish
            ax, ay, aw, ah = tiles[tile]
            normal = polygon.normal
            for i in polygon.loop_indices:
                x, y, z = (a - b for a, b in zip(self.vertices[mesh.loops[i].vertex_index], center))
                if top:
                    u, v = x, -z if abs(normal.z) > .7 else y
                else:
                    u, v = x if abs(normal.x) < .7 else -z, y
                    if abs(normal.z) > .7:
                        v = z
                u = max(0, min(1, .5 + u / width))
                v = max(0, min(1, .5 + v / height))
                uv.data[i].uv = ((ax + 1.5 + u * (aw - 3)) / SIZE, 1 - (ay + 1.5 + (1-v) * (ah - 3)) / SIZE)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.data.materials.append(material)
        return obj


# Enamel and metals, cropped inside the object silhouettes and away from markings.
patch("ivory", (0, 0), (192, 192), "freezer", (833, 174, 1030, 391), (218, 217, 212), 1.25)
patch("steel", (192, 0), (192, 128), "freezer", (175, 116, 450, 156), (173, 173, 170), 1.2)
patch("lid", (192, 128), (128, 112), "freezer", (192, 179, 272, 285), (192, 191, 186), 1.3)
patch("toe", (384, 0), (128, 32), "freezer", (694, 396, 1028, 406), (155, 149, 135), 1.3)
patch("turquoise", (0, 192), (160, 320), "refrigerator", (250, 486, 378, 750), (122, 194, 194), .15)
patch("liner", (160, 240), (144, 240), "refridgerator.door", (539, 419, 719, 493), (219, 214, 193), .6)
patch("chrome", (384, 32), (128, 48), "refridgerator.door", (139, 337, 190, 351), (191, 193, 193), 1.2)
for row, (name, color) in enumerate([
    ("black", (46, 44, 39)), ("rubber", (80, 76, 65)), ("deep", (32, 29, 24)),
    ("shelf", (192, 184, 161)), ("lamp", (255, 233, 175)), ("red", (113, 53, 42)),
    ("white", (233, 228, 211)),
]):
    patch(name, (480, 88 + row * 20), (24, 16), color=color)


# Fine frost near the rolled lip, thinning toward the floor of each well.
patch("frost", (312, 244), (144, 220), color=(221, 223, 220))
rng = Random(48)
for y in range(220):
    for x in range(144):
        edge = max(0, 1 - y / 106)
        grain = max(0, rng.gauss(0, 0.8 + edge * 5))
        glow = round(edge * 17 + grain)
        glow = min(34, glow)
        atlas.putpixel((312 + x, 244 + y), (221 + glow, 223 + min(32, glow), 220 + glow))


def finish(name, width=1, height=1):
    return name, width, height


ivory, steel, lid, toe = finish("ivory", 1.12, .88), finish("steel", 1.14, .75), finish("lid", .4, .4), finish("toe", 1.1, .05)
blue, liner = finish("turquoise", .68, 1.55), finish("liner", .55, 1.42)
chest_frost, ice_frost = finish("frost", .77, .70), finish("frost", .47, .22)
black, rubber, deep = finish("black"), finish("rubber"), finish("deep")
chrome, wire, white = finish("chrome", .2, .028), finish("shelf"), finish("white")

freezer, cabinet, door = Part(), Part(), Part()
left_lid, right_lid, ice_door = Part(), Part(), Part()
cabinet_inside, door_inside = Part(), Part()

# Rolled upper edge, gasket seat and pressed enamel well, all in one shell.
freezer.loft((0, 0, 0), [
    (.032, 1.063, .68, .044), (.049, 1.10, .718, .048),
    (.862, 1.10, .718, .048), (.868, 1.125, .743, .068),
    (.886, 1.135, .751, .069), (.919, 1.135, .751, .069),
    (.938, 1.104, .720, .057), (.938, .829, .428, .037),
    (.946, .814, .414, .033), (.937, .777, .375, .026),
    (.902, .758, .355, .029), (.257, .718, .324, .034),
    (.219, .663, .282, .034),
], [ivory, ivory, steel, steel, steel, steel, steel, black, rubber, white, chest_frost, liner],
    (ivory, liner), top=True)
freezer.box((0, .029, 0), (1.085, .052, .71), .053, .012, toe)

# A fine seam down each edge of the pressed left side panel.
for z in [-.281, .278]:
    freezer.rod((-.549, .06, z), (-.549, .853, z), .0014, toe, sides=4)

# The refrigerator shell folds back into a continuous, genuinely hollow liner.
cabinet.loft((0, .79, 0), [
    (-.59, .657, 1.504, .088), (-.565, .69, 1.535, .093),
    (-.028, .69, 1.535, .093), (-.008, .677, 1.52, .087),
    (0, .637, 1.48, .075), (.001, .597, 1.411, .063),
    (-.014, .561, 1.37, .053), (-.04, .544, 1.345, .051),
    (-.494, .532, 1.32, .063), (-.523, .503, 1.28, .069),
], [blue] * 4 + [liner] * 5, (blue, liner))
cabinet.box((0, .024, -.29), (.616, .047, .535), .023, .009, black)
door.box((0, .789, .052), (.689, 1.527, .096), .099, .033, blue, cuts=6)
door.box((0, .796, -.003), (.619, 1.433, .022), .07, .009, rubber)
door.box((0, .795, -.016), (.579, 1.393, .027), .063, .01, liner)

# Independently hinged insulated leaves. The inner lips meet along the middle.
for x, leaf in [(-.203, left_lid), (.203, right_lid)]:
    leaf.box((x, .953, .004), (.394, .382, .021), .027, .006, lid, top=True)
    leaf.box((x, .937, .004), (.386, .373, .025), .028, .006, liner, top=True)
    leaf.box((x, .934, .004), (.351, .342, .029), .023, .007, white, top=True)
    leaf.box((x * .063, .953, .004), (.017, .387, .023), .010, .004, steel, top=True)

# The crowned grille stands off the lower front of the freezer.
vent_x = -.298
freezer.loft((vent_x, .194, .36), [
    (-.004, .399, .335, (.075, .075, .012, .012)), (.001, .397, .333, (.075, .075, .012, .012)),
    (.006, .386, .317, (.067, .067, .009, .009)),
    (.011, .366, .298, (.055, .055, .008, .008)),
    (.007, .357, .29, (.052, .052, .007, .007)),
], [steel] * 4, (None, deep), cuts=4)

# Ice compartment, drawer and two open wire racks.
cabinet_inside.loft((0, 1.302, 0), [
    (-.503, .485, .274, .038), (-.477, .526, .308, .047),
    (-.087, .526, .308, .047), (-.067, .518, .289, .027),
    (-.066, .469, .223, .025), (-.087, .451, .205, .022),
    (-.448, .427, .186, .025), (-.471, .401, .163, .026),
], [liner, liner, liner, white, rubber, ice_frost, ice_frost], (liner, ice_frost))
ice_door.box((0, 1.326, -.064), (.507, .209, .026), .024, .006, rubber)
ice_door.box((0, 1.326, -.043), (.507, .201, .027), .017, .006, white)
ice_door.box((0, 1.325, -.079), (.452, .172, .019), .018, .005, liner)
cabinet_inside.box((0, .221, -.301), (.523, .226, .411), .038, .013, liner)
cabinet_inside.box((0, .226, -.09), (.504, .187, .031), .021, .009, white)
cabinet_inside.box((0, .247, -.071), (.460, .092, .012), .015, .004, wire)
for y in [.563, .733]:
    for z in [-.494, -.114]:
        cabinet_inside.rod((-.257, y, z), (.257, y, z), .006, wire)
    for i in range(24):
        x = -.25 + .5 * i / 23
        cabinet_inside.rod((x, y, -.494), (x, y, -.114), .0028, white)
    for x in [-.26, .26]:
        cabinet_inside.rod((x, y - .005, -.49), (x, y - .005, -.12), .008, wire)

# Molded liner and five shallow door racks, seen from inside.
door_inside.box((0, .80, -.027), (.536, 1.335, .025), .050, .010, liner)
door_inside.box((-.01, 1.233, -.048), (.022, .37, .054), .010, .006, white)
for x, y, w in [(-.135, 1.311, .23), (.13, 1.311, .23), (.13, 1.139, .23),
                (0, .938, .518), (0, .639, .518), (0, .277, .518)]:
    door_inside.box((x, y, -.063), (w, .062, .087), .023, .009, white)
    if w > .3:
        door_inside.rod((x - .246, y + .026, -.095), (x - .246, y + .072, -.095), .003, chrome)
        door_inside.rod((x + .246, y + .026, -.095), (x + .246, y + .072, -.095), .003, chrome)
        door_inside.rod((x - .246, y + .072, -.095), (x + .246, y + .072, -.095), .003, chrome)

# Steel bars read against a dark opening. The center badge is plain stamped metal.
for i in range(9):
    y = .053 + .034 * i
    half = .157 if i == 8 else .179
    freezer.rod((vent_x - half, y, .373), (vent_x + half, y, .373), .0037, chrome)
for x in [-.101, .087]:
    freezer.rod((vent_x + x, .044, .37), (vent_x + x, .348, .37), .0043, steel)
freezer.box((0, .739, .365), (.302, .025, .012), .005, .003, black)
freezer.box((0, .741, .374), (.286, .015, .009), .004, .002, steel)
freezer.rod((0, .75, .358), (0, .75, .38), .032, steel, sides=14)
freezer.rod((0, .753, .379), (0, .753, .384), .017, black, sides=10)
for x in [-.43, -.15, .15, .43]:
    freezer.rod((x, .903, .369), (x, .903, .378), .0045, chrome)
for x, leaf in [(-.337, left_lid), (.337, right_lid)]:
    leaf.rod((x, .958, .017), (x, .981, .017), .011, black, sides=10)
    leaf.box((x, .987, .017), (.036, .061, .015), .012, .006, black, top=True)
    leaf.box((x, .996, .017), (.019, .042, .004), .009, .001, steel, top=True)
for z in [-.146, .149]:
    freezer.rod((0, .953, z - .022), (0, .953, z + .022), .009, steel)

# Tapered, raised pull with the broad end at the latch side.
door.loft((-.162, .992, .104), [
    (-.009, .227, .038, .011), (.002, .222, .036, .011),
    (.030, .209, .028, .009), (.034, .204, .025, .008),
], [chrome] * 3, (chrome, chrome), cuts=4)
for x, h in [(-.246, .034), (-.074, .020)]:
    door.box((x, .992, .103), (.043, h, .044), .008, .005, chrome)
for i in range(4):
    yy = .984 + i * .005
    door.rod((-.262, yy, .138), (-.229, yy, .138), .001, black)
for y in [.249, 1.326]:
    cabinet.box((.337, y, -.032), (.021, .075, .070), .008, .004, chrome)
    cabinet.rod((.35, y - .037, .018), (.35, y + .037, .018), .012, chrome, sides=10)
    door.box((.329, y, .019), (.048, .053, .028), .009, .006, chrome)
    for yy in [y - .021, y + .021]:
        cabinet.rod((.347, yy, -.043), (.351, yy, -.043), .0034, steel)
for y in [1.222, 1.426]:
    ice_door.box((0, y, -.030), (.511, .018, .011), .006, .003, chrome)
ice_door.rod((.176, 1.349, -.035), (.176, 1.349, -.024), .014, chrome, sides=12)
ice_door.rod((.176, 1.349, -.024), (.176, 1.349, -.02), .009, finish("red"), sides=12)
ice_door.box((.153, 1.286, -.027), (.188, .033, .011), .008, .004, blue)
ice_door.box((.162, 1.393, -.021), (.117, .018, .022), .006, .004, chrome)
cabinet_inside.box((0, 1.472, -.104), (.199, .032, .092), .014, .006, liner)
cabinet_inside.box((0, 1.451, -.094), (.129, .023, .062), .010, .006, finish("lamp"))
cabinet_inside.rod((.153, 1.084, -.444), (.153, 1.084, -.42), .025, wire, sides=12)
cabinet_inside.rod((.153, 1.084, -.42), (.153, 1.084, -.415), .015, rubber, sides=12)


def save():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with TemporaryDirectory() as temp:
        path = Path(temp) / "appliances.png"
        atlas.save(path)
        material = bpy.data.materials.new("Appliance finishes")
        material.use_nodes = True
        nodes = material.node_tree.nodes
        image = nodes.new("ShaderNodeTexImage")
        image.image = bpy.data.images.load(str(path))
        shader = nodes.get("Principled BSDF")
        shader.inputs["Roughness"].default_value = .35
        material.node_tree.links.new(image.outputs["Color"], shader.inputs["Base Color"])
        for name, part in [
            ("freezer", freezer), ("cabinet", cabinet), ("door", door),
            ("cabinet_inside", cabinet_inside), ("door_inside", door_inside),
            ("left_lid", left_lid), ("right_lid", right_lid), ("ice_door", ice_door),
        ]:
            part.mesh(name, material)
        bpy.ops.export_scene.gltf(
            filepath=str((ART / "appliances.glb").resolve()), export_image_format="WEBP",
            export_image_quality=86, export_attributes=True, export_image_add_webp=False, export_image_webp_fallback=False,
        )


if __name__ == "__main__":
    save()

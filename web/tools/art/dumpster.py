"""Build the campground dumpster with Blender's Python and bpy."""
from math import cos, pi, sin
from pathlib import Path
from tempfile import TemporaryDirectory
import argparse

import bpy
from mathutils import Vector
from PIL import Image, ImageStat

WEB = Path(__file__).resolve().parents[2]
PHOTO = Image.open(WEB.parent / "docs/art_reference/03.garbage dumpster.jpeg")
atlas = Image.new("RGB", (512, 512))
tiles = {}


def tile(name, crop, region, flat=False):
    x, y, w, h = region
    source = PHOTO.crop(crop)
    if flat:
        source = Image.new("RGB", (1, 1), tuple(ImageStat.Stat(source).median))
    atlas.paste(source.resize((w, h), Image.Resampling.LANCZOS), (x, y))
    tiles[name] = region


tile("front", (666, 130, 1060, 344), (0, 0, 352, 190))
tile("rear", (675, 516, 1053, 758), (0, 194, 352, 226))
tile("steel", (219, 651, 370, 747), (356, 0, 152, 160))
tile("plastic", (103, 107, 119, 337), (356, 164, 34, 254))
tile("ridge", (129, 109, 141, 307), (394, 164, 34, 254))
tile("inside", (1079, 151, 1089, 180), (432, 165, 32, 32), True)
tile("rubber", (1050, 377, 1058, 384), (432, 203, 32, 32))
tile("zinc", (669, 356, 679, 378), (432, 241, 32, 32))


class Part:
    def __init__(self):
        self.points = []
        self.faces = []
        self.mapping = []

    def face(self, points, finish, uv=None):
        self.faces.append(tuple(range(len(self.points), len(self.points) + len(points))))
        self.points.extend((x, -z, y) for x, y, z in points)
        self.mapping.append((finish, uv or [(0, 0), (1, 0), (1, 1), (0, 1)]))

    def prism(self, rings, finish, top=None, caps=True):
        if caps:
            self.face(rings[0][::-1], finish)
        for lower, upper in zip(rings, rings[1:]):
            for i in range(4):
                j = (i + 1) % 4
                self.face([lower[i], lower[j], upper[j], upper[i]], finish)
        if caps:
            self.face(rings[-1], top or finish)

    def box(self, x, y, z, w, h, d, finish, slope=0):
        def ring(level):
            return [(x + a*w/2, y + level*h/2 + b*d*slope/2, z + b*d/2)
                    for a, b in [(-1, 1), (1, 1), (1, -1), (-1, -1)]]
        self.prism([ring(-1), ring(1)], finish)

    def rod(self, start, end, radius, finish, sides=10):
        axis = (Vector(end) - Vector(start)).normalized()
        u = axis.cross((0, 1, 0)).normalized()
        v = axis.cross(u)
        def ring(at):
            return [tuple(Vector(at) + radius * (u*cos(i*2*pi/sides) + v*sin(i*2*pi/sides)))
                    for i in range(sides)]
        a, b = ring(start), ring(end)
        for i in range(sides):
            j = (i + 1) % sides
            self.face([a[i], a[j], b[j], b[i]], finish)
        self.face(a[::-1], finish, [(0.5, 0.5)] * sides)
        self.face(b, finish, [(0.5, 0.5)] * sides)

    def mesh(self, name, material, textured):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.update()
        uv = mesh.uv_layers.new()
        for polygon, (finish, coords) in zip(mesh.polygons, self.mapping):
            x, y, w, h = tiles[finish if textured else "zinc"]
            for loop, (u, v) in zip(polygon.loop_indices, coords):
                uv.data[loop].uv = ((x + 1 + u*(w-2))/512, 1 - (y + 1 + (1-v)*(h-2))/512)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        mesh.materials.append(material)


def build(stage):
    body = Part()
    width, depth, base = 1.9, 1.21, .18
    front, rear = 1.35, 1.55
    slope = (front - rear) / depth
    half = depth / 2

    # Pressed channels are part of the wall, so the photographed paint flows over them.
    for side, height, finish in [(1, front, "front"), (-1, rear, "rear")]:
        ribs = [.598, 1.004] if side == 1 else [.542, 1.103]
        profile = [(base, 0)]
        if stage >= 2:
            for rib in ribs:
                profile.extend([(rib-.022, 0), (rib-.007, -.014), (rib+.009, -.019), (rib+.033, 0)])
        profile.append((height, 0))
        for (y0, p0), (y1, p1) in zip(profile, profile[1:]):
            body.face([(-side*width/2, y0, side*(half+p0)), (side*width/2, y0, side*(half+p0)),
                       (side*width/2, y1, side*(half+p1)), (-side*width/2, y1, side*(half+p1))],
                      finish, [(0, (y0-base)/(height-base)), (1, (y0-base)/(height-base)),
                               (1, (y1-base)/(height-base)), (0, (y1-base)/(height-base))])
        body.box(0, (height+base)/2, side*(half-.032), width, height-base, .014, "inside")
        body.box(0, height, side*half, 1.96, .056, .054, "steel")
        body.box(0, base, side*half, 1.92, .050, .038, "steel")

    body.box(0, .184, 0, width, .045, depth, "inside")
    for side in [-1, 1]:
        x = side*width/2
        body.face([(x, base, side*half), (x, base, -side*half),
                   (x, 1.45-slope*side*half, -side*half), (x, 1.45+slope*side*half, side*half)], "steel")
        body.face([(x-side*.035, base, -side*half), (x-side*.035, base, side*half),
                   (x-side*.035, 1.45+slope*side*half, side*half),
                   (x-side*.035, 1.45-slope*side*half, -side*half)], "inside")
        body.box(x, 1.45, 0, .052, .048, 1.26, "steel", slope)
        body.box(x, base, 0, .040, .050, depth, "steel")

        # Open-ended longitudinal fork sleeves with sloped end gussets.
        for y in [1.001, 1.180]:
            body.box(side*1.016, y, 0, .132, .022, 1.08, "steel")
        body.box(side*1.079, 1.09, 0, .024, .162, 1.08, "steel")
        if stage >= 2:
            for z in [-.52, 0, .52]:
                for y, direction in [(1.192, 1), (.989, -1)]:
                    points = [(x, y, z), (side*1.089, y, z), (x, y+direction*.105, z)]
                    body.face(points, "steel")
                    other = [(px, py, pz + .010) for px, py, pz in points]
                    body.face(other[::-1], "steel")
                    for i in range(3):
                        j = (i+1) % 3
                        body.face([points[j], points[i], other[i], other[j]], "steel")

        for z in [-.46, .46]:
            x = side*.849
            body.rod((x-.029, .069, z), (x+.029, .069, z), .069, "rubber", 14)
            if stage >= 2:
                body.box(x, .15, z-.026, .124, .035, .108, "zinc")
                for offset in [-.044, .044]:
                    body.box(x+offset, .108, z-.014, .015, .126, .055, "zinc", -.32)
                body.rod((x-.055, .069, z), (x+.055, .069, z), .024, "zinc")

    lids = []
    for side in [-1, 1]:
        lid = Part()
        lids.append(lid)
        x = side*.481
        lid.box(x, -.095, .616, .952, .035, 1.245, "plastic", slope)
        if stage >= 2:
            for i in range(8):
                center = x + (i-3.5)*.112
                def ring(w, z0, z1, y):
                    return [(center+a*w/2, y+(z-.616)*slope, z)
                            for a, z in [(-1,z1), (1,z1), (1,z0), (-1,z0)]]
                lid.prism([ring(.081, .047, 1.192, -.079), ring(.050, .095, 1.134, -.050)],
                          "plastic", "ridge", caps=False)
                lid.face(ring(.050, .095, 1.134, -.050), "ridge")
        if stage >= 4:
            for offset in [-.368, .366]:
                lid.box(x+offset, .008, .039, .104, .052, .109, "plastic", slope)
            lid.box(x, -.205, 1.231, .225, .032, .057, "plastic", slope)

    if stage >= 4:
        body.rod((-1.005, 1.574, -.616), (1.005, 1.574, -.616), .012, "steel")
        for x in [-.973, 0, .973]:
            body.box(x, 1.553, -.614, .037, .080, .053, "steel")

    return [("body", body), ("left_lid", lids[0]), ("right_lid", lids[1])]


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--stage", type=int, choices=range(1, 5), default=4)
    parser.add_argument("--output", type=Path, default=WEB / "src/areas/campground/art/dumpster.glb")
    args = parser.parse_args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with TemporaryDirectory() as temp:
        path = Path(temp) / "dumpster.png"
        atlas.save(path)
        material = bpy.data.materials.new("Dumpster atlas")
        material.use_nodes = True
        nodes = material.node_tree.nodes
        image = nodes.new("ShaderNodeTexImage")
        image.image = bpy.data.images.load(str(path))
        shader = nodes.get("Principled BSDF")
        shader.inputs["Roughness"].default_value = .79
        material.node_tree.links.new(image.outputs["Color"], shader.inputs["Base Color"])
        for name, part in build(args.stage):
            part.mesh(name, material, args.stage >= 3)
        bpy.ops.export_scene.gltf(filepath=str(args.output.resolve()), export_image_format="WEBP",
                                  export_image_quality=88, export_image_add_webp=False,
                                  export_image_webp_fallback=False)

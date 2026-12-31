"""Swept shapes with vertex paint, shared by the procession's Blender scripts. Importing it empties the scene."""
import math

import bpy
from mathutils import Vector

from dream_instruments import BRASS, HIDE, GOLD, LIP, DARK

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
material = bpy.data.materials.new('Parade vertex paint')
material.use_nodes = True
nodes = material.node_tree.nodes
paint = nodes.new('ShaderNodeVertexColor')
paint.layer_name = 'Paint'
material.node_tree.links.new(paint.outputs['Color'], nodes.get('Principled BSDF').inputs['Base Color'])

FUR, BELL, WOOL = .16, .42, .96
CREAM, HOOF = 0xd3bba0, 0x37302a


def linear(v):
    return v / 12.92 if v < .04045 else ((v + .055) / 1.055) ** 2.4


def color(hexrgb, light):
    return tuple(linear(min(1., light * ((hexrgb >> channel) & 255) / 255)) for channel in (16, 8, 0)) + (1.,)


class Shape:
    def __init__(self):
        self.points, self.faces, self.colors, self.uv = [], [], [], []

    def point(self, p, tint, finish, part=0, shade=1.):
        x, y, z = p
        self.points.append((x, -z, y))
        self.colors.append(color(tint, shade))
        self.uv.append((part / 8, finish))
        return len(self.points) - 1

    def tube(self, rows, n, tint, finish=FUR, part=0, axis=(0, 1, 0), marks=None, direction=None):
        """Sweep elliptical sections along a spine. Marks can paint each ring and angle."""
        centers = [Vector(row[:3]) for row in rows]
        start = len(self.points)
        for j, (center, row) in enumerate(zip(centers, rows)):
            tangent = direction if direction is not None else (centers[min(j+1, len(rows)-1)] - centers[max(0, j-1)]).normalized()
            across = Vector(axis).cross(tangent).normalized()
            up = tangent.cross(across)
            width, height = (max(.001,r) for r in row[3:5])
            for i in range(n):
                a = i * math.tau / n
                pigment, shade = marks(j, a) if marks else (tint, 1.)
                ripple = 1. + (marks.dent(j,a) if marks and hasattr(marks,'dent') else 0.)
                self.point(center + (across * (math.cos(a) * width) + up * (math.sin(a) * height))*ripple,
                           pigment, finish, part, shade)
                if j:
                    k = start + (j-1)*n + i
                    end = start + (j-1)*n + (i+1)%n
                    self.faces.append((k, end, end+n, k+n))

    def round(self, at, size, tint, finish=FUR, part=0, n=10, rings=7, marks=None):
        x, y, z = at
        w, h, d = size
        rows = [(x, y, z - d*math.cos(j*math.pi/rings),
                 max(.001, w*math.sin(j*math.pi/rings)), max(.001, h*math.sin(j*math.pi/rings)))
                for j in range(rings+1)]
        self.tube(rows, n, tint, finish, part, marks=marks)

    def wire(self, ps, radius, tint=GOLD, n=6, finish=BRASS, part=0, axis=(0, 1, 0)):
        rows = [(*p, radius, radius) for p in ps]
        self.tube(rows, n, tint, finish, part, axis)

    def bell(self, start, end, radius, bore, n=14, part=0, tint=GOLD):
        base, tip = Vector(start), Vector(end)
        profile = [(0,0), (.25,.11), (.54,.28), (.77,.53), (.94,.91),
                   (1,1), (1.015,.97), (.983,.90), (.88,.69), (.64,.37), (.32,.12), (.18,-.08)]
        rows = [(*(base+(tip-base)*z), bore+(radius-bore)*r, bore+(radius-bore)*r) for z,r in profile]
        rows.append((*(base+(tip-base)*.18), .001, .001))
        def marks(j, a):
            if j >= 10:
                return DARK, .55
            if j in (5, 6):
                return LIP, .88+.1*math.sin(a*3)
            return tint, (.64 if j >= 8 else .94)+.14*math.sin(a*3+j*.34)
        axis = (0, 0, 1) if abs(tip.y-base.y) > abs(tip.z-base.z) else (0, 1, 0)
        self.tube(rows, n, tint, BRASS, part, axis, marks, (tip-base).normalized())

    def card(self, corners, tint, finish, part=0):
        self.faces.append(tuple(self.point(p, tint, finish, part) for p in corners))

    def box(self, at, size, tint, finish, part=0):
        x, y, z = at
        a, b, c = (s / 2 for s in size)
        corners = [(x+i*a,y+j*b,z+k*c) for k in (-1,1) for j in (-1,1) for i in (-1,1)]
        start = len(self.points)
        for p in corners:
            self.point(p, tint, finish, part)
        for face in [(2,3,1,0),(4,5,7,6),(0,1,5,4),(1,3,7,5),(3,2,6,7),(2,0,4,6)]:
            self.faces.append(tuple(start+i for i in face))

    def build(self, name, **metadata):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.update()
        uv = mesh.uv_layers.new(name='Motion and surface')
        for item, loop in zip(uv.data, mesh.loops):
            item.uv = self.uv[loop.vertex_index]
        paint = mesh.color_attributes.new(name='Paint', type='FLOAT_COLOR', domain='POINT')
        for item, c in zip(paint.data, self.colors):
            item.color = c
        for p in mesh.polygons:
            p.use_smooth = len(p.vertices) == 4
        mesh.materials.append(material)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        for key, value in metadata.items():
            obj[key] = value
        print(f'{name:16} {sum(len(face)-2 for face in self.faces):5} triangles')
        return obj


def smooth_rows(rows, steps):
    for j in range(len(rows)-1):
        a,b,c,d = [rows[max(0,min(len(rows)-1,i))] for i in (j-1,j,j+1,j+2)]
        for k in range(steps):
            t=k/steps
            yield tuple((2*y+(-x+z)*t+(2*x-5*y+4*z-w)*t*t+(-x+3*y-3*z+w)*t*t*t)/2
                        for x,y,z,w in zip(a,b,c,d))
    yield rows[-1]


def mix_color(a, b, t):
    return sum(round(((a>>i)&255)*(1-t)+((b>>i)&255)*t)<<i for i in (0,8,16))


def attach_head(shape, instrument, at, scale=1.):
    start = len(shape.points)
    instrument(shape)
    x, y, z = at
    for i in range(start, len(shape.points)):
        a, b, c = shape.points[i]
        shape.points[i] = (x+a*scale, b*scale-z, y+c*scale)
        part, finish = shape.uv[i]
        shape.uv[i] = (part or 7/8, finish)
    return {'instrument': instrument.__name__.replace('_', ' '), 'headPivot': at}


def feathered_wing(s, side, span, chord, tint, shade):
    rows = [(0,.14,-.37),(.19,.18,-.58),(.39,.20,-.59),(.57,.13,-.49),
            (.73,-.01,-.43),(.88,-.16,-.43),(1.,-.35,-.35)]
    part=1 if side<0 else 2
    s.tube([(side*x*span,.05*x*x*span,(front+back)*.5*chord,.052*chord*(1.015-x),
             (front-back)*.5*chord) for x,front,back in rows],10,tint,HIDE,part,axis=(0,0,1),
           marks=lambda j,a:(shade if j>=len(rows)-2 else tint,1.+.07*math.sin(a)))
    # The layered dark primaries fan and droop beyond the pale coverts.
    for i in range(9):
        t=i/8
        x=(.355+.54*t)*span
        z=(-.29+.17*t-.24*t*t)*chord
        s.tube([(side*(x+span*dx),dy,(z+chord*dz),w*chord,h*chord)
                for dx,dy,dz,w,h in [(0,.01,0,.042,.014),(.079,.002,-.16,.044,.014),
                (.132,-.029,-.315,.034,.010),(.15,-.064,-.435,.005,.003)]],
               4,shade,HIDE,part,axis=(0,1,0),marks=lambda j,a:(shade,.94+.10*math.sin(a)))


def lower_detail(name, level, ratio):
    original=bpy.data.objects[name]
    distant=original.copy()
    distant.data=original.data.copy()
    distant.name=f'{name}{level}'
    bpy.context.collection.objects.link(distant)
    simplify=distant.modifiers.new('Distant silhouette','DECIMATE')
    simplify.ratio=ratio
    simplify.use_collapse_triangulate=True
    with bpy.context.temp_override(object=distant):
        bpy.ops.object.modifier_apply(modifier=simplify.name)

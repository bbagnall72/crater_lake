"""Blender Python, run from web/: /path/to/blender/python/bin/python tools/art/dream_moon.py."""
import math
from pathlib import Path

import bpy
from mathutils import Vector

ART = Path('src/areas/dream/art')
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

def paint(name, rgb, picture=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*rgb, 1)
    bsdf.inputs['Roughness'].default_value = 0.82
    if picture:
        node = mat.node_tree.nodes.new('ShaderNodeTexImage')
        node.image = bpy.data.images.load(str(ART / picture))
        mat.node_tree.links.new(node.outputs['Color'], bsdf.inputs['Base Color'])
    return mat

stone = paint('Photographed lunar stone', (.55, .54, .51), 'moon-atlas.png')
rim = paint('Lips', (.24, .225, .20))
black = paint('Deep mouth and sockets', (.027, .023, .019))
teeth = paint('Weathered ivory', (.67, .59, .44))
white = paint('Eyes', (.39, .38, .35))
iris = paint('Iris', (.082, .074, .058))
pupil = paint('Pupil', (.01, .009, .008))

def place(x, y, z):
    return (x, -z, y)

def ellipsoid(name, center, scale, mat, parent=None, steps=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=steps, ring_count=8, location=place(*center))
    o = bpy.context.object
    o.name = name
    o.scale = place(scale[0], scale[1], -scale[2])
    o.data.materials.append(mat)
    o.parent = parent
    for p in o.data.polygons:
        p.use_smooth = True
    return o

def empty(name, center=(0, 0, 0)):
    o = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(o)
    o.location = place(*center)
    return o

def bump(x, y, dx, dy, sx, sy):
    return math.exp(-((x-dx)/sx)**2 - ((y-dy)/sy)**2)

# The front of the sphere is +Z in the game. The night side is left entirely round.
n, m = 54, 30
verts = []
for j in range(m + 1):
    a = j * math.pi / m
    for i in range(n + 1):
        b = i * math.tau / n + math.pi
        x, y, z = math.sin(a)*math.sin(b), math.cos(a), math.sin(a)*math.cos(b)
        w = max(z, 0)**3
        nose = .33*bump(x,y,0,-.035,.12,.24) + .21*bump(x,y,0,-.14,.22,.12)
        brow = .15*bump(abs(x),y,.28,.32,.26,.10)
        cheeks = .18*bump(abs(x),y,.49,-.21,.21,.22)
        eyes = -.15*bump(abs(x),y,.29,.16,.19,.11)
        grin_y = (-.52+.41*(x*1.38/.76)**2)/1.49
        lip = .10*bump(x,y,0,grin_y+.10,.54,.042)
        mouth = -.17*bump(x,y,0,grin_y+.015,.50,.098)
        chin = .15*bump(x,y,0,-.61,.41,.10)
        verts.append(place(x*1.38, y*1.49, z*1.35+(nose+brow+cheeks+eyes+lip+mouth+chin)*w))
faces = []
for j in range(m):
    for i in range(n):
        k = j*(n+1)+i
        faces.append((k,k+1,k+n+2,k+n+1))
mesh = bpy.data.meshes.new('Sculpt')
mesh.from_pydata(verts, [], faces)
mesh.update()
uvs = mesh.uv_layers.new()
for i, uv in enumerate(uvs.data):
    vertex = mesh.loops[i].vertex_index
    uv.uv = ((vertex%(n+1))/n, 1-(vertex//(n+1))/m)
body = bpy.data.objects.new('Moon',mesh)
bpy.context.collection.objects.link(body)
body.data.materials.append(stone)
for p in mesh.polygons:
    p.use_smooth = True
bpy.context.view_layer.objects.active = body
body.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=.0001)
bpy.ops.mesh.normals_make_consistent(inside=False)
bpy.ops.object.mode_set(mode='OBJECT')
body.select_set(False)

# A recessed curved slit with little individual, imperfect teeth. The lower lip and
# lower teeth follow the hinged jaw, while the cheeks remain part of the sphere.
def smile(name, mat, low, high, parent=None, depth=0):
    v, f = [], []
    for i in range(23):
        x = (i/22-.5)*1.51
        arc = -.52 + .41*(x/.76)**2
        taper = .15+.85*math.sin(i/22*math.pi)**.55
        z = 1.34*math.sqrt(max(0,1-(x/1.45)**2-(arc/1.49)**2))+.06+depth
        v.extend((place(x,arc+low*taper,z),place(x,arc+high*taper,z)))
        if i:
            a = 2*i
            f.append((a-2,a,a+1,a-1))
    geo = bpy.data.meshes.new(name)
    geo.from_pydata(v,[],f)
    ob = bpy.data.objects.new(name,geo)
    bpy.context.collection.objects.link(ob)
    ob.data.materials.append(mat)
    ob.parent = parent
    return ob

jaw = empty('Jaw')
smile('Mouth lining',black,-.16,.14)
smile('Lower lip',rim,-.16,-.106,jaw,.016)
for i in range(11):
    x = (i-5)*.126
    arc = -.52 + .41*(x/.76)**2
    z = 1.34*math.sqrt(max(0,1-(x/1.45)**2-(arc/1.49)**2))+.077
    for lower in (False, True):
        y = arc + (.041 if not lower else -.090)
        o = ellipsoid('Tooth', (x,y,z), (.055,.065-abs(x)*.045 if not lower else .035,.024), teeth, jaw if lower else None, 6)
        o.rotation_euler.y = (i-5)*.045
for side in (-1,1):
    x = side*.391
    ellipsoid('Socket',(x,.241,1.242),(.224,.132,.061),black,steps=12)
    eye = empty('EyeLeft' if side < 0 else 'EyeRight',(x,.24,1.277))
    ellipsoid('Eyeball',(0,0,0),(.178,.104,.085),white,eye)
    ellipsoid('Iris',(0,0,.082),(.061,.068,.012),iris,eye,10)
    ellipsoid('Pupil',(0,0,.092),(.032,.044,.009),pupil,eye,10)

# Join each animated part's small details into one mesh so they batch by material.
for parent in (jaw, bpy.data.objects['EyeLeft'], bpy.data.objects['EyeRight'], None):
    for mat in (rim, black, teeth, white, iris, pupil):
        parts = [o for o in bpy.context.scene.objects if o.type=='MESH' and o.parent==parent and o.data.materials[0]==mat]
        if len(parts) > 1:
            bpy.ops.object.select_all(action='DESELECT')
            for part in parts:
                part.select_set(True)
            bpy.context.view_layer.objects.active = parts[0]
            bpy.ops.object.join()

bpy.ops.export_scene.gltf(filepath=str(ART/'moon.glb'), export_format='GLB', export_image_format='WEBP')

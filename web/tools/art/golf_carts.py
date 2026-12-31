"""Run with Blender's Python from web/. Dimensions in side elevation pixels at 700px sheet width."""
import bpy, bmesh, os
from math import sin, cos, pi, copysign
from mathutils import Vector


bpy.ops.wm.read_factory_settings(use_empty=True)
orange, cream, red, wine, white = 'e86323','e7dec6','98050e','80434b','eeeee9'
steel, black, rubber, green = 'dbd9d2','211f20','383637','435e32'
palette = []


def loft(color, rings):
    start = len(verts)
    n = len(rings[0])
    for j, ring in enumerate(rings):
        verts.extend(ring)
        k = start+j*n
        if j:
            for i in range(n):
                a,b = k+i,k+(i+1)%n
                faces.append(([a-n,b-n,b,a],color))
    faces.extend([(list(range(start,start+n)),color),(list(range(k,k+n)),color)])

def power(a,p):
    return copysign(abs(a)**p,a)

def shell(c,rows,z=0,p=.36,n=20):
    loft(c, [[((l+r+(r-l)*power(cos(t),p))/2,y,z+w*power(sin(t),p))
              for t in (2*pi*i/n for i in range(n))] for y,l,r,w in rows])

def pad(c,x,y,z,l,h,w,n=16):
    shell(c,[(y+h*a,x-l*b,x+l*b,w*b) for a,b in [(-1,.81),(-.75,.97),(0,1),(.8,.97),(1,.82)]],z,n=n)

def tube(c,r,*points,n=7):
    path = list(map(Vector,points))
    if (path[-1]-path[0]).length > 25:
        path.insert(1,path[0].lerp(path[1],.08))
        path.insert(-1,path[-1].lerp(path[-2],.08))
    rings=[]
    for i,v in enumerate(path):
        d=(path[min(i+1,len(path)-1)]-path[max(i-1,0)]).normalized()
        u=d.orthogonal().normalized() if not rings else d.cross(b).normalized()
        b=u.cross(d)
        rings.append([tuple(v+r*(u*cos(j*2*pi/n)+b*sin(j*2*pi/n))) for j in range(n)])
    loft(c,rings)

def panel(c,outline,z,w):
    x=sum(a for a,b in outline)/len(outline)
    y=sum(b for a,b in outline)/len(outline)
    loft(c,[[(x+(a-x)*s,y+(b-y)*s,z+w*t) for a,b in outline]
            for t,s in [(-1,.96),(-.98,1),(-.8,1),(.8,1),(.98,1),(1,.96)]])

def body():
    if O:
        panel(orange,[(520,224),(526,175),(529,171),(594,170),(602,165),(608,152),(616,147),(632,147),
                      (649,152),(662,162),(670,175),(672,192),(667,205),(655,215),(637,222),(617,223),
                      (601,218),(579,209),(567,208),(561,211),(558,224),(555,224),(539,224)],0,75)
        shell(orange,[(153,414,427,12),(163,405,433,20),(189,396,441,27),(194,396,441,27)],p=.75)
        for s in [-1,1]:
            tube(orange,3.6,(523,219,58*s),(481,218,61*s),(460,205,56*s),(439,178,41*s),(436,157,32*s),
                 (445,141,26*s),(460,134,20*s),(482,131,18*s),(506,137,12*s),(533,154,8*s),n=9)
            tube(black,3,(560,226,48*s),(484,225,48*s),(458,216,43*s),(420,177,19*s))
        shell('e8e4da',[(23,526,537,6),(33,478,597,58),(37,459,615,70),(43,458,616,71)],p=.55)
        tube(black,2,(596,175,0),(614,126,0),(614,43,0),(607,38,0),(460,38,0))
        tube(black,2,(614,62,0),(633,96,0),(643,155,0))
        for s in [-1,1]:
            tube(black,1.4,(633,155,s*36),(633,136,s*36),(622,126,s*36),(655,126,s*36),(645,136,s*36),(645,156,s*36))
            tube(black,1.2,(614,91,0),(614,49,s*56),(474,42,s*56))
        shell(black,[(210,428,537,65),(215,425,535,68),(220,448,533,65)],p=.55)
        for s in [-1,1]:
            panel(orange,[(426,170),(445,164),(456,170),(451,197),(440,192)],s*28,4)
            tube(orange,3,(420,180,15*s),(439,178,42*s),(455,202,57*s),(477,217,61*s))
            tube(black,2,(614,84,0),(614,46,54*s))
        shell(orange,[(151,421,435,22),(156,421,436,27),(179,426,442,42),(194,433,448,52)],p=.52)
        tube(orange,4,(533,171,0),(533,149,0),(537,146,0))
    else:
        rows=[(123,415,450,18),(131,404,452,32),(144,383,456,56),(165,371,466,66),(174,370,470,67),(177,370,470,67)]
        shell(cream,rows,p=.87)
        for i,(x,y,z) in enumerate(verts):
            # Return the skirt around the carpet, leaving the crown under the tiller.
            inset=max(0,1-(z/54)**2)*max(0,x-418)*min(1,max(0,(y-134)/22))
            verts[i]=(x-inset,y+max(0,y-144)*.87*(x-370)/100,z)
        panel(green,[(436,138),(438,139),(469,195),(460,195)],0,35)
        shell(cream,[(145,509,609,53),(151,508,625,63),(161,508,629,68),(190,510,629,69),(196,514,628,67)])
        pad(cream,648,191,0,29,5,66)
        for s in [-1,1]:
            panel(red,[(513,184),(528,171),(547,164),(568,161),(610,161),(670,165),(675,168),(678,190),(678,194),(672,194),(569,199),(562,206),(548,206),(530,198)],s*67,3)
            pad(cream,646,174,s*57,31,22,12)
        pad(cream,597,144,0,29,15,48)
        tube(steel,2,(581,100,-55),(581,100,55))
        pad(cream,622,171,0,6,18,47)
        pad(green,487,197,0,24,2,59)
        pad(steel,501,203,0,36,4,62)
    x,y=(562,159) if O else (546,135)
    pad(white if O else wine,x,y,0,34 if O else 28,11,58)
    if O:
        panel(white,[(579,152),(582,130),(590,114),(606,114),(598,148)],0,58)
    else:
        panel(wine,[(556,122),(560,96),(563,90),(581,91),(576,122)],0,54)
    for s in [-1,1]:
        z=s*60
        tube(steel,1.7,(x-28,y+10,z),(x-28,y-11,z),(x-24,y-18,z),(x-19,y-19,z),(x+24,y-19,z),(x+28,y+9,z))
        tube(steel,1.6,(x+24,y-17,z),(x+32,y-43,z),(x+34,y-44,0))

def details():
    x,y,z,_=wheels[1]
    tube(black,5,(x,y,-z),(x,y,z),n=8)
    pad(rubber,x,y,0,10,9,13,10)
    if O:
        # Shelf and basket behind the seat, with a low lip and wraparound guard.
        pad(black,642,149,0,16,2,37)
        tube(black,2,(652,125,-37),(652,125,37))
        for s in [-1,1]:
            tube(black,2,(652,125,s*37),(652,163,s*37))
            tube(black,2,(653,128,s*37),(615,128,s*37),(614,128,0))
        for x in (624,654):
            tube(black,1.6,(x,127,-40),(x,127,40))
        for side in [-1,1]:
            pad(orange,660,185,side*57,14,29,17)
        tube(black,4,(673,204,-70),(673,204,70))
        for s in (-1,1):
            tube(black,2,(654,128,s*37),(670,144,s*37),(670,204,s*37))
            tube(steel,1.7,(667,164,s*38),(667,164,0))
            tube(black,2,(614,80,0),(598,42,s*45))
        for s in [-1,1]:
            z=s*75.4
            for y,l,r in [(183,544,651),(192,569,658)]:
                tube(black,1.1,(l,y,z),(r,y,z))
            tube(steel,1.6,(614,169,z),(631,169,z))
            tube(black,1.3,(614,71,0),(602,45,s*52),(545,39,s*52))
            tube(black,1.5,(614,128,0),(637,128,s*38))
            tube(orange,3,(440,183,s*33),(442,165,s*32),(455,164,s*30))
        for s in [-1,1]:
            for i in range(24):
                x=467+i*6.05
                z=s*71*(1-abs((x-537)/82)**5)**.3
                tube('e7ddcc',3.7,(x,38,z),(x,47,z),n=5)
            for i in range(18):
                z=-56+i*6.6
                x=537+s*79*(1-abs(z/74)**4)**.32
                tube('e7ddcc',3.7,(x,38,z),(x,47,z),n=5)
    else:
        pad(cream,484,202,0,41,5,65)
        pad(green,479,194,0,39,2,62)
        pad(cream,515,176,0,8,28,63)
        pad(cream,423,127,0,20,5,21)
        pad('996747',423,122,0,13,2,11)
        pad(steel,674,194,0,6,3,68)
        pad(steel,599,128,0,6,3,6)
        for s in [-1,1]:
            tube(steel,1.5,(523,158,s*65),(541,158,s*67))
            tube(steel,3,(677,194,s*66),(628,198,s*66))
            tube(steel,3,(467,205,s*63),(424,192,s*64),(385,181,s*31),(370,173,0))
            tube(steel,1.3,(513,150,s*61),(516,131,s*61),(520,124,s*61),(575,124,s*61))
            tube(steel,1.5,(580,133,s*58),(581,100,s*58),(578,96,s*55),(578,96,0))
            tube(steel,1.3,(645,151,s*46),(670,151,s*46),(673,155,s*44),(673,155,0))
            tube(steel,1,(552,189,s*69),(552,189,s*71))
        for z in range(-36,42,12):
            tube(cream,1.3,(628,186,z),(665,186,z))
    x,y=(562,159) if O else (546,135)
    leather=white if O else wine
    for s in [-1,1]:
        tube(steel,1.8,(x+27,y+22,s*54),(x+31,y-26,s*54))
        tube(leather,1.4,(x-27,y+2,s*55),(x+25,y+2,s*55))
    for z in range(-45,46,15):
        pad(leather,x,y-8,z,26,4,7.8,8)
        tube(leather,3,(x+19,y-16,z),(x+22,y-40,z),n=6)
        tube('cbbca5' if O else '592432',1.3,(x+20,y-27,z),(x+23,y-27,z),n=6)

def wheel(x,y,z,r):
    rings=[(-13,.52),(-13,.78),(-11,.95),(-8,1),(8,1),(11,.95),(13,.78),(13,.52)]
    for i in range(22):
        t=i*pi/11
        a,b=x+(r-.6)*cos(t),y+(r-.6)*sin(t)
        tube(rubber,1,(a,b,z-8),(a+sin(t)*1.5,b-cos(t)*1.5,z+8),n=4)
    loft(black,[[(x+cos(i*pi/12)*r*b,y+sin(i*pi/12)*r*b,z+a) for i in range(24)] for a,b in rings])
    for s in [-1,1]:
        tube(rubber if O else cream,r*.55,(x,y,z+s*10),(x,y,z+s*13.3),n=16)
        tube(steel,r*.37,(x,y,z+s*13),(x,y,z+s*14.8),n=14)
        tube(black,r*.16,(x,y,z+s*14.5),(x,y,z+s*16),n=8)

def steering(x,y,z,r):
    for s in [-1,1]:
        tube(black,2.4,(x,y,s*15),(x+18,y-64,s*15),(x+18,y-64,0))
        a,b=(510,123) if O else (491,91)
        tube(black if O else cream,2.7,(a,b,s*(31 if O else 16)),(a,b,s*(45 if O else 32)),n=10)
    if O:
        tube(steel,2,(423,162,0),(431,143,0),(445,130,0),(462,123,0),(481,121,0),(510,123,0))
        tube(steel,2,(510,123,-43),(510,123,43))
    else:
        tube(red,2,(414,126,0),(417,116,0),(423,110,0),(491,91,0))
        tube(red,2,(491,91,-29),(491,91,29))
    if O:
        tube(black,3,(403,162,0),(422,157,0))
        tube(steel,8,(393,160,0),(404,160,0),(410,162,0),n=14)
        tube(white,7,(392,160,0),(394,160,0),n=14)

def part(name,pivot,limit):
    mesh=bpy.data.meshes.new(name)
    def local(p):
        x,y,z=Vector(p)-Vector(pivot)
        return z*scale,x*scale,-y*scale
    mesh.from_pydata(list(map(local,verts)),[],[f for f,c in faces])
    obj=bpy.data.objects.new(prefix+name,mesh)
    bpy.context.collection.objects.link(obj)
    x,y,z=pivot
    obj.location=z*scale,(x-524)*scale,(ground-y)*scale
    for m in materials: mesh.materials.append(m)
    uv=mesh.uv_layers.new()
    for poly,(_,c) in zip(mesh.polygons,faces):
        if c not in palette: palette.append(c)
        k=palette.index(c)
        poly.material_index=int(c==steel)
        poly.use_smooth=True
        for j in poly.loop_indices:
            a,b,d=verts[mesh.loops[j].vertex_index]
            uv.data[j].uv=((k%4+.5+(a-524)/380)/4,(k//4+.5+(b-130+d*.25)/340)/4)
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>8])
    bm.to_mesh(mesh)
    bm.free()
    bpy.context.view_layer.objects.active=obj
    def reduce_to(count):
        triangles=sum(len(p.vertices)-2 for p in obj.data.polygons)
        if triangles>count:
            mod=obj.modifiers.new('reduce','DECIMATE')
            mod.ratio=count/triangles
            mod.use_collapse_triangulate=True
            bpy.ops.object.modifier_apply(modifier=mod.name)
    if name=='Body':
        mod=obj.modifiers.new('shape','SUBSURF')
        mod.levels=1
        bpy.ops.object.modifier_apply(modifier=mod.name)
    reduce_to(limit)
    obj.data.validate()
    print(obj.name,sum(len(p.vertices)-2 for p in obj.data.polygons))
    verts.clear()
    faces.clear()
    return obj

materials=[]
atlas=bpy.data.images.new('Cart paint',1024,1024)
for name in ['Enamel','Chrome']:
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    tree=mat.node_tree
    shader=tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value=.22 if materials else .37
    shader.inputs['Metallic'].default_value=.93 if materials else 0
    tex=tree.nodes.new('ShaderNodeTexImage')
    tex.image=atlas
    tree.links.new(tex.outputs[0],shader.inputs['Base Color'])
    materials.append(mat)

for O in (False,True):
    prefix='Sun' if O else 'Rose'
    scale=2.4/310
    ground=249 if O else 225
    verts,faces=[],[]
    wheels=[(404,220,0,29),(587,220,52,29),(587,220,-52,29)] if O else [(409,202,0,23),(593,200,53,25),(593,200,-53,25)]
    base=(524,ground,0)
    body()
    details()
    parts=[part('Body',base,6000)]
    steering(*wheels[0])
    parts.append(part('Steer',wheels[0][:3],900))
    for name,pos in zip(['Front','Left','Right'],wheels):
        wheel(*pos)
        parts.append(part(name,pos[:3],790))
    pedal=(466,ground-31,14)
    tube(black,2,pedal,(474,ground-49,14))
    tube(rubber,4,(474,ground-49,8),(474,ground-49,20))
    parts.append(part('Pedal',pedal,100))
    bpy.ops.object.select_all(action='DESELECT')
    for ob in parts: ob.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]
    bpy.ops.object.duplicate()
    bpy.ops.object.join()
    obj=bpy.context.object
    obj.name=prefix+'Far'
    mod=obj.modifiers.new('distance','DECIMATE')
    mod.ratio=880/sum(len(p.vertices)-2 for p in obj.data.polygons)
    mod.use_collapse_triangulate=True
    bpy.ops.object.modifier_apply(modifier=mod.name)

    obj.data.validate()
    print(obj.name,sum(len(p.vertices)-2 for p in obj.data.polygons))

import numpy as np
rng=np.random.default_rng(42)
pixels=np.zeros((1024,1024,4),dtype=np.float32)
pixels[:,:,3]=1
for i,c in enumerate(palette):
    x,y=i%4*256,i//4*256
    rgb=np.array(list(bytes.fromhex(c)))/255
    noise=rng.normal(1,.009 if c!=green else .23,(256,256,1))
    pixels[y:y+256,x:x+256,:3]=rgb*noise
atlas.pixels.foreach_set(pixels.ravel())
atlas.pack()
bpy.ops.export_scene.gltf(filepath=os.path.abspath('src/art/golfCarts.glb'),export_format='GLB',export_yup=True)

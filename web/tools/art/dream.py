"""Build the parade meshes with Blender Python. Run from web/: blender-python tools/art/dream.py."""
import math
import os
import random
from pathlib import Path

import bpy
from mathutils import Vector

ART = Path('src/areas/dream/art')
rng = random.Random(179)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
material = bpy.data.materials.new('Parade vertex paint')
material.use_nodes = True
nodes = material.node_tree.nodes
paint = nodes.new('ShaderNodeVertexColor')
paint.layer_name = 'Paint'
material.node_tree.links.new(paint.outputs['Color'], nodes.get('Principled BSDF').inputs['Base Color'])

FUR, BRASS, WOOD, HIDE, WOOL = .16, .36, .56, .76, .96
GOLD, LIP, DARK = 0xc2924c, 0xe7bf73, 0x342819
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
            width, height = row[3:5]
            for i in range(n):
                a = i * math.tau / n
                pigment, shade = marks(j, a) if marks else (tint, 1.)
                self.point(center + across * (math.cos(a) * width) + up * (math.sin(a) * height),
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

    def bell(self, start, end, radius, bore, n=14, part=0, tint=GOLD, patina=False):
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
            if patina and math.sin(a*11+j*.7)*math.cos(a*5-j) > .36:
                return 0x68765b, .93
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


# Body length, rib cage, rump, shoulder, leg length, pelage and foot colors.
LAND = {
    'Deer':     (.77, .23, .24, .32, .76, 0xa87b50, HOOF),
    'Bear':     (.88, .40, .43, .49, .50, 0x664331, 0x453228),
    'Fox':      (.52, .16, .17, .23, .42, 0xbb572b, 0x402c27),
    'Rabbit':   (.32, .15, .20, .18, .19, 0xae9074, 0x88705e),
    'Squirrel': (.27, .13, .15, .18, .17, 0x94654d, 0x855749),
    'Raccoon':  (.48, .22, .25, .28, .26, 0x807c6a, 0x45413b),
    'Moose':    (.91, .30, .35, .52, 1.00, 0x654737, 0x44372d),
}


def animal(name, proportions):
    length, width, rump, shoulder, leg, tint, feet = proportions
    s = Shape()
    y = leg + rump*.59
    def coat(j, a):
        underside = math.sin(a)
        light = .94+.10*math.sin(a)+.055*math.sin(j*9+a*7)
        pale = name in ('Deer','Fox','Rabbit','Squirrel') and underside < -.70 and 1 < j < 9
        return (CREAM if pale else tint), light

    trunk = [(0,y,-length,.010,.015), (0,y+.01,-length*.91,width*.66,rump*.66),
             (0,y,-length*.67,width*.96,rump*.96), (0,y-.02,-length*.31,width,rump),
             (0,y-.05,0,width*.82,rump*.88), (0,y-.05,length*.27,width*.89,rump*.93),
             (0,y+.02,length*.55,width*.95,shoulder), (0,y+.02,length*.74,width*.79,shoulder*.79),
             (0,y+.02,length*.92,width*.42,shoulder*.46), (0,y+.06,length*.98,.016,.022)]
    s.tube(trunk, 12, tint, marks=coat)
    fore, back = length*.59, -length*.64
    pivots = []
    for z in (fore, back):
        for side in (-1,1):
            x = side*width*.73
            y0 = leg+.10
            pivots.extend((x,y0,z))
            part = len(pivots)//3
            hind = z == back
            heavy = .97 if name in ('Bear','Rabbit','Squirrel','Raccoon') else .59
            r = width*heavy*(1.17 if hind else 1)
            bend = length*(.17 if hind else -.065)
            toes = .045 + width*.24
            rows = [(x, y0+.15,z,r*.39,r*.51), (x,y0+.06,z,r*.94,r),
                    (x,y0-leg*.22,z+bend,r*.78,r*.82),
                    (x,y0-leg*.49,z-bend*.42,r*.46,r*.52),
                    (x,y0-leg*.77,z,r*.33,r*.37),
                    (x,.055,z+toes*.35,r*.42,toes),
                    (x,.014,z+toes*.52,r*.42,toes*.99), (x,.012,z+toes*.52,.002,.002)]
            s.tube(rows, 7, tint, part=part, axis=(0,0,1),
                   marks=lambda j,a: (feet if j >= (4 if name in ('Fox','Bear') else 5) else tint, .91+.1*math.sin(a)))

    long = name in ('Moose','Deer')
    z = length*.82
    top = y + (shoulder*.65 + (.38 if name == 'Deer' else .45 if name == 'Moose' else .045))
    bend = top-y
    # The neck narrows into the heel or socket of each instrument.
    s.tube([(0,y-.10,z-.16,width*.71,width*.68), (0,y+bend*.39,z-.02,width*.65,width*.62),
            (0,y+bend*.76,z+.10,width*.50,width*.49), (0,top,z+.16,width*.38,width*.42)],
           10,tint,axis=(0,0,1), marks=lambda j,a:(CREAM if long and math.cos(a)>.75 else tint,.95))
    z += .14
    if name == 'Bear':
        # Steam-bent maple drum, calfskin, hoops and alternating tension cords.
        s.tube([(0,top,z-.09,.13,.13),(0,top,z-.01,.27,.27),(0,top,z+.28,.27,.27),
                (0,top,z+.30,.284,.284),(0,top,z+.34,.284,.284),(0,top,z+.35,.24,.24),
                (0,top,z+.365,.001,.001)], 16, 0x9e4e32, WOOD,
                marks=lambda j,a: (0xe7ce99 if j>=5 else 0x68432e if j in (1,3,4) else 0x9d5435, .88+.08*math.sin(a*5)))
        for i in range(8):
            a=i*math.tau/8
            s.wire([(math.cos(a)*.275,top+math.sin(a)*.275,z),
                    (math.cos(a+.32)*.276,top+math.sin(a+.32)*.276,z+.15),
                    (math.cos(a)*.28,top+math.sin(a)*.28,z+.3)], .012,0xcbad79,4,HIDE)
    elif name == 'Deer':
        s.wire([(0,top-.09,z),(-.22,top-.04,z+.06),(-.30,top+.13,z+.12),
                (-.20,top+.30,z+.18),(.02,top+.31,z+.23),(.19,top+.20,z+.24),
                (.16,top+.035,z+.23),(-.09,top+.02,z+.23),(-.18,top+.14,z+.24),
                (-.04,top+.19,z+.31),(.02,top+.10,z+.45)], .052,n=8)
        s.bell((.02,top+.1,z+.38),(.08,top+.04,z+.78),.27,.050,16)
        for i in range(3):
            s.wire([(-.11+i*.083,top+.12,z+.19),(-.11+i*.083,top+.25,z+.21)],.022,LIP)
    elif name == 'Fox':
        s.bell((0,top+.11,z-.04),(0,top+.10,z+.55),.172,.038)
        s.wire([(0,top+.11,z),(.04,top-.07,z+.05),(.04,top-.09,z+.36),(-.02,top-.06,z+.39),
                (-.04,top+.055,z+.34),(-.04,top+.065,z+.04),(0,top+.08,z)],.032,n=8)
        for i in range(3):
            zz=z+.075+i*.084
            s.wire([(0,top-.06,zz),(0,top+.185,zz)],.025)
            s.wire([(0,top+.182,zz),(0,top+.20,zz)],.034,LIP)
    elif name == 'Rabbit':
        s.round((0,top+.025,z+.09),(.132,.128,.155),0x2e2725,WOOD,n=9,rings=6)
        for side in (-1,1):
            a=(side*.06,top+.03,z+.06)
            b=(side*.132,top+.46,z+.155)
            s.bell(a,b,.090,.024,9,tint=0x4b433c)
            for k in range(3):
                s.round((side*(.084+k*.011),top+.135+.066*k,z+.123+k*.013),(.019,.023,.018),0xc4b5a4,BRASS,n=6,rings=3)
    elif name in ('Raccoon','Squirrel'):
        violin = name == 'Squirrel'
        h = .23 if violin else .19
        widths = [.14,.205,.182,.104,.142,.161,.09] if violin else [.04,.122,.174,.178,.174,.122,.04]
        mid = top+.09
        def varnish(j,a):
            return (0xb56c35 if violin else 0xe7ce9d) if math.sin(a)>-.01 else 0x6e3d29, .93+.07*math.cos(a*5+j)
        s.tube([(0,mid+h*(j/8*2-1),z+.12,w,.078) for j,w in enumerate([.001,*widths,.001])],
               12,0xbb703b,WOOD,axis=(0,0,1),marks=varnish)
        s.box((0,mid+.28,z+.072),(.062,.35,.060),0x76482f,WOOD)
        s.box((0,mid+.418,z+.082),(.092,.090,.073),0x57372b,WOOD)
        s.box((0,mid-.084,z+.216),(.113,.025,.025),0xb98650,WOOD)
        for i in range(4):
            x=(i-1.5)*.017
            s.wire([(x,mid-.133,z+.196),(x,mid-.084,z+.235),(x*.72,mid+.435,z+.112)],.0036,0xe7c794,4,HIDE)
            s.wire([(-.06,mid+.314+i*.030,z+.082),(.06,mid+.314+i*.030,z+.082)],.012,0x967456,5,WOOD)
        if violin:
            for side in (-1,1):
                s.wire([(side*.102,mid-.10,z+.183),(side*.082,mid-.05,z+.196),(side*.102,mid+.01,z+.183)],
                       .010,0x44291d,4,WOOD)
    else:
        for side in (-1,1):
            ps = [(side*.031,top-.05,z),(side*.25,top+.075,z+.025),(side*.49,top+.23,z+.01),
                  (side*.64,top+.47,z-.015),(side*.62,top+.60,z-.036),(side*.50,top+.52,z-.045),
                  (side*.39,top+.44,z-.041),(side*.29,top+.48,z-.045),(side*.16,top+.48,z-.04),
                  (side*.09,top+.39,z-.035),(side*.031,top-.05,z)]
            s.wire(ps,.041,0xa67b52,7,WOOD,axis=(0,0,1))
            for i in range(6):
                x=.12+i*.067
                s.wire([(side*x,top+.44+max(0,x-.32)*.14,z-.028),
                        (side*x,top+.01+x*x*1.15,z+.012)],.0045,0xe7c27b,4,HIDE,axis=(0,0,1))
        s.round((0,top-.03,z+.104),(.133,.19,.126),0x98704b,WOOD)
    if name in ('Fox','Squirrel','Raccoon'):
        if name == 'Squirrel':
            tail = [(0,y,-length,.062,.062),(0,y+.07,-length-.14,.09,.085),(0,y+.21,-length-.25,.13,.15),
                    (0,y+.39,-length-.27,.14,.15),(0,y+.55,-length-.20,.115,.13),(0,y+.64,-length-.12,.006,.009)]
        else:
            tail = [(0,y,-length,.064,.066),(0,y+.025,-length-.13,.10,.10),(0,y+.006,-length-.29,.114,.095),
                    (.035,y-.018,-length-.44,.086,.075),(.060,y-.062,-length-.58,.050,.047),(.069,y-.073,-length-.64,.007,.005)]
        def tail_coat(j,a):
            if name == 'Raccoon':
                return (0x3d3931 if j % 2 else 0xa39b84),.93
            return (0xe4cba8 if name == 'Fox' and j>3 else tint),.94+.06*math.sin(a*7+j)
        s.tube(tail, 10, tint, part=5, axis=(1,0,0), marks=tail_coat)
    else:
        s.round((0,y+.1,-length),(.089,.094,.128 if long else .093),CREAM if name in ('Deer','Rabbit') else tint,n=8,rings=4)
    s.build(name, pivots=pivots)


for name, proportions in LAND.items():
    animal(name, proportions)


def fish(name, salmon):
    s = Shape()
    tint = 0x8e9b7b if salmon else 0x96a787
    belly = 0xd9c5a0 if salmon else 0xcdd0b0
    band = 0xba7777 if salmon else 0xbc8887
    size = 1.24 if salmon else .94
    rows = [(-.86,.022,.042),(-.72,.035,.065),(-.57,.063,.11),(-.38,.105,.16),(-.16,.132,.198),
            (.07,.151,.204),(.24,.151,.184),(.39,.121,.144),(.53,.081,.092),(.58,.036,.054)]
    specks = set((rng.randrange(2,9),rng.randrange(16)) for _ in range(54))
    def skin(j,a):
        sin = math.sin(a)
        base = belly if sin < -.38 else band if abs(sin)<.22 else tint
        return (0x535548 if (j,round(a*16/math.tau)) in specks and sin>.1 else base), .92+.10*sin
    s.tube([(0,0,z*size,w*size,h*size) for z,w,h in rows],17,tint,HIDE,marks=skin)
    def fin(points):
        mid=tuple(sum(p[i] for p in points)/len(points) for i in range(3))
        center=s.point(mid,0x9c8066,HIDE)
        ends=[s.point(p,0x786b58,HIDE) for p in points]
        for i,idx in enumerate(ends):
            s.faces.append((center,idx,ends[(i+1)%len(ends)]))
    fin([(0,.04,-.78*size),(0,.24,-1.02*size),(0,.30,-1.13*size),(0,.10,-1.08*size),
         (0,0,-.99*size),(0,-.12,-1.10*size),(0,-.25,-1.16*size),(0,-.17,-.97*size),(0,-.04,-.78*size)])
    fin([(0,.17,-.33*size),(0,.35,-.39*size),(0,.30,-.23*size),(0,.18,-.045*size)])
    fin([(0,.118,-.56*size),(0,.196,-.61*size),(0,.101,-.64*size)])
    for side in (-1,1):
        fin([(side*.10,-.08,.31*size),(side*.24,-.17,.09*size),(side*.29,-.15,-.12*size),
             (side*.12,-.08,.11*size)])
        fin([(side*.05,-.12,-.18*size),(side*.17,-.25,-.39*size),(side*.06,-.11,-.45*size)])
    if salmon:
        s.bell((0,.062,.39),(0,.09,1.20),.166,.037)
        s.wire([(-.07,.055,.49),(-.10,-.09,.58),(-.10,-.12,.85),(.10,-.12,.85),(.10,-.11,.59),(.03,.04,.62)],.036)
        # The U-shaped sliding sleeve and grip share one motion channel.
        s.wire([(-.081,-.057,.67),(-.081,-.057,1.07),(-.067,-.058,1.139),(0,-.058,1.158),
                (.067,-.058,1.139),(.081,-.057,1.07),(.081,-.057,.67)],.025,LIP,8,part=6)
        s.wire([(-.082,-.057,.77),(.082,-.057,.77)],.022,GOLD,part=6)
    else:
        s.wire([(0,.01,.40),(0,-.18,.52),(0,-.24,.60),(0,-.22,.73),(0,-.11,.80),(0,.11,.83),(0,.25,.94)],.069,n=10)
        s.bell((0,.10,.83),(0,.32,1.02),.152,.062)
        for i in range(5):
            z=.515+i*.062
            s.round((.058,-.186,z),(.023,.026,.024),0xeed8aa,BRASS,n=7,rings=4)
    s.build(name)


fish('Trout', False)
fish('Salmon', True)


def hull(shape, length, beam, deep, tint, motor=False):
    # Outer planks, rolled gunwale and an open interior on a flared sheer line.
    rings = 20
    def hull_tint(j, a):
        if motor:
            return (0xe2c5a2 if j in (0,1,7,8,9) else 0x599392 if j in (2,3) else tint),.94+.06*math.cos(a*4)
        return (0xe0a269 if j in (0,7,8,9) else tint), .87+.13*math.cos(a*5+j)
    for j,(angle,rise,w) in enumerate([(0,0,1),(.16,-.15,1),(.38,-.47,.94),(.72,-.83,.72),(1.57,-1,0),
                                        (2.42,-.83,-.72),(2.76,-.47,-.94),(2.98,-.15,-1),(3.14,0,-1),
                                        (3.16,.02,-.925),(3.4,-.56,-.72),(4.72,-.84,0),
                                        (6.04,-.56,.72),(6.28,.02,.925),(6.29,0,1)]):
        start = len(shape.points)
        for i in range(rings+1):
            v=i/rings
            if motor:
                width=math.sin(math.pi*(.31+.69*v))**.69
            else:
                width=math.sin(math.pi*v)**.72
            y=deep*(rise+.17*(2*v-1)**4)
            tint_at, shade=hull_tint(j,v*math.tau)
            shape.point((beam*w*max(.012,width),y,(v-.5)*length),tint_at,WOOD,shade=shade)
            if j and i:
                k=start+i
                shape.faces.append((k-(rings+1)-1,k-(rings+1),k,k-1))
    if motor:
        shape.box((0,-deep*.37,-length*.46),(beam*1.66,deep*.67,length*.061),0xa79178,WOOD)
    for z in (-.23,.11):
        shape.box((0,-deep*.39,length*z),(beam*1.73,deep*.13,length*.094),0xa77044,WOOD)


def wing(s, side, span, chord, tint, shade, pelican=False):
    rows = [(0,.00,-.44),(.23,.07,-.54),(.49,.05,-.48),(.68,-.05,-.44),(.82,-.16,-.40),(1.,-.31,-.34)]
    if not pelican:
        rows = [(0,.0,-.44),(.27,.15,-.46),(.53,.16,-.33),(.77,.075,-.23),(.93,-.025,-.17),(1.,-.09,-.12)]
    part = 1 if side < 0 else 2
    s.tube([(side*x*span,.06*x*x*span,(front+back)*.5*chord,.075*chord*(1.012-x),
             (front-back)*.5*chord) for x,front,back in rows],10,tint,HIDE,part,axis=(0,0,1),
           marks=lambda j,a: (shade if j>=4 else tint,.87+.13*math.sin(a)))
    count=9 if pelican else 7
    for i in range(count):
        t=i/(count-1)
        x=(.33+.5*t)*span
        z=(-.24+.15*t)*chord
        p=[(side*x,0,z),(side*(x+span*(.10+.08*t)),.013,z-chord*.055),
           (side*(x+span*(.05+.13*t)),.024,z-chord*(.38-.085*t)),(side*x,-.012,z-chord*.24)]
        s.card(p,shade if i%3!=1 else tint,HIDE,part)


def bird(pelican):
    s=Shape()
    if pelican:
        hull(s,2.6,.52,.36,0xb4744d,True)
        s.box((0,.018,.74),(.73,.06,.78),0xab7750,WOOD)
        s.box((0,.22,.40),(.55,.29,.053),0x84a5a6,HIDE)
        s.box((0,.24,-1.26),(.22,.49,.26),0x8a9894,BRASS)
        for side in (-1,1):
            s.box((side*.103,.248,-1.403),(.20,.035,.025),0xb1aba0,BRASS,part=3)
        s.wire([(0,.06,.27),(0,.30,.29),(0,.49,.39),(0,.67,.62),(0,.63,.86)],.135,0xe6d6bb,12,HIDE)
        s.round((0,.646,.819),(.14,.16,.23),0xeadaad,HIDE,n=12,rings=7)
        s.tube([(0,.630,.91,.126,.070),(0,.57,1.16,.137,.115),(0,.565,1.57,.10,.078),
                (0,.593,1.92,.033,.027),(0,.570,1.97,.004,.005)],10,0xc39966,HIDE,
               marks=lambda j,a: (0xe0b785 if math.sin(a)>0 else 0xb38b68,.96))
        for side in (-1,1):
            s.round((.124*side,.684,.905),(.020,.031,.023),0x37302b,HIDE,n=7,rings=4)
            wing(s,side,2.61,1.45,0xe4d3b8,0x574839,True)
    else:
        hull(s,.49,.101,.085,0x8b4b34)
        s.round((0,.086,.138),(.058,.062,.085),0x68816c,HIDE,n=10,rings=6)
        s.round((0,.049,.179),(.047,.045,.055),0xbe6265,HIDE,n=9,rings=5)
        for side in (-1,1):
            s.round((.051*side,.103,.16),(.011,.015,.015),0x241b1e,HIDE,n=6,rings=3)
            wing(s,side,.224,.23,0x849c84,0x4b564b)
        s.tube([(0,.088,.184,.020,.019),(0,.077,.273,.011,.009),(0,.07,.358,.001,.002)],8,0x443831,HIDE)
        s.card([(-.055,-.02,-.159),(-.074,-.03,-.323),(0,-.04,-.29),(.074,-.03,-.323),(.055,-.02,-.159)],0x4b6f58,HIDE)
    s.build('Pelican' if pelican else 'Hummingbird')


bird(False)
bird(True)

canoe = Shape()
hull(canoe,4.14,.59,.40,0x9f613c)
canoe.build('Canoe')
paddle = Shape()
paddle.wire([(0,-.83,0),(0,.69,0)],.021,0xbc8e5d,8,WOOD,axis=(0,0,1))
paddle.box((0,.68,0),(.119,.049,.056),0xdcb27b,WOOD)
paddle.tube([(0,-1.06,0,.048,.010),(0,-1.015,0,.118,.014),(0,-.89,0,.124,.018),
             (0,-.75,0,.093,.023),(0,-.64,0,.026,.029)],9,0xc4945f,WOOD,axis=(0,0,1),
            marks=lambda j,a:(0xb56e41 if j<2 else 0xc99861,.92+.09*math.cos(a*5)))
paddle.build('Paddle')


def mammoth():
    body=Shape()
    shade=0x615044
    shapes=[((0,2.49,-.47),(1.00,1.27,1.62)),((0,2.79,.64),(1.10,1.20,1.25))]
    for (x,y,z),(w,h,l) in shapes:
        body.round((x,y,z),(w,h,l),shade,n=20,rings=10,
                   marks=lambda j,a:(shade,.92+.10*math.sin(a)+.07*math.sin(j*5+a*8)))
    for side in (-1,1):
        for z in (-1.11,.83):
            x=side*(.62 if z<0 else .70)
            body.tube([(x,2.60,z,.22,.30),(x,2.18,z,.53,.63),(x+side*.03,1.63,z+.08,.45,.45),
                       (x+side*.04,1.12,z-.05,.34,.34),(x+side*.06,.52,z-.10,.30,.29),
                       (x+side*.06,.16,z,.36,.37),(x+side*.06,.045,z+.02,.34,.35),(x+side*.06,.04,z+.02,.027,.026)],
                      14,shade,axis=(0,0,1),marks=lambda j,a:(0x57473c if j>3 else shade,.91+.09*math.cos(a*3)))
            for i in range(3):
                body.round((x+side*.06+(i-1)*.145,.104,z+.302),(.085,.074,.070),0x81715e,HIDE,n=7,rings=4)
            for i in range(65):
                a=rng.random()*math.tau
                y=.32+1.68*rng.random()
                w=.285+.100*y
                px=x+math.cos(a)*w+side*.035
                pz=z+math.sin(a)*w
                strand(body,px,y,pz,.10+rng.random()*.24)
    for i in range(740):
        (cx,cy,cz),(w,h,l)=shapes[i%2]
        a=rng.random()*math.tau
        v=rng.uniform(-1,1)
        r=math.sqrt(1-v*v)
        x=cx+w*r*math.cos(a)
        y=cy+h*r*math.sin(a)
        z=cz+l*v
        strand(body,x,y,z,.18+rng.random()*.75)
    body.wire([(0,2.4,-1.94),(0,2.02,-2.08),(.06,1.75,-2.19),(.159,1.45,-2.24)],.069,0x4a392e,9,FUR)
    body.build('MammothBody')

    # This local origin is the shoulder hinge. Ivory and the instrument lower together.
    head=Shape()
    for side in (-1,1):
        head.round((side*.63,-.18,.18),(.18,.38,.33),0x5a493d,n=11,rings=7)
        ps=[(side*.49,-.38,.39),(side*.64,-.73,.57),(side*.72,-1.03,.75),(side*.81,-1.26,1.00),
            (side*.89,-1.31,1.30),(side*.94,-1.20,1.58),(side*.97,-1.02,1.76),
            (side*.98,-.76,1.88),(side*.94,-.49,1.91),(side*.87,-.33,1.87)]
        head.tube([(*p,(.193*(1-i/9)**.74+.003),(.207*(1-i/9)**.70+.003)) for i,p in enumerate(ps)],15,
                  0xc6ab81,HIDE,axis=(1,0,0),marks=lambda j,a:(0xb29b78 if j<4 else 0xcbb895,.85+.16*math.sin(a)+.06*math.sin(j*2+a*3)))
    head.round((0,-.27,.19),(.64,.73,.71),shade,n=15,rings=9)
    for i in range(132):
        a=rng.random()*math.tau
        v=rng.uniform(-1,.9)
        r=math.sqrt(1-v*v)
        strand(head,.64*r*math.cos(a),-.27+.73*r*math.sin(a),.19+.71*v,rng.uniform(.12,.49))
    head.bell((0,.42,.49),(0,.74,1.86),.73,.153,34,patina=True,tint=0xaa9266)
    u=[(0,.44,.61),(-.33,.25,.74),(-.60,.06,.79),(-.67,-.26,.84),(-.63,-.61,.92),
       (-.43,-.88,.99),(-.17,-.93,1.04),(.21,-.91,1.09),(.50,-.74,1.08),(.58,-.40,1.03),(.45,-.09,1.01),(.19,.02,.99)]
    head.wire(u,.137,0xa18961,15)
    for i in range(3):
        x=.30-i*.18
        head.wire([(x,.13,1.07),(x,-.10,1.13),(x,-.56,1.14),(x-.049,-.68,1.18),(x-.148,-.64,1.17),
                   (x-.179,-.45,1.21),(x-.185,-.17,1.19),(x-.146,-.10,1.18),(x-.055,-.072,1.14)],.041,0xb89b69,9)
        head.wire([(x,.047,1.079),(x,.23,1.081)],.054,0xa0875c,11,axis=(0,0,1))
        head.wire([(x,.23,1.081),(x,.248,1.081)],.072,0xc6ac75,11,axis=(0,0,1))
    head.build('MammothHead')


def strand(s, x, y, z, length):
    width=rng.uniform(.018,.054)
    drift=rng.uniform(-.13,.13)
    angle=rng.uniform(0,math.tau)
    n=Vector((x,0,z*.52)).normalized()
    cross=Vector((-n.z,0,n.x))
    center=Vector((x,y,z))
    tint=rng.choice([0x46332b,0x594034,0x635043,0x725748,0x796350,0x48372d])
    previous=None
    for t in (0,.32,.66,.88,1):
        curl=.035*math.sin(angle+t*5.5)*t
        middle=center+Vector((drift*t,-length*t,-.081*t))+n*(.035+.135*t+curl)
        spread=width*(1-.91*t*t)
        row=[s.point(middle+side*cross*spread,tint,WOOL,shade=.83+.30*t+.07*side)
             for side in (-1,1)]
        if previous is not None:
            s.faces.append((previous[0],previous[1],row[1],row[0]))
        previous=row


mammoth()


def title():
    # Raised foundry lettering with a dark return, bevel and broad gilded face.
    font = bpy.data.fonts.load(os.environ.get('DREAM_TITLE_FONT',
        '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'))
    gold=bpy.data.materials.new('Gilded letter faces')
    gold.use_nodes=True
    bsdf=gold.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value=color(0xf1bf66,1.)
    bsdf.inputs['Metallic'].default_value=.72
    bsdf.inputs['Roughness'].default_value=.37
    bsdf.inputs['Emission Color'].default_value=color(0xb76d25,1.)
    bsdf.inputs['Emission Strength'].default_value=.65
    for name,words,width,y in [('TitleSmall','THE MYSTERY OF',5.79,.62),('TitleLarge','CRATER LAKE',9.,-.22)]:
        text=bpy.data.curves.new(name,'FONT')
        text.body=words
        text.font=font
        text.align_x='CENTER'
        text.align_y='CENTER'
        text.space_character=1.03
        text.resolution_u=3
        text.bevel_resolution=0
        text.extrude=.054
        text.bevel_depth=.009
        obj=bpy.data.objects.new(name,text)
        bpy.context.collection.objects.link(obj)
        bpy.context.view_layer.update()
        obj.scale=(width/obj.dimensions.x,)*3
        obj.location=(0,0,y)
        obj.rotation_euler[0]=math.pi/2
        # Typeset for a viewer on the +z side of the finished mesh.
        text.materials.append(gold)


title()

for name in ('Deer','Bear','Fox','Rabbit','Squirrel','Raccoon','Moose','Trout','Salmon'):
    original=bpy.data.objects[name]
    distant=original.copy()
    distant.data=original.data.copy()
    distant.name=f'{name}Far'
    bpy.context.collection.objects.link(distant)
    simplify=distant.modifiers.new('Distant silhouette','DECIMATE')
    simplify.ratio=.27
    simplify.use_collapse_triangulate=True
    with bpy.context.temp_override(object=distant):
        bpy.ops.object.modifier_apply(modifier=simplify.name)

bpy.ops.export_scene.gltf(filepath=str(ART/'parade.glb'), export_format='GLB',
                          export_extras=True, export_materials='EXPORT', export_vertex_color='ACTIVE')

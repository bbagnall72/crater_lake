"""Build the parade meshes with Blender Python. Run from web/: blender-python tools/art/dream.py."""
import math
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


# Half the body length, rib width, pelvis and shoulder depth, and free leg length.
LAND = {
    'Deer':     (.69, .192, .243, .253, .88, 0xaa7651, HOOF),
    'Bear':     (.94, .398, .429, .507, .57, 0x645044, 0x392e29),
    'Fox':      (.51, .148, .170, .185, .407, 0xc46737, 0x382f2b),
    'Rabbit':   (.32, .154, .205, .144, .165, 0x9c7b5e, 0x886d57),
    'Squirrel': (.255,.108, .134, .109, .147, 0x92644c, 0x835a44),
    'Raccoon':  (.43, .181, .226, .206, .253, 0x827b70, 0x44403c),
    'Goat':     (.50, .189, .219, .239, .483, 0xdbd2bd, 0x5c5550),
    'Moose':    (1.0, .308, .340, .428, 1.18, 0x624938, 0x352f2b),
}


def animal(name, proportions):
    length,width,rump,shoulder,leg,tint,feet=proportions
    s=Shape()
    y=leg+rump*.52
    long=name in ('Deer','Moose')
    top=y+{'Deer':.61,'Moose':.57,'Bear':.105,'Fox':.25,'Rabbit':.215,
           'Squirrel':.18,'Raccoon':.14,'Goat':.26}[name]
    z=length*(.94 if long else 1.06)
    # Rump, flank, cage and throat share a single skin.
    trunk=[(0,y+.08*rump,-length,.008,.012),
           (0,y,-length*.89,width*.65,rump*.68),
           (0,y,-length*.64,width*.98,rump),
           (0,y+.035,-length*.27,width*.88,rump*.86),
           (0,y+.01,length*.15,width,shoulder*.92),
           (0,y+shoulder*.13,length*.52,width*.96,shoulder),
           (0,y+(top-y)*.48,length*.70,width*.72,shoulder*.72),
           (0,y+(top-y)*.81,length*.85,width*.49,shoulder*.44),
           (0,top,z,width*.39,shoulder*.32),
           (0,top+.013,z+.11,.009,.011)]
    trunk=list(smooth_rows(trunk,2))
    def coat(j,a):
        underside=math.sin(a)
        flank=tint
        if name in ('Deer','Fox','Rabbit','Squirrel'):
            buff=0xe6d4b8 if name in ('Fox','Deer') else 0xc8ad8e
            flank=mix_color(tint,buff,max(0.,(-underside-.25))**1.5*.93)
        return flank,.99+.056*underside+.028*math.cos(j*.38+a*2)
    s.tube(trunk,16,tint,marks=coat)

    fore,back=length*.45,-length*.64
    pivots=[]
    for along in (fore,back):
        for side in (-1,1):
            hind=along==back
            x=side*width*(.68 if hind else .72)
            y0=leg+(rump if hind else shoulder)*.57
            pivots.extend((x,y0,along))
            part=len(pivots)//3
            r=width*(.72 if hind else .50)
            knee=along+length*(.17 if hind else .052)
            ankle=along-length*(.098 if hind else .055)
            toe=ankle+length*.06
            heel=min(.14,leg*.38)
            if long:
                lower=r*.33
            else:
                lower=r*.56
            if name in ('Rabbit','Squirrel') and hind:
                knee+=length*.15
                toe+=length*.38
            rows=[(x*.71,y0+leg*.12,along,r*.47,r*.64),
                  (x,y0,along,r,r*(1.17 if hind else 1.03)),
                  (x*1.05,leg*.79,knee,r*.61,r*.77),
                  (x*1.07,leg*.50,ankle,r*.45,r*.47),
                  (x*1.07,heel,ankle,lower,lower),
                  (x*1.07,heel*.45,(toe+ankle)*.5,lower*1.12,lower+abs(toe-ankle)*.68),
                  (x*1.07,.018,(toe+ankle)*.5,lower*1.13,lower+abs(toe-ankle)*.68),
                  (x*1.07,.011,(toe+ankle)*.5,.006,.007)]
            s.tube(list(smooth_rows(rows,2)),10,tint,part=part,axis=(0,0,1),
                   marks=lambda j,a:(mix_color(tint,feet,max(0,(j-4)/10)**.84),.99+.065*math.sin(a)))
    z+=.075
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
    elif name == 'Goat':
        start=(0,top+.007,z-.065)
        end=(0,top+.35,z+.275)
        s.tube([(*start,.104,.095),(0,top+.11,z+.065,.074,.067),
                (0,top+.25,z+.196,.048,.044),(*end,.049,.050)],
               12,0x413733,WOOD)
        s.bell((0,top+.26,z+.20),(0,top+.41,z+.35),.082,.044,12,tint=0x9e896a)
        for side in (-1,1):
            for j in range(3):
                s.round((side*.05,top+.13+j*.065,z+.16+j*.051),(.019,.024,.018),
                        0xc4b9a1,HIDE,n=6,rings=3)
    elif name == 'Rabbit':
        s.round((0,top+.025,z+.09),(.132,.128,.155),0x2e2725,WOOD,n=9,rings=6)
        for side in (-1,1):
            a=(side*.06,top+.03,z+.06)
            b=(side*.132,top+.46,z+.155)
            s.bell(a,b,.090,.024,9,tint=0x4b433c)
            for k in range(3):
                s.round((side*(.084+k*.011),top+.135+.066*k,z+.123+k*.013),(.019,.023,.018),0xc4b5a4,BRASS,n=5,rings=2)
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
        sizes={'Deer':(.058,.082,.151),'Moose':(.062,.050,.118),
               'Bear':(.084,.066,.079),'Goat':(.072,.099,.095),'Rabbit':(.068,.079,.073)}
        s.round((0,y+.065,-length*.976),sizes[name],CREAM if name in ('Deer','Rabbit') else tint,n=9,rings=5)
    strides={'Deer':1.08,'Moose':1.29,'Bear':.96,'Fox':.79,'Rabbit':.62,'Squirrel':.53,'Raccoon':.64,'Goat':.81}
    s.build(name,pivots=pivots,stride=strides[name])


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
    rings = 15 if motor else 20
    def hull_tint(j, a):
        if motor:
            return (0xe2c5a2 if j in (0,1,7,8,9) else 0x96522f if j in (2,3) else tint),.94+.06*math.cos(a*4)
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
        shape.box((0,-deep*.33,-length*.48),(beam*1.66,deep*.59,length*.042),0x813f21,WOOD)
        # Foredeck and afterdeck enclose a recessed cockpit.
        for start,end in ((0.,.26),(.64,1.)):
            for plank in range(10):
                for i in range(6):
                    corners=[]
                    tint=0xbb7b47 if plank%2 else 0xa6683e
                    for u,v in ((0,0),(0,1),(1,1),(1,0)):
                        x=((plank+u*.98)/5-1)
                        z=start+(end-start)*(i+v)/6
                        w=math.sin(math.pi*(.31+.69*z))**.69
                        corners.append((x*beam*w,.052+.058*(1-x*x)+.065*(2*z-1)**4,(z-.5)*length))
                    shape.card(corners,tint,WOOD)
    else:
        for z in (-.23,.11):
            shape.box((0,-deep*.39,length*z),(beam*1.73,deep*.13,length*.094),0xa77044,WOOD)



def wing(s, side, span, chord, tint, shade, pelican=False):
    rows = [(0,.14,-.37),(.19,.18,-.58),(.39,.20,-.59),(.57,.13,-.49),
            (.73,-.01,-.43),(.88,-.16,-.43),(1.,-.35,-.35)]
    if not pelican:
        rows=[(0,.0,-.29),(.23,.14,-.40),(.53,.16,-.33),(.77,.075,-.23),(.93,-.025,-.17),(1.,-.09,-.10)]
    part=1 if side<0 else 2
    s.tube([(side*x*span,.05*x*x*span,(front+back)*.5*chord,.052*chord*(1.015-x),
             (front-back)*.5*chord) for x,front,back in rows],10,tint,HIDE,part,axis=(0,0,1),
           marks=lambda j,a:(shade if j>=len(rows)-2 else tint,1.+.07*math.sin(a)))
    if pelican:
        # The layered dark primaries fan and droop beyond the pale coverts.
        for i in range(9):
            t=i/8
            x=(.355+.54*t)*span
            z=(-.29+.17*t-.24*t*t)*chord
            s.tube([(side*(x+span*dx),dy,(z+chord*dz),w*chord,h*chord)
                    for dx,dy,dz,w,h in [(0,.01,0,.042,.014),(.079,.002,-.16,.044,.014),
                    (.132,-.029,-.315,.034,.010),(.15,-.064,-.435,.005,.003)]],
                   4,shade,HIDE,part,axis=(0,1,0),marks=lambda j,a:(shade,.94+.10*math.sin(a)))



def bird(pelican):
    s=Shape()
    if pelican:
        hull(s,2.6,.52,.36,0xb4744d,True)
        s.box((0,-.02,-.12),(.75,.13,.13),0x974b2c,WOOD)
        for side in (-1,1):
            s.card([(0,.10,.38),(side*.36,.10,.31),(side*.31,.247,.155),(0,.294,.215)],0x9db9b6,HIDE)
            s.wire([(0,.294,.215),(side*.31,.247,.155),(side*.36,.10,.31)],.011,0xe1dcd3,7,HIDE)
            s.wire([(side*.43,.015,-1.23),(side*.51,.023,-.61),(side*.46,.033,.13),
                    (side*.33,.045,.70),(side*.008,.071,1.29)],.014,0xe3c29b,7,WOOD)
        s.box((0,.24,-1.26),(.22,.49,.26),0x8a9894,BRASS)
        for side in (-1,1):
            s.box((side*.103,.248,-1.403),(.20,.035,.025),0xb1aba0,BRASS,part=3)
        s.wire([(0,.06,.27),(0,.30,.29),(0,.49,.39),(0,.67,.62),(0,.63,.86)],.135,0xe6d6bb,12,HIDE)
        s.round((0,.646,.819),(.14,.16,.23),0xeadaad,HIDE,n=12,rings=7)
        s.tube([(0,.630,.91,.126,.070),(0,.57,1.16,.137,.115),(0,.565,1.57,.10,.078),
                (0,.593,1.92,.033,.027),(0,.570,1.97,.004,.005)],10,0xc39966,HIDE,
               marks=lambda j,a: (0xe5bd83 if math.sin(a)>0 else 0xc08f60,.97))
        for side in (-1,1):
            s.round((.124*side,.684,.905),(.020,.031,.023),0x37302b,HIDE,n=7,rings=4)
            s.tube([(side*w,y,z,.006,.011) for w,y,z in
                    [(.12,.624,.937),(.124,.620,1.16),(.101,.613,1.46),(.034,.604,1.88),(.005,.587,1.97)]],
                   5,0x735445,HIDE,axis=(0,1,0))
            wing(s,side,2.61,1.45,0xe9dfc7,0x413936,True)
    else:
        s.tube(list(smooth_rows([(0,-.009,-.225,.009,.011),(0,.003,-.166,.037,.026),
                (0,.021,-.094,.067,.055),(0,.036,.021,.079,.074),(0,.064,.115,.059,.063),
                (0,.086,.163,.053,.055),(0,.09,.199,.037,.036),(0,.091,.221,.010,.009)],2)),
               12,0x3d7861,HIDE,marks=lambda j,a:(mix_color(0xd4c4a4,0x316b55,.53+.43*math.sin(a)),1.))
        for side in (-1,1):
            s.round((.048*side,.108,.173),(.010,.014,.014),0x241b1e,HIDE,n=6,rings=3)
            wing(s,side,.224,.23,0x849c84,0x4b564b)
            # Overlapping positions through a single stroke give a visible wing fan.
            for k in range(8):
                a=(k-3.5)*.235
                t=(k-3.5)*.092
                s.card([(side*.018,.018,-.043),
                        (side*.203*math.cos(a),.203*math.sin(a),-.005+t),
                        (side*.233*math.cos(a),.224*math.sin(a),-.067+t),
                        (side*.136*math.cos(a),.123*math.sin(a),-.133+t)],
                       0x9ebfb0,HIDE,4 if side<0 else 5)
        s.tube([(0,.088,.202,.018,.014),(0,.083,.275,.011,.009),(0,.068,.36,.001,.002)],8,0x443831,HIDE)
        for i in range(-2,3):
            s.card([(i*.012,-.006,-.141),(i*.029-.021,-.026,-.313),(i*.032,-.031,-.331),(i*.029+.019,-.025,-.307)],
                   0x354d44,HIDE)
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
    shade=0x604936
    sections=[(0,2.34,-2.16,.025,.052),(0,2.42,-1.98,.54,.62),
              (0,2.47,-1.59,.86,.93),(0,2.53,-.99,1.0,1.11),
              (0,2.62,-.28,1.10,1.36),(0,2.81,.44,1.15,1.49),
              (0,2.80,.99,1.04,1.34),(0,2.68,1.47,.78,1.08),
              (0,2.69,1.88,.52,.76),(0,2.74,2.14,.11,.29)]
    sections=list(smooth_rows(sections,3))
    body.tube(sections,33,shade,marks=lambda j,a:(shade,1.+.095*math.sin(a)),direction=Vector((0,0,1)))
    for side in (-1,1):
        for z in (-1.22,.97):
            x=side*(.60 if z<0 else .70)
            body.tube(list(smooth_rows([(x,2.68,z,.29,.34),(x,2.15,z,.47,.55),(x+side*.038,1.57,z+.07,.39,.44),
                       (x+side*.052,1.09,z-.06,.305,.34),(x+side*.058,.49,z-.10,.27,.27),
                       (x+side*.06,.16,z,.34,.36),(x+side*.06,.039,z+.02,.327,.344),
                       (x+side*.06,.034,z+.02,.027,.026)],2)),
                      16,shade,axis=(0,0,1),marks=lambda j,a:(0x5c493e if j>10 else shade,1.+.055*math.cos(a)))
            for i in range(3):
                body.round((x+side*.06+(i-1)*.142,.108,z+.30),(.080,.076,.068),0x97846d,HIDE,n=7,rings=4)
            for i in range(147):
                a=rng.random()*math.tau
                y=.42+1.74*rng.random()
                w=.23+.098*y
                normal=Vector((math.cos(a),0,math.sin(a)))
                strand(body,x+math.cos(a)*w+side*.04,y,z+math.sin(a)*w,.24+rng.random()*.54,normal)
    for i in range(1430):
        ring=rng.randrange(2,len(sections)-2)
        u=rng.random()
        _,y,z,w,h=(a*(1-u)+b*u for a,b in zip(sections[ring],sections[ring+1]))
        a=rng.random()*math.tau
        normal=Vector((math.cos(a)/w,math.sin(a)/h,0)).normalized()
        strand(body,w*math.cos(a),y+h*math.sin(a),z,.33+rng.random()*.94,normal)
    body.wire([(0,2.4,-1.94),(0,2.02,-2.08),(.06,1.75,-2.19),(.159,1.45,-2.24)],.069,0x4a392e,9,FUR)
    body.build('MammothBody')

    # This local origin is the shoulder hinge. Ivory and the instrument lower together.
    head=Shape()
    for side in (-1,1):
        head.round((side*.63,-.18,.18),(.18,.38,.33),0x5a493d,n=11,rings=7)
        ps=[(side*.49,-.38,.39),(side*.64,-.73,.57),(side*.76,-1.03,.79),(side*.91,-1.27,1.06),
            (side*1.02,-1.32,1.37),(side*1.10,-1.22,1.67),(side*1.14,-1.03,1.90),
            (side*1.15,-.77,2.04),(side*1.13,-.51,2.09),(side*1.06,-.31,2.06)]
        head.tube([(*p,(.193*(1-i/9)**.74+.003),(.207*(1-i/9)**.70+.003)) for i,p in enumerate(ps)],15,
                  0xc6ab81,HIDE,axis=(1,0,0),marks=lambda j,a:(0xb29b78 if j<4 else 0xcbb895,.85+.16*math.sin(a)+.06*math.sin(j*2+a*3)))
    head.round((0,-.27,.19),(.64,.73,.71),shade,n=15,rings=9)
    for i in range(247):
        a=rng.random()*math.tau
        v=rng.uniform(-1,.48)
        r=math.sqrt(1-v*v)
        normal=Vector((r*math.cos(a)/.64,r*math.sin(a)/.73,v/.71)).normalized()
        strand(head,.64*r*math.cos(a),-.27+.73*r*math.sin(a),.19+.71*v,rng.uniform(.24,.75),normal)
    tuba_bell(head)
    u=[(0,.44,.61),(-.33,.25,.74),(-.60,.06,.79),(-.67,-.26,.84),(-.63,-.61,.92),
       (-.43,-.88,.99),(-.17,-.93,1.04),(.21,-.91,1.09),(.50,-.74,1.08),(.58,-.40,1.03),(.45,-.09,1.01),(.19,.02,.99)]
    head.wire(list(smooth_rows([(x,y,z+.27*min(1,i/3)) for i,(x,y,z) in enumerate(u)],3)),.111,0xb69c70,14)
    for i in range(3):
        x=.30-i*.18
        valve=[(x,.10,1.37),(x,-.12,1.43),(x,-.56,1.44),(x-.049,-.68,1.48),(x-.148,-.64,1.47),
               (x-.179,-.45,1.51),(x-.185,-.17,1.49),(x-.146,-.10,1.48),(x-.055,-.072,1.44)]
        head.wire(list(smooth_rows(valve,2)),.041,0xb89b69,9)
        head.wire([(x,.044,1.372),(x,.205,1.377)],.054,0xa0875c,11,axis=(0,0,1))
        head.wire([(x,.205,1.377),(x,.225,1.377)],.072,0xc6ac75,11,axis=(0,0,1))
    for x in (-.07,.32):
        head.wire(list(smooth_rows([(x,.38,.72),(x+.19,.25,.82),(x+.21,.06,.94),
                                   (x+.12,-.11,.98),(x,-.14,.99)],3)),.049,0xb7955d,10)
    head.wire([(-.53,-.11,.88),(.49,-.11,1.00)],.025,0xccab73,9,axis=(0,0,1))
    head.build('MammothHead')


def tuba_bell(s):
    base,tip=Vector((0,.42,.49)),Vector((0,.74,1.86))
    outside=[(0,.146),(.16,.174),(.33,.212),(.49,.273),(.64,.35),(.77,.45),(.88,.58),(.965,.686),(1.,.729)]
    outside=list(smooth_rows(outside,2))
    rim=[(1.012,.738),(1.026,.729),(1.027,.710)]
    inside=[(z,r-.039) for z,r in reversed(outside) if z>=.33]
    profile=outside+rim+inside+[(.318,.078),(.318,.001)]
    lip=len(outside)
    def marks(j,a):
        z,_=profile[j]
        if j<lip:
            age=.23+.17*math.sin(a*7+z*8)*math.cos(a*3-z*4)
            return mix_color(0xc09e64,0x786344,age),.94+.12*math.cos(a*3+z)
        if j<lip+len(rim):
            return 0xd2ad70,.91+.09*math.sin(a*3.)
        return mix_color(0x242019,0xb29b77,z**2.5),.88+.105*math.sin(a*3+z)
    def dent(j,a):
        z,_=profile[j]
        return z*(.016*math.sin(a*5+z) - .09*max(0.,math.cos(a+.93))**34 - .055*max(0.,math.cos(a-2.0))**26)
    marks.dent=dent
    s.tube([(*(base+(tip-base)*z),r,r) for z,r in profile],42,0xc09e64,BRASS,marks=marks,direction=(tip-base).normalized())


def strand(s, x, y, z, length, normal):
    width=rng.uniform(.006,.017)
    angle=rng.uniform(0,math.tau)
    down=Vector((0,-1,-.07))
    fall=down-normal*min(0,down.dot(normal))
    if fall.length<.28:
        fall=Vector((math.copysign(.70,x),-.12,-.22))
    fall.normalize()
    cross=normal.cross(fall).normalized()
    drift=rng.uniform(-.15,.16)
    center=Vector((x,y,z))
    tint=rng.choice([0x4e3b31,0x584135,0x624b3c,0x6c5445,0x715a49,0x564236])
    previous=None
    for t in (0,.54,1):
        curl=math.sin(angle+t*5.5)*t
        middle=center+fall*(length*t)+cross*(drift*t+.063*curl)+normal*(.018+.093*t+.040*curl)
        middle.y-=.24*length*t*t
        spread=width*(1-.91*t*t)
        row=[s.point(middle+side*cross*spread,tint,WOOL,shade=.80+.33*t+.08*side)
             for side in (-1,1)]
        if previous is not None:
            s.faces.append((previous[0],previous[1],row[1],row[0]))
        previous=row


mammoth()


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

for name in ('Deer','Bear','Fox','Rabbit','Squirrel','Raccoon','Moose','Goat','Trout','Salmon'):
    lower_detail(name,'Mid',.24)
    lower_detail(name,'Far',.062)
lower_detail('Pelican','Far',.38)

bpy.ops.export_scene.gltf(filepath=str(ART/'parade.glb'), export_format='GLB',
                          export_extras=True, export_materials='EXPORT', export_vertex_color='ACTIVE')

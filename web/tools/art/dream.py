"""Build the parade meshes with Blender Python. Run from web/: blender-python tools/art/dream.py."""
import math
import random
from pathlib import Path

import bpy
from mathutils import Vector

import dream_instruments as instruments
from dream_instruments import BRASS, WOOD, HIDE, GOLD, LIP, DARK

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


# Half the body length, rib width, pelvis and shoulder depth, and free leg length.
LAND = {
    'Deer':     (.66, .177, .219, .241, .87, 0xa97951, HOOF),
    'Bear':     (.93, .410, .399, .562, .73, 0x664b36, 0x34281f),
    'Fox':      (.49, .151, .157, .176, .39, 0xb86732, 0x382f2b),
    'Rabbit':   (.32, .154, .205, .144, .165, 0x9c7b5e, 0x886d57),
    'Squirrel': (.255,.108, .134, .109, .147, 0x92644c, 0x835a44),
    'Raccoon':  (.42, .180, .205, .201, .26, 0x867662, 0x44403c),
    'Goat':     (.50, .189, .219, .239, .483, 0xdbd2bd, 0x5c5550),
    'Moose':    (1.02, .328, .346, .489, 1.23, 0x775637, 0x352f2b),
}


REFERENCE_ANIMALS = ('Deer', 'Bear', 'Fox', 'Raccoon', 'Moose')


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


LAND_HEADS = {
    'Deer': instruments.french_horn,
    'Bear': instruments.bass_drum,
    'Fox': instruments.trumpet,
    'Rabbit': instruments.clarinet,
    'Squirrel': instruments.violin,
    'Raccoon': instruments.banjo,
    'Goat': instruments.oboe,
    'Moose': instruments.harp,
}


def animal(name, proportions):
    length,width,rump,shoulder,leg,tint,feet=proportions
    s=Shape()
    y=leg+rump*.52
    long=name in ('Deer','Moose')
    top=y+{'Deer':.61,'Moose':.58,'Bear':.24,'Fox':.22,'Rabbit':.215,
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
    if name == 'Bear':
        trunk[5]=(0,y+.17,length*.47,width*1.13,shoulder)
        trunk[6]=(0,y+.17,length*.70,width*.95,shoulder*.78)
        trunk[7]=(0,top,length*.85,width*.69,shoulder*.56)
    elif name == 'Moose':
        trunk[5]=(0,y+.16,length*.47,width,shoulder)
        trunk[6]=(0,y+.30,length*.69,width*.84,shoulder*.83)
    trunk=list(smooth_rows(trunk,2))
    def coat(j,a):
        up=math.sin(a)
        if name in REFERENCE_ANIMALS:
            belly={'Deer':0xe2caa6,'Fox':0xe8d1af,'Bear':0x8e7051,'Raccoon':0xbdab8e,'Moose':0xa7845b}[name]
            flank=mix_color(tint,belly,min(1.,max(0.,(.02-up)*1.11)**1.2))
            mane=.23 if name in ('Bear','Moose') else .13
            flank=mix_color(flank,0x432d22,mane*max(0.,up)*min(1.,j/7+.28))
        elif name in ('Rabbit','Squirrel'):
            flank=mix_color(tint,0xc8ad8e,max(0.,(-up-.25))**1.5*.93)
        else:
            flank=tint
        return flank,.99+.056*up+.028*math.cos(j*.38+a*2)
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
            if name == 'Bear':
                r=width*(.75 if hind else .81)
                if not hind:
                    y0+=.12
                    pivots[-2]=y0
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
            if name == 'Bear':
                lower=r*.55
                toe+=.10
            elif name in ('Fox','Raccoon'):
                lower=r*.47
            upper=[(x*.71,y0+leg*.12,along,r*.47,r*.64),
                   (x,y0,along,r,r*(1.17 if hind else 1.03)),
                   (x*1.05,leg*.79,knee,r*.61,r*.77)]
            if name in REFERENCE_ANIMALS:
                upper=[(x*.58,y0+leg*.24,along,r*.51,r*.67),
                       (x*.95,y0,along,r*.87,r*(1.08 if hind else .96)),
                       (x*1.02,leg*.79,knee,r*.61,r*.73)]
            rows=upper+[
                  (x*1.07,leg*.50,ankle,r*.45,r*.47),
                  (x*1.07,heel,ankle,lower,lower),
                  (x*1.07,heel*.45,(toe+ankle)*.5,lower*1.12,lower+abs(toe-ankle)*.68),
                  (x*1.07,.018,(toe+ankle)*.5,lower*1.13,lower+abs(toe-ankle)*.68),
                  (x*1.07,.011,(toe+ankle)*.5,.006,.007)]
            s.tube(list(smooth_rows(rows,2)),10,tint,part=part,axis=(0,0,1),
                   marks=lambda j,a:(mix_color(tint,feet,max(0,(j-4)/10)**.84),.99+.065*math.sin(a)))
    head = attach_head(s, LAND_HEADS[name], (0,top,z+.065))
    if name in ('Fox','Squirrel','Raccoon'):
        if name == 'Squirrel':
            tail = [(0,y,-length,.062,.062),(0,y+.07,-length-.14,.09,.085),(0,y+.21,-length-.25,.13,.15),
                    (0,y+.39,-length-.27,.14,.15),(0,y+.55,-length-.20,.115,.13),(0,y+.64,-length-.12,.006,.009)]
        elif name == 'Raccoon':
            tail=[(0,y,-length,.070,.076),(0,y-.044,-length-.09,.074,.077),
                  (.014,y-.085,-length-.17,.089,.082),(.035,y-.136,-length-.24,.092,.083),
                  (.068,y-.176,-length-.31,.088,.077),(.099,y-.203,-length-.38,.071,.064),
                  (.125,y-.224,-length-.45,.061,.055),(.151,y-.228,-length-.51,.044,.046),
                  (.160,y-.222,-length-.55,.009,.010)]
        else:
            tail = [(0,y,-length,.064,.066),(0,y+.025,-length-.13,.10,.10),(0,y+.006,-length-.29,.114,.095),
                    (.035,y-.018,-length-.44,.086,.075),(.060,y-.062,-length-.58,.050,.047),(.069,y-.073,-length-.64,.007,.005)]
        def tail_coat(j,a):
            if name == 'Raccoon':
                return ([0x716250,0x564939,0x342d26,0xa59a83,0x43372b,0x9c8c75,0x3b3129,0x9b8d74,0x332921][j],.96)
            return (0xe4cba8 if name == 'Fox' and j>3 else tint),.94+.06*math.sin(a*7+j)
        s.tube(tail, 10, tint, part=5, axis=(1,0,0), marks=tail_coat)
    else:
        sizes={'Deer':(.058,.082,.151),'Moose':(.062,.050,.118),
               'Bear':(.084,.066,.079),'Goat':(.072,.099,.095),'Rabbit':(.068,.079,.073)}
        s.round((0,y+.065,-length*.976),sizes[name],CREAM if name in ('Deer','Rabbit') else tint,n=9,rings=5)
    strides={'Deer':1.08,'Moose':1.29,'Bear':.96,'Fox':.79,'Rabbit':.62,'Squirrel':.53,'Raccoon':.64,'Goat':.81}
    s.build(name,pivots=pivots,stride=strides[name],**head)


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
    instrument = instruments.saxophone if salmon else instruments.trombone
    head = attach_head(s, instrument, (0,0,size*.57), 1.16 if salmon else .94)
    s.build(name,**head)


fish('Trout', False)
fish('Salmon', True)


def hull(shape, length, beam, deep, tint, motor=False, bird=False):
    # Outer planks, rolled gunwale and an open interior on a flared sheer line.
    rings = 15 if motor else 12 if bird else 20
    def hull_tint(j, a):
        if motor:
            return (0xe2c5a2 if j in (0,1,7,8,9) else 0x96522f if j in (2,3) else tint),.94+.06*math.cos(a*4)
        if bird:
            return ([0xb77d46,0x704528,0xa66a34,0x905227,0x75411f,0x905227,0xa66a34,0x704528,
                     0xd1975b,0xd39854,0x976338,0x774a27,0x976338,0xd39854,0xb77d46][j],
                     .93+.055*math.cos(a*5+j))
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
            y=deep*(rise+(.56 if bird else .17)*(2*v-1)**4)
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
    elif not bird:
        for z in (-.23,.11):
            shape.box((0,-deep*.39,length*z),(beam*1.73,deep*.13,length*.094),0xa77044,WOOD)



def pelican_wing(s, side, span, chord, tint, shade):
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


def wing_blur(s, side):
    part=4 if side<0 else 5
    # The surface follows the arc of a wingtip over an exposure. Taper opacity
    # in both directions so the ends of the stroke dissolve into the air.
    outline=[(.029,-.025,0),(.158,-.065,.28),(.280,-.092,.35),
             (.342,-.045,0),(.248,.058,0),(.157,.055,.29)]
    for j in range(11):
        phase=j/10
        a=(phase-.5)*1.78
        strength=math.sin(math.pi*phase)**.78
        start=len(s.points)
        for r,z,opacity in outline:
            s.point((side*r*math.cos(a),.035+r*math.sin(a),z-.052*math.sin(a)),
                    0xa4bdad,.64+.24*opacity*strength,part)
        if j:
            for k in range(len(outline)-1):
                i=start+k
                s.faces.append((i-len(outline),i+1-len(outline),i+1,i))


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
            pelican_wing(s,side,2.61,1.45,0xe9dfc7,0x413936)
    else:
        hull(s,.57,.086,.105,0x9b602c,bird=True)
        for side in (-1,1):
            points=[(side*math.sin(math.pi*j/12)**.72*.084,.008+.059*(j/6-1)**4,(j/12-.5)*.57)
                    for j in range(13)]
            s.wire(points,.005,0xd8ac6d,5,WOOD)
        s.tube(list(smooth_rows([(0,.014,.088,.026,.026),(0,.055,.13,.053,.045),
                    (0,.096,.167,.054,.050),(0,.103,.205,.050,.049),(0,.096,.235,.031,.029),
                    (0,.091,.250,.013,.010)],2)),12,0x36785c,HIDE,part=7,
               marks=lambda j,a:(mix_color(0x832c49,0x347459,.52+.43*math.sin(a)),1.))
        for side in (-1,1):
            s.round((.043*side,.113,.211),(.012,.014,.015),0x221b1e,HIDE,n=7,rings=4)
            s.round((.052*side,.118,.215),(.003,.004,.005),0xbdb3aa,HIDE,n=5,rings=2)
            wing_blur(s,side)
        s.tube([(0,.091,.241,.014,.012),(0,.086,.315,.010,.007),(0,.080,.397,.001,.002)],8,0x43342c,HIDE,part=6)
        for i in range(-2,3):
            left=(i*.019-.018,.060+abs(i)*.013,-.372+abs(i)*.023)
            tip=(i*.023,.079+abs(i)*.017,-.403+abs(i)*.024)
            right=(i*.019+.016,.057+abs(i)*.013,-.366+abs(i)*.024)
            s.card([(i*.010,.043,-.212),left,tip,right],0x365a61,HIDE,7)
    s.build('Pelican' if pelican else 'CanoeBird')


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
    shade=0x594438
    sections=[(0,2.34,-2.16,.025,.052),(0,2.35,-1.98,.54,.64),
              (0,2.42,-1.59,.86,.96),(0,2.53,-.99,1.0,1.11),
              (0,2.62,-.28,1.10,1.36),(0,2.85,.44,1.15,1.46),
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
            for i in range(101):
                a=rng.random()*math.tau
                y=.42+1.74*rng.random()
                w=.23+.098*y
                normal=Vector((math.cos(a),0,math.sin(a)))
                strand(body,x+math.cos(a)*w+side*.04,y,z+math.sin(a)*w,.16+rng.random()*.45,normal)
    for i in range(1310):
        ring=rng.randrange(2,len(sections)-2)
        u=rng.random()
        _,y,z,w,h=(a*(1-u)+b*u for a,b in zip(sections[ring],sections[ring+1]))
        a=rng.random()*math.tau
        normal=Vector((math.cos(a)/w,math.sin(a)/h,0)).normalized()
        fringe=max(0.,-.8*math.sin(a)+.25)+.30*(z>1.)
        strand(body,w*math.cos(a),y+h*math.sin(a),z,.16+rng.random()*(.36+.69*fringe),normal)
    body.tube(list(smooth_rows([(0,2.56,-1.98,.095,.091),(.01,2.12,-2.08,.092,.078),
         (.035,1.65,-2.17,.069,.065),(.094,1.23,-2.25,.078,.071),(.137,1.01,-2.29,.035,.038),
         (.145,.93,-2.31,.007,.007)],2)),9,shade,axis=(1,0,0))
    for i in range(24):
        a=rng.random()*math.tau
        strand(body,.105+.074*math.cos(a),1.23+rng.random()*.20,-2.24+.068*math.sin(a),
               .16+rng.random()*.26,Vector((math.cos(a),0,math.sin(a))))
    body.build('MammothBody')

    # This local origin is the shoulder hinge. Ivory and the instrument lower together.
    head=Shape()
    for side in (-1,1):
        head.round((side*.63,-.18,.18),(.18,.38,.33),0x5a493d,n=11,rings=7)
        ps=[(side*.43,-.36,.43),(side*.55,-.66,.64),(side*.74,-1.00,.92),(side*.97,-1.25,1.23),
            (side*1.13,-1.31,1.58),(side*1.27,-1.18,1.94),(side*1.31,-.94,2.20),
            (side*1.29,-.64,2.39),(side*1.22,-.33,2.48),(side*1.10,-.13,2.47)]
        sections=[(*p,.204*(1-i/9)**.77+.004,.231*(1-i/9)**.73+.004) for i,p in enumerate(ps)]
        head.tube(list(smooth_rows(sections,2)),16,0xb59d78,HIDE,axis=(1,0,0),
                  marks=lambda j,a:(0xad946e if j<5 else 0xc4ae8b,.91+.086*math.sin(a)+.04*math.sin(j*.8+a*3)))
    head.round((0,-.27,.19),(.64,.73,.71),shade,n=15,rings=9)
    for i in range(247):
        a=rng.random()*math.tau
        v=rng.uniform(-1,.48)
        r=math.sqrt(1-v*v)
        normal=Vector((r*math.cos(a)/.64,r*math.sin(a)/.73,v/.71)).normalized()
        strand(head,.64*r*math.cos(a),-.27+.73*r*math.sin(a),.19+.71*v,rng.uniform(.24,.75),normal)
    tuba_bell(head)
    # The large leadpipe curls down along one side of the face before coming back up.
    lead=[(0,.42,.55),(-.29,.37,.63),(-.47,.24,.73),(-.55,.025,.84),(-.56,-.32,1.04),
          (-.51,-.70,1.20),(-.38,-.99,1.30),(-.12,-1.10,1.34),(.13,-1.03,1.27),
          (.35,-.86,1.06),(.43,-.61,.91),(.47,-.26,.86),(.43,.03,.86),(.28,.16,.78)]
    head.wire(list(smooth_rows(lead,3)),.117,0x9b875b,13)
    for i in range(3):
        y=-.02-i*.22
        z=1.33+i*.043
        loop=[(-.36,y,z),(-.20,y+.07,z+.023),(.28,y+.047,z+.013),(.41,y+.021,z-.006),
              (.44,y-.060,z-.017),(.36,y-.103,z+.008),(.11,y-.108,z+.052),(.01,y-.141,z+.064),
              (-.005,y-.27,z+.062),(.021,y-.41,z+.040),(.115,y-.45,z+.027),
              (.19,y-.39,z+.003),(.196,y-.24,z-.012)]
        head.wire(list(smooth_rows(loop,2)),.031,0xb9a374,8)
        head.wire([(i*.12-.10,y-.18,z+.049),(i*.12-.10,y+.02,z+.090)],.045,0x89764e,10,axis=(0,0,1))
        head.wire([(i*.12-.10,y+.02,z+.090),(i*.12-.10,y+.047,z+.097)],.056,0xb7a483,10,axis=(0,0,1))
    for x in (-.30,-.15,.00):
        head.wire(list(smooth_rows([(x,.31,.74),(x+.07,.22,.93),(x+.08,.11,1.13),
                                   (x+.025,-.11,1.25),(x-.01,-.43,1.29)],2)),.037,0x92845e,8)
    for x,y,z in [(-.55,-.31,1.04),(-.51,-.70,1.20),(.43,-.61,.91)]:
        head.wire([(x,y-.034,z-.016),(x,y+.034,z+.016)],.123,0xa89466,12)
    head.wire([(-.49,-.43,1.00),(.43,-.43,1.04)],.021,0xae9c72,8,axis=(0,0,1))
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
    start=len(s.uv)
    s.tube([(*(base+(tip-base)*z),r,r) for z,r in profile],42,0xc09e64,BRASS,marks=marks,direction=(tip-base).normalized())
    for i in range(start+lip*42,len(s.uv)):
        s.uv[i]=(0,BELL)


def strand(s, x, y, z, length, normal):
    width=rng.uniform(.004,.013)
    angle=rng.uniform(0,math.tau)
    down=Vector((0,-1,-.07))
    fall=down-normal*min(0,down.dot(normal))
    if fall.length<.28:
        fall=Vector((math.copysign(.70,x),-.12,-.22))
    fall.normalize()
    cross=normal.cross(fall).normalized()
    drift=rng.uniform(-.15,.16)
    center=Vector((x,y,z))
    tint=rng.choice([0x4e3b31,0x584135,0x5d493d,0x675142,0x655044,0x564236])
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
    lower_detail(name,'Mid',.225 if name in REFERENCE_ANIMALS else .24)
    lower_detail(name,'Far',.062)
lower_detail('Pelican','Far',.38)

bpy.ops.export_scene.gltf(filepath=str(ART/'parade.glb'), export_format='GLB',
                          export_extras=True, export_materials='EXPORT', export_vertex_color='ACTIVE')

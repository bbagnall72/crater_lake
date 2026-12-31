"""Build the reptiles, dinosaurs and birds between the parade's fish and mammals.

Run from web/: blender-python tools/art/dream_ages.py. Bodies face +z, in metres.
"""
import math
import random
from pathlib import Path

import bpy

import dream_instruments as instruments
from dream_instruments import HIDE
from dream_shape import FUR, Shape, attach_head, feathered_wing, lower_detail, mix_color, smooth_rows

ART = Path('src/areas/dream/art')
rng = random.Random(66)
CLAW = 0x2b231d


def mottled(back, belly, spot, bands=0.):
    """A pale belly, a darker spine and irregular saddles across the back."""
    phase = rng.uniform(0, 9)
    def skin(j, a):
        up = math.sin(a)
        tint = mix_color(back, belly, min(1., max(0., .25-up)*1.05))
        saddle = max(0., math.sin(j*1.15+phase+math.cos(a*2)*.6))**2*max(0., up+.25)
        fleck = max(0., math.sin(a*5+j*2.1+phase)*math.sin(a*3-j*1.3))
        tint = mix_color(tint, spot, min(.85, saddle*(.45+bands)+fleck*.30))
        return tint, .95+.09*up
    return skin


def spikes(s, places, height, wide, tint):
    """Flat keeled plates standing along the back."""
    for x, y, z, lean in places:
        for turn in (-1, 1):
            s.card([(x-wide*.3*turn, y-.02, z-wide), (x+wide*.3*turn, y-.02, z+wide), (x+lean, y+height, z-wide*.7)], tint, HIDE)


def column_leg(s, part, x, y, z, high, r, skin, bend, toes=3):
    """A pillar leg with a bent knee, flat sole and broad nails."""
    rows = [(x*.55, y+high*.20, z, r*.75, r*1.1), (x*.92, y, z, r*1.12, r*1.42), (x*1.02, high*.62, z+bend, r*.86, r*1.02),
            (x*1.05, high*.36, z+bend*.2, r*.62, r*.66), (x*1.05, high*.13, z-bend*.15, r*.64, r*.68),
            (x*1.06, .05, z+r*.10, r*.80, r*.88), (x*1.06, .012, z+r*.10, r*.80, r*.88), (x*1.06, .008, z+r*.10, .01, .01)]
    s.tube(list(smooth_rows(rows, 2)), 12, 0, HIDE, part, (0, 0, 1), skin)
    for i in range(toes):
        a = (i-(toes-1)/2)*.62
        s.round((x*1.06+math.sin(a)*r*.80, r*.17, z+r*.12+math.cos(a)*r*.86), (r*.20, r*.19, r*.20), 0xc9b48d, HIDE, part, 7, 4)
    return x*.92, y, z


def crouched_leg(s, part, x, y, z, out, r, skin, toe):
    """A reptile's leg: sideways from the body, then down to a clawed foot."""
    side = math.copysign(1, x)
    s.tube(list(smooth_rows([(x*.6, y, z, r, r*1.1), (x+side*out*.45, y*1.02, z, r*.92, r*1.05), (x+side*out*.88, y*.80, z, r*.72, r*.8),
                             (x+side*out, y*.42, z+toe*.10, r*.55, r*.6), (x+side*out*1.04, .035, z+toe*.32, r*.75, r*.95),
                             (x+side*out*1.04, .012, z+toe*.32, .01, .01)], 2)), 9, 0, HIDE, part, (0, 0, 1), skin)
    for i in range(4):
        a = side*.25+(i-1.5)*.42
        at = [(x+side*out*1.04+math.sin(a)*toe*t, h, z+toe*.32+math.cos(a)*toe*t) for t, h in ((.12, .035), (.62, .030), (1., .010))]
        s.tube([(*p, w, w*.8) for p, w in zip(at, (r*.30, r*.22, r*.05))], 5, 0, HIDE, part,
               marks=lambda j, a: (CLAW if j == 2 else 0x6d6a4c, 1.))
    return x, y, z


def turtle():
    s = Shape()
    skin = mottled(0x6b7448, 0xbfae76, 0x39452c)
    def shell(j, a):
        # Scutes: a dark seam, then paler growth rings toward the middle of each plate.
        u, v = j/13*5, a/math.tau*10
        edge = min(abs(u-round(u)), abs(v-round(v)))*2
        tint = 0x2a2119 if edge < .22 else mix_color(0x5b3f22, 0xc8963f, min(1., edge*1.25))
        return tint, 1.02+.12*math.sin(a)
    rows = [(0, .37-.02*math.cos(t), -.60*math.cos(t), max(.001, .50*abs(math.sin(t))**.72), max(.001, .385*abs(math.sin(t))**.70))
            for t in (j*math.pi/13 for j in range(14))]
    s.tube(rows, 30, 0, HIDE, marks=shell)
    s.tube([(0, .275, z, w, .075) for z, w in ((-.62, .02), (-.55, .33), (-.30, .52), (.05, .55), (.36, .47), (.57, .29), (.65, .02))],
           22, 0, HIDE, marks=lambda j, a: (0xb98f4c if int(a*22/math.tau)%2 else 0x57401f, .95+.1*math.sin(a)))
    s.tube([(0, .20, z, w, .085) for z, w in ((-.52, .02), (-.40, .30), (.35, .33), (.52, .02))], 14, 0xc7ab6b, HIDE)
    s.tube(list(smooth_rows([(0, .27, .38, .15, .13), (0, .30, .56, .115, .11), (0, .38, .70, .085, .085), (0, .43, .80, .078, .078),
                             (0, .44, .84, .01, .01)], 2)), 11, 0, HIDE, marks=skin)
    s.tube([(0, .25, -.55, .06, .05), (0, .19, -.72, .035, .03), (0, .13, -.84, .004, .004)], 7, 0, HIDE, marks=skin)
    pivots = []
    for z in (.36, -.36):
        for side in (-1, 1):
            pivots += crouched_leg(s, len(pivots)//3+1, side*.36, .24, z, .22, .105, skin, .17)
    head = attach_head(s, instruments.concertina, (0, .44, .86), 1.18)
    s.build('Turtle', pivots=pivots, stride=.42, **head)


def crocodile():
    s = Shape()
    skin = mottled(0x4c5733, 0xc3b684, 0x222a1b, .25)
    spine = list(smooth_rows([(0, .13, -2.55, .008, .012), (0, .17, -2.15, .040, .085), (0, .23, -1.60, .090, .145), (0, .31, -1.05, .175, .190),
                              (0, .36, -.55, .290, .215), (0, .37, .05, .365, .235), (0, .38, .60, .310, .220), (0, .41, 1.00, .215, .185),
                              (0, .43, 1.28, .185, .160), (0, .43, 1.36, .010, .010)], 3))
    s.tube(spine, 18, 0, HIDE, marks=skin)
    for x, y, z, w, h in spine[3:-4]:
        for side in (-1, 1) if z > -1.3 else (0,):
            spikes(s, [(side*w*.36, y+h*.94, z, 0)], .055 if z > -1.3 else .10, .060, 0x3b4429)
            if z > -.7:
                spikes(s, [(side*w*.72, y+h*.70, z+.05, side*.03)], .040, .045, 0x465033)
    pivots = []
    for z, r in ((.62, .10), (-.62, .125)):
        for side in (-1, 1):
            pivots += crouched_leg(s, len(pivots)//3+1, side*.27, .33, z, .30, r, skin, .24)
    head = attach_head(s, instruments.accordion, (0, .43, 1.30), 1.)
    s.build('Crocodile', pivots=pivots, stride=.95, tail=[.35, 2.6], **head)


def snake(name='Snake', rings=46, sides=12):
    """It bends along its whole length, so the distant forms keep even rings."""
    s = Shape()
    def skin(j, a):
        # Diamonds down the spine, with cream edges.
        up = math.sin(a)
        diamond = abs(((j*57/(rings-1)*.19) % 1)-.5)*2 + abs(math.cos(a))*.95
        if up < -.35:
            return 0xdcc791, .95
        if up > 0 and diamond < .78:
            return 0x6b2418, 1.
        if up > -.1 and diamond < 1.02:
            return 0xf0d38c, 1.
        return 0xa8652c, .97+.08*up
    rows = []
    for i in range(rings):
        t = i/(rings-1)
        z = -3.0+3.75*t
        r = .135*min(1., (t*3.2+.03))**.7*(1.-.42*max(0., (t-.80)/.20)**1.5)
        lift = max(0., (z-.15)/.60)
        rows.append((0, r+.60*lift**2*(1.6-.6*lift), z+.02*lift, r, r))
    s.tube(rows, sides, 0, HIDE, marks=skin)
    x, y, z = rows[-1][:3]
    s.round((0, y+.012, z+.02), (.090, .080, .120), 0xa8652c, HIDE, n=12, rings=6)
    head = attach_head(s, lambda shape: instruments.flute(shape, name == 'Snake'), (0, y+.02, z+.12), 1.15)
    head['instrument'] = 'flute'
    s.build(name, stride=1.55, **head)


def horned():
    s = Shape()
    skin = mottled(0x7d6a47, 0xc6ab7c, 0x4a3524, .15)
    trunk = [(0, 1.05, -5.35, .010, .014), (0, 1.35, -4.55, .15, .17), (0, 1.80, -3.60, .36, .42), (0, 2.25, -2.75, .74, .84),
             (0, 2.50, -1.85, 1.10, 1.18), (0, 2.45, -.70, 1.36, 1.36), (0, 2.30, .45, 1.27, 1.27), (0, 2.22, 1.35, .98, 1.02),
             (0, 2.30, 2.05, .70, .74), (0, 2.38, 2.55, .56, .58), (0, 2.40, 2.68, .01, .01)]
    s.tube(list(smooth_rows(trunk, 3)), 24, 0, HIDE, marks=skin)
    for i in range(20):
        z = -4.3+i*.30
        near = min(range(len(trunk)), key=lambda k: abs(trunk[k][2]-z))
        a, b = (trunk[near], trunk[min(near+1, len(trunk)-1)])
        t = min(1., max(0., (z-a[2])/max(.01, b[2]-a[2])))
        y = a[1]+a[4]+(b[1]+b[4]-a[1]-a[4])*t
        spikes(s, [(0, y-.05, z, 0)], .20, .075, 0x5a4329)
    pivots = []
    for z, y, r, bend in ((1.05, 1.75, .33, -.10), (-1.65, 2.05, .42, .20)):
        for side in (-1, 1):
            pivots += column_leg(s, len(pivots)//3+1, side*.82, y, z, y, r, skin, bend)
    head = attach_head(s, instruments.french_horns, (0, 2.46, 2.70), 1.12)
    s.build('Triceratops', pivots=pivots, stride=2.6, tail=[1.8, 5.4], **head)


def longneck():
    s = Shape()
    skin = mottled(0x66705c, 0xc3b490, 0x3d4538)
    trunk = [(0, 1.35, -8.10, .010, .012), (0, 1.42, -7.10, .065, .070), (0, 1.75, -5.80, .16, .18), (0, 2.25, -4.50, .34, .38),
             (0, 2.80, -3.30, .68, .78), (0, 3.10, -2.10, 1.12, 1.25), (0, 3.05, -.70, 1.42, 1.50), (0, 3.15, .65, 1.26, 1.36),
             (0, 3.55, 1.70, .84, .98), (0, 4.25, 2.50, .52, .62), (0, 5.10, 3.10, .38, .44), (0, 5.95, 3.62, .30, .34),
             (0, 6.62, 4.18, .245, .27), (0, 6.92, 4.72, .205, .21), (0, 6.95, 4.98, .19, .19), (0, 6.95, 5.04, .01, .01)]
    s.tube(list(smooth_rows(trunk, 3)), 22, 0, HIDE, marks=skin)
    pivots = []
    for z, y, r, bend in ((.75, 2.55, .36, -.06), (-1.95, 2.55, .42, .18)):
        for side in (-1, 1):
            pivots += column_leg(s, len(pivots)//3+1, side*.80, y, z, y, r, skin, bend, 4)
    head = attach_head(s, instruments.alphorn, (0, 6.95, 5.02), 1.32)
    s.build('Longneck', pivots=pivots, stride=3.1, tail=[2.2, 8.1], **head)


def pterodactyl():
    s = Shape()
    skin = mottled(0x7c5a3e, 0xd0b283, 0x4a3024)
    s.tube(list(smooth_rows([(0, .02, -.78, .008, .010), (0, .02, -.62, .055, .06), (0, .01, -.30, .125, .14), (0, 0, .05, .165, .18),
                             (0, .04, .32, .120, .13), (0, .12, .55, .080, .085), (0, .18, .78, .080, .085), (0, .19, .84, .01, .01)], 2)),
           13, 0, FUR, marks=skin)
    for side in (-1, 1):
        part = 1 if side < 0 else 2
        # Leading bones, fingers at the wrist, and one long finger holding the membrane.
        bone = [(.10, .06, .16, .052), (.62, .10, .02, .042), (1.22, .15, .36, .036), (1.36, .15, .38, .032), (2.10, .10, .13, .023), (2.92, -.03, -.42, .006)]
        s.tube([(side*x, y, z, r, r) for x, y, z, r in bone], 8, 0x86593b, HIDE, part, (0, 1, 0))
        for i in range(3):
            s.wire([(side*1.25, .15, .37), (side*(1.29+i*.05), .16, .52), (side*(1.31+i*.06), .11, .60)], .013, CLAW, 5, HIDE, part)
        trailing = [(.10, -.58), (.45, -.62), (.90, -.46), (1.40, -.36), (1.95, -.35), (2.45, -.42), (2.92, -.44)]
        def between(table, x):
            for p, q in zip(table, table[1:]):
                if x <= q[0]+1e-6:
                    t = (x-p[0])/(q[0]-p[0])
                    return [a+(b-a)*t for a, b in zip(p, q)]
        start, across = len(s.points), 7
        for i in range(25):
            x = .10+2.82*i/24
            _, y, front, _ = between(bone, x)
            back = between(trailing, x)[1]
            for k in range(across):
                t = k/(across-1)
                belly = -.075*math.sin(math.pi*t)*(1-.5*x/2.92)
                vein = .5+.5*math.cos((x*3.1+t*.9)*math.tau)
                tint = mix_color(0xc98a52, 0x71402a, .22+.40*vein**6+.35*t*t)
                s.point((side*x, y+belly, front+(back-front)*t), tint, HIDE, part, 1.02-.14*x/2.92)
                if i and k:
                    n = start+i*across+k
                    s.faces.append((n-across-1, n-across, n, n-1))
        leg = [(side*.07, -.02, -.52, .040, .040), (side*.15, -.03, -.86, .026, .026), (side*.17, -.05, -1.16, .016, .016)]
        s.tube(leg, 7, 0x86593b, HIDE)
        for i in range(3):
            s.wire([(side*.17, -.05, -1.15), (side*(.145+i*.03), -.07, -1.30)], .009, CLAW, 4, HIDE)
    head = attach_head(s, instruments.bagpipe, (0, .20, .92), 1.12)
    s.build('Pterodactyl', pivots=[.0, .05, .0], stride=5.2, **head)


def plumage(back, belly, streak):
    def coat(j, a):
        up = math.sin(a)
        tint = mix_color(back, belly, min(1., max(0., .15-up)*1.5))
        return mix_color(tint, streak, .55*max(0., math.sin(a*8+j*2.4))**3), .96+.08*up
    return coat


def heron():
    s = Shape()
    coat = plumage(0x74869a, 0xe9e2d2, 0x39424f)
    spine = [(0, .86, -.58, .010, .012), (0, .90, -.42, .080, .055), (0, .96, -.18, .150, .150), (0, 1.02, .08, .165, .190),
             (0, 1.08, .28, .115, .150), (0, 1.17, .40, .062, .080), (0, 1.30, .47, .046, .052), (0, 1.43, .43, .040, .042),
             (0, 1.55, .38, .038, .038), (0, 1.67, .42, .040, .040), (0, 1.735, .50, .043, .043), (0, 1.74, .55, .006, .006)]
    # The neck bends back on itself, so its rings turn about the crosswise axis.
    s.tube([(x, y, z, h, w) for x, y, z, w, h in smooth_rows(spine, 2)], 11, 0, FUR, axis=(1, 0, 0),
           marks=lambda j, a: coat(j, a+math.pi/2))
    for side in (-1, 1):
        s.tube(list(smooth_rows([(side*.110, 1.10, .26, .010, .03), (side*.150, 1.06, .10, .040, .125), (side*.150, 1.00, -.16, .040, .130),
                                 (side*.095, .92, -.44, .025, .075), (side*.030, .86, -.70, .004, .010)], 2)), 9, 0, FUR,
               marks=lambda j, a: (0x2f3743 if j > 5 else 0x6b7d92, .95+.08*math.sin(a*4+j)))
        for i in range(3):
            s.wire([(side*.03, 1.12, .40), (side*(.03+i*.012), .92, .43-i*.03), (side*.02*i, .76-i*.05, .40-i*.05)], .008, 0xe9e4d8, 4, FUR)
    pivots = []
    for side in (-1, 1):
        part, x = len(pivots)//3+1, side*.075
        s.tube(list(smooth_rows([(x*.8, .95, -.02, .050, .070), (x, .80, .00, .040, .048), (x, .66, .03, .021, .022), (x, .46, -.05, .017, .018),
                                 (x, .43, -.055, .022, .023), (x, .20, -.02, .012, .013), (x, .03, 0, .013, .014), (x, .012, 0, .003, .003)], 2)),
               8, 0, HIDE, part, (0, 0, 1), lambda j, a: (0x74869a if j < 3 else 0xb79a4a, 1.))
        for a in (-.5, 0, .5, math.pi):
            s.wire([(x, .022, 0), (x+math.sin(a)*.09, .014, math.cos(a)*.09), (x+math.sin(a)*.16, .006, math.cos(a)*.16)], .008, 0xa98d42, 5, HIDE, part)
        pivots += (x, .84, -.01)
    head = attach_head(s, instruments.heron_oboe, (0, 1.745, .57), .86)
    s.build('Heron', pivots=pivots*2, stride=.72, **head)


def owl():
    s = Shape()
    coat = plumage(0x7a5a3c, 0xead7b0, 0x3c281b)
    s.tube(list(smooth_rows([(0, -.02, -.44, .010, .010), (0, -.01, -.34, .085, .060), (0, 0, -.14, .150, .145), (0, .02, .06, .175, .175),
                             (0, .05, .20, .140, .145), (0, .07, .27, .120, .115), (0, .07, .29, .01, .01)], 3)), 16, 0, FUR, marks=coat)
    for i in range(7):
        a = (i-3)*.17
        s.tube([(math.sin(a)*.08, 0, -.32, .022, .008), (math.sin(a)*.32, -.01, -.32-.24*math.cos(a), .036, .007), (math.sin(a)*.41, -.015, -.32-.31*math.cos(a), .004, .003)],
               5, 0, FUR, marks=lambda j, _: (0x4a3222 if (j+i)%2 else 0xb8925e, 1.))
    for side in (-1, 1):
        start = len(s.uv)
        feathered_wing(s, side, .92, .60, 0xa07a4e, 0x54392a)
        for i in range(start, len(s.uv)):
            s.uv[i] = (s.uv[i][0], FUR)
            x, y, z = s.points[i]
            bar = .5+.5*math.sin(abs(x)*34)
            s.colors[i] = tuple(c*(.66+.42*bar) for c in s.colors[i][:3])+(1.,)
            s.points[i] = (x+side*.10, y, z+.04)
        s.tube([(side*.06, -.13, -.06, .030, .030), (side*.06, -.20, -.10, .022, .022), (side*.06, -.23, -.13, .010, .010)], 6, 0xd9bd8c, FUR)
    head = attach_head(s, instruments.ocarina, (0, .08, .30), 1.02)
    s.build('Owl', pivots=[0., .04, 0.], stride=1.05, **head)


NAMES = {'Turtle': turtle, 'Snake': snake, 'Crocodile': crocodile, 'Triceratops': horned, 'Longneck': longneck,
         'Pterodactyl': pterodactyl, 'Heron': heron, 'Owl': owl}
for name, make in NAMES.items():
    make()
    if make is snake:
        snake('SnakeMid', 30, 8)
        snake('SnakeFar', 20, 5)
        continue
    lower_detail(name, 'Mid', .17 if make in (horned, longneck) else .17)
    lower_detail(name, 'Far', .055)

bpy.ops.export_scene.gltf(filepath=str(ART/'ages.glb'), export_format='GLB',
                          export_extras=True, export_materials='EXPORT', export_vertex_color='ACTIVE')

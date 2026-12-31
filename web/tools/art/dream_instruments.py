"""Instrument heads, with their neck sockets at the origin and fronts along +z."""

import math

from mathutils import Vector

BRASS, WOOD, HIDE = .36, .56, .76
GOLD, LIP, DARK = 0xc2924c, 0xe7bf73, 0x342819
SILVER = 0xc9c5b8
MAPLE = 0xa95e34


def french_horn(s):
    s.tube([(0,-.015,-.15,.063,.069),(0,-.015,-.045,.077,.071),
            (-.035,-.033,.025,.047,.052),(-.08,-.040,.06,.041,.042)],8,GOLD,BRASS)
    coil = [(-.08,-.04,.06),(-.20,.007,.08),(-.26,.132,.09),(-.19,.245,.105),
            (-.055,.275,.123),(.081,.225,.146),(.132,.111,.165),(.075,.025,.185),
            (-.058,.014,.186),(-.138,.095,.20),(-.087,.169,.217),
            (.019,.156,.229),(.068,.085,.248)]
    s.wire(coil,.037,n=8)
    s.bell(coil[-1],(.155,.071,.492),.174,.037,14)
    for i in range(3):
        x=-.137+i*.066
        s.wire([(x,.063,.119),(x,.180,.153)],.021,n=6)
        s.wire([(x-.014,.180,.153),(x+.018,.206,.154)],.015,LIP,n=6)


def bass_drum(s):
    # The maple shell, hoops and facing calfskin share the same continuous surface.
    rows = [(-.16,.153),(-.07,.192),(-.025,.271),(.014,.281),(.042,.263),
            (.24,.263),(.256,.284),(.288,.284),(.298,.255),(.302,.249),(.304,.001)]
    def shell(j,a):
        tint = 0xf1d6a1 if j>=9 else LIP if j in (3,7,8) else 0xa75b36
        return tint,.94+.09*math.sin(a*3+j*.51)
    s.tube([(0,.014,z,r,r) for z,r in rows],20,MAPLE,WOOD,marks=shell)
    for i in range(8):
        a=i*math.tau/8
        s.wire([(math.cos(a)*.277,.014+math.sin(a)*.277,.023),
                (math.cos(a+.28)*.270,.014+math.sin(a+.28)*.270,.143),
                (math.cos(a)*.278,.014+math.sin(a)*.278,.264)],.009,LIP,5)


def trumpet(s):
    s.tube([(0,0,-.135,.050,.054),(0,.007,-.020,.060,.057),
            (0,.026,.049,.043,.043)],8,GOLD,BRASS)
    s.bell((0,.052,.029),(0,.061,.424),.129,.032,14)
    s.wire([(0,.042,-.037),(-.022,-.049,.006),(-.030,-.092,.065),(-.030,-.093,.25),
            (-.009,-.066,.284),(.029,-.026,.274),(.036,.016,.223),
            (.035,.024,.066),(0,.045,.019)],.026,n=7)
    for i in range(3):
        z=.065+i*.064
        s.wire([(0,-.073,z),(0,.163,z)],.018,n=6)
        s.wire([(0,.162,z),(0,.177,z)],.026,LIP,n=8)


def woodwind(s, oboe):
    length = 1.27 if oboe else 1.
    radius = .056 if oboe else .082
    top = .21 if oboe else .176
    body = 0x4a3028 if oboe else 0x342b27
    flare = 0x794d37 if oboe else 0x58453a
    start=(0,0,-.090)
    barrel=(0,top*.70,length*.193)
    s.tube([(*start,.050,.045),(0,.017,-.018,.055,.050),
            (0,top*.29,.062,.037,.037),(*barrel,.032,.032)],10,body,WOOD)
    s.tube([(*barrel,.032,.032),(0,top*.79,length*.22,.035,.035),
            (0,top*.96,length*.275,radius*.78,radius*.78),
            (0,top,length*.29,radius,radius),
            (0,top*.992,length*.294,radius*.84,radius*.84),
            (0,top*.88,length*.25,.021,.021),
            (0,top*.84,length*.239,.001,.001)],12,0x452d24,WOOD,
           marks=lambda j,a:(0x160e0b if j>=5 else flare,.96+.10*math.cos(a*2)))
    s.wire([(0,.035,.040),(0,.040,.048)],.043,SILVER,9)
    for i in range(5):
        z=.017+i*.043
        y=.026+z*top*2.65
        side=1 if i%2 else -1
        s.wire([(side*.023,y,z-.026),(side*.030,y+.017,z)],.008,SILVER,5)
        s.round((side*.027,y+.025,z),(.019,.008,.014),SILVER,BRASS,n=6,rings=3)
    s.wire([(-.025,.044,-.015),(-.030,top*.69,length*.191)],.007,SILVER,5)
    s.wire([(.024,.045,-.013),(.030,top*.71,length*.192)],.006,SILVER,5)


def clarinet(s):
    woodwind(s,False)


def oboe(s):
    woodwind(s,True)


def violin(s):
    # The pinched waist, ebony fingerboard and curled scroll read together in profile.
    def varnish(j,a):
        return (0xd38b47 if math.sin(a)>.25 else 0x8e4629),.95+.08*math.sin(a*3+j*.58)
    s.tube([(0,y,z,w,d) for y,z,w,d in [
        (-.133,.045,.001,.001),(-.118,.046,.088,.066),(-.078,.057,.125,.091),
        (-.027,.070,.113,.098),(.014,.081,.075,.094),(.054,.092,.092,.081),
        (.102,.105,.095,.064),(.132,.112,.060,.045),(.139,.114,.019,.029)]],
        12,MAPLE,WOOD,axis=(0,0,1),marks=varnish)
    s.wire([(0,.093,.13),(.018,.20,.151),(.035,.296,.178)],.026,0x99512e,7,WOOD,axis=(0,0,1))
    s.wire([(0,.035,.149),(.014,.178,.171),(.035,.277,.203)],.020,0x463026,7,WOOD,axis=(0,0,1))
    s.round((.037,.302,.179),(.037,.037,.037),0xa26135,WOOD,n=8,rings=4)
    s.box((0,-.037,.167),(.090,.015,.033),0xe2ab62,WOOD)
    s.box((0,-.088,.151),(.032,.059,.020),0x442d24,WOOD)
    for i in range(4):
        x=(i-1.5)*.010
        s.wire([(x,-.084,.168),(x,-.035,.188),(.035+x*.7,.288,.215)],.0027,SILVER,4,HIDE)
        y=.271+i*.013
        s.wire([(.001,y,.18),(.075,y,.18)],.007,0x5f3222,5,WOOD)
    for side in (-1,1):
        s.wire([(side*.075,-.053,.158),(side*.058,-.029,.174),
                (side*.067,-.009,.174),(side*.083,.012,.158)],.007,0x43271e,5,WOOD)


def banjo(s):
    rows=[(-.12,.055),(-.031,.10),(.037,.165),(.072,.166),(.093,.178),(.124,.178),
          (.134,.164),(.133,.152),(.136,.001)]
    s.tube([(0,.02,z,r,r) for z,r in rows],18,MAPLE,WOOD,
           marks=lambda j,a:(0xebd7a5 if j>=7 else SILVER if j in (4,5,6) else 0x8c492b,
                             .95+.10*math.sin(a*3)))
    s.wire([(.017,.095,.086),(.067,.177,.119),(.145,.356,.192)],.031,0x783f29,7,WOOD,axis=(0,0,1))
    s.wire([(.011,.074,.131),(.067,.177,.150),(.145,.356,.225)],.023,0x482d24,7,WOOD,axis=(0,0,1))
    s.round((.145,.354,.202),(.044,.048,.024),MAPLE,WOOD,n=8,rings=4)
    s.box((0,-.025,.139),(.075,.013,.025),0xa26a40,WOOD)
    for i in range(4):
        x=(i-1.5)*.011
        s.wire([(x,-.078,.139),(x,-.025,.157),(.146+x,.36,.232)],.0029,SILVER,4,HIDE)
        t=i/4
        a=.027+.092*t
        y=.134+.165*t
        z=.154+.064*t
        s.wire([(a-.024,y+.013,z),(a+.024,y-.013,z)],.0045,SILVER,4)
        y=.328+i*.018
        s.wire([(.106,y+.011,.202),(.187,y-.011,.209)],.008,LIP,5)


def harp(s):
    # The soundbox and curved neck fan sideways, with a string bank on each wing.
    s.round((0,-.039,.049),(.149,.22,.155),0x89502e,WOOD,n=12,rings=6)
    for side in (-1,1):
        def point(x,y,z):
            return side*x,y,z
        rim=[(0,.47,.148),(.13,.48,.150),(.28,.45,.151),(.41,.47,.157),
             (.55,.60,.177),(.66,.69,.195),(.71,.63,.201),(.693,.49,.209),
             (.60,.32,.212),(.44,.14,.18),(.23,.005,.143),(0,-.101,.124)]
        radii=[.048,.046,.040,.037,.040,.036,.032,.040,.057,.069,.081,.100]
        s.tube([(*point(*p),r,r*.87) for p,r in zip(rim,radii)],8,0xb4783e,WOOD,axis=(0,0,1),
               marks=lambda j,a:(0xe5b46b if math.cos(a)<-.43 else 0x945a30,.99))
        for x,low,high in [(.068,-.085,.48),(.14,-.052,.478),(.22,-.004,.463),
                          (.30,.044,.455),(.38,.097,.466),(.46,.161,.515),
                          (.54,.240,.591),(.61,.323,.656),(.669,.451,.670)]:
            s.wire([point(x,low,.190),point(x,high,.194)],.0057,0xf2cc79,4,HIDE,axis=(0,0,1))


def trombone(s):
    s.tube([(0,0,-.145,.091,.102),(0,0,-.039,.060,.070),
            (0,.018,.045,.039,.038)],9,GOLD,BRASS)
    s.bell((-.042,.076,-.026),(-.054,.086,.486),.123,.032,13)
    s.wire([(-.044,.07,-.018),(-.073,-.046,-.016),(-.059,-.099,.044),
            (-.033,-.105,.283),(.098,-.105,.283),(.097,-.099,.057)],.023,n=7)
    # The slide has its own motion channel.
    s.wire([(-.049,-.106,.138),(-.046,-.106,.453),(-.028,-.107,.500),(.021,-.107,.524),
            (.071,-.107,.512),(.099,-.107,.47),(.100,-.107,.140)],.018,LIP,7,part=6)
    s.wire([(-.047,-.107,.208),(.101,-.107,.208)],.014,GOLD,6,part=6)


def saxophone(s):
    s.tube([(0,0,-.15,.087,.099),(0,-.006,-.044,.067,.077),
            (-.013,-.033,.029,.045,.045)],10,GOLD,BRASS)
    s.wire([(-.011,-.018,-.031),(-.026,-.047,.077),(-.035,-.12,.13),(-.040,-.205,.184),
            (-.023,-.254,.251),(.019,-.254,.322),(.048,-.200,.36),(.056,-.112,.374)],
           .052,n=10)
    s.bell((.056,-.116,.372),(.065,.063,.494),.139,.048,14)
    for i in range(5):
        z=.070+i*.037
        y=-.063-i*.040
        side = -1 if i%2 else 1
        s.round((-.032+side*.046,y,z),(.019,.023,.020),0xe5cd94,BRASS,n=7,rings=3)
    s.wire([(.044,-.075,.085),(.039,-.138,.148),(.024,-.204,.221)],.011,LIP,6)


def concertina(s):
    # Two hexagonal wooden ends, with pleated card between them.
    plate = [(-.150,.001),(-.150,.118),(-.142,.130),(-.098,.130),(-.090,.118)]
    folds = [(-.085+i*.0145,.118 if i%2 else .087) for i in range(21)]
    rows = plate+folds+[(.210,.118),(.218,.130),(.262,.130),(.270,.118),(.271,.001)]
    first, last = len(plate), len(plate)+len(folds)
    def tones(j,a):
        if first <= j < last:
            return (0xb8493a if (j-first)%2 else 0x4d1f22),.96+.06*math.sin(a*3)
        return (0xd6a05a if j in (1,last,last+3) else 0x7c3f28),.94+.10*math.cos(a*6)
    s.tube([(0,0,z,r,r) for z,r in rows],6,MAPLE,WOOD,marks=tones)
    for i in range(6):
        a=math.tau*i/6+.5
        s.round((.070*math.cos(a),.070*math.sin(a),.274),(.017,.017,.012),0xefe3c6,HIDE,n=7,rings=3)
    s.round((0,0,.272),(.026,.026,.010),LIP,BRASS,n=8,rings=3)
    for side in (-1,1):
        s.wire([(side*.120,-.045,-.12),(side*.168,-.045,-.12),(side*.168,.045,-.12),(side*.120,.045,-.12)],
               .009,0x3a2a20,5,HIDE,axis=(0,0,1))


def accordion(s):
    # A long pair of jaws: the keys are the teeth, and the bellows are the throat.
    def box(rows, tint, finish=WOOD):
        s.tube(rows,4,tint,finish,marks=lambda j,a:(tint,.92+.12*math.sin(a)))
    folds=[]
    for i in range(17):
        r=1. if i%2 else .84
        folds.append((0,.02,-.12+i*.034,.215*r,.150*r))
    s.tube(folds,14,0x8d2f2c,HIDE,marks=lambda j,a:(0xb4463a if j%2 else 0x471b1e,.95+.08*math.sin(a)))
    for low in (False,True):
        y=-.085 if low else .085
        tip=-.215 if low else .175
        rim=[(.42,.225,.075),(.45,.240,.085),(.78,.205,.070),(1.12,.160,.055),(1.40,.135,.050),(1.44,.115,.036)]
        s.tube([(0,y+(tip-y)*((z-.42)/1.02),z,.001,.001) for z in (.415,)]
               +[(0,y+(tip-y)*((z-.42)/1.02),z,w,h) for z,w,h in rim]
               +[(0,tip,1.445,.001,.001)],10,0x23312b,WOOD,
               marks=lambda j,a:(GOLD if j in (1,2) else 0x35523f if math.sin(a)*(1 if not low else -1)>-.2 else 0x7b2b2a,.93+.12*math.sin(a)))
        for side in (-1,1):
            for i in range(11):
                z=.52+i*.083
                t=(z-.42)/1.02
                y0=y+(tip-y)*t
                x=side*(.200-.085*t)
                down=-1 if not low else 1
                s.box((x,y0+down*.080,z),(.030,.085,.064),0xf3ead2,HIDE)
                if i%7 not in (2,6) and i<10:
                    s.box((x+side*.012,y0+down*.056,z+.0415),(.030,.055,.036),0x1b1715,HIDE)
    # Raised register buttons are the eyes and nostrils.
    for side in (-1,1):
        s.round((side*.125,.185,.50),(.062,.070,.072),0xd9b45f,BRASS,n=10,rings=5)
        s.round((side*.157,.203,.515),(.036,.043,.043),0x14110f,HIDE,n=8,rings=4)
        s.round((side*.050,.222,1.37),(.030,.022,.040),LIP,BRASS,n=7,rings=3)
    for i in range(5):
        s.box((0,.155+i*.010,.68+i*.105),(.120,.022,.045),LIP,BRASS)


def flute(s, fine=True):
    rows=[(-.13,.052),(-.05,.050),(0,.036),(.04,.034),(.05,.040),(.10,.040),(.11,.034),
          (.44,.033),(.45,.039),(.50,.039),(.51,.032),(.80,.032),(.81,.038),(.83,.038),(.832,.022),(.74,.001)]
    s.tube([(0,0,z,r,r) for z,r in rows],12 if fine else 6,SILVER,BRASS,
           marks=lambda j,a:(0x221d1a if j>=15 else LIP if j in (4,5,8,9,12,13) else 0xd8d5c9,.93+.10*math.sin(a*2)))
    if not fine:
        return
    s.round((0,.034,.080),(.034,.012,.046),0xe9e6da,BRASS,n=10,rings=4)
    s.round((0,.044,.080),(.014,.006,.020),0x14100e,HIDE,n=8,rings=3)
    for i in range(9):
        z=.18+i*.066
        s.round((0,.038,z),(.024,.011,.024),0xeeeadd,BRASS,n=9,rings=3)
    s.wire([(.034,.012,.16),(.034,.012,.74)],.0065,LIP,5)
    for side in (-1,1):
        s.round((side*.046,.020,-.045),(.013,.017,.017),0xe1a63a,HIDE,n=7,rings=4)
    # The forked tongue leaves the open end.
    for side in (-1,1):
        s.wire([(0,-.006,.80),(0,-.008,.93),(side*.030,.004,1.01)],.006,0xb3312c,4,HIDE)


def alphorn(s):
    # Spruce bound with birch, falling away and curling up into its wide wooden bell.
    spine=[(0,.02,-.16,.115),(0,.01,0,.105),(0,-.03,.12,.062),(0,-.13,.42,.060),(0,-.31,.86,.070),
           (0,-.52,1.32,.084),(0,-.70,1.74,.104),(0,-.75,2.02,.130),(0,-.66,2.27,.165),
           (0,-.45,2.45,.215),(0,-.17,2.56,.285),(0,-.06,2.59,.320)]
    rows=[(x,y,z,r,r) for x,y,z,r in spine]
    rows=[*rows,(0,-.045,2.594,.322,.322),(0,-.055,2.59,.296,.296),(0,-.20,2.55,.245,.245),
          (0,-.45,2.45,.170,.170),(0,-.62,2.31,.10,.10),(0,-.62,2.31,.001,.001)]
    def timber(j,a):
        if j>=len(spine)+1:
            return 0x4a2b1b,.95
        return (0xf0cf94 if j==len(spine) else 0xd29a5a if j>1 else 0xa87245),.92+.09*math.sin(a*5+j)
    s.tube(rows,16,0xd29a5a,WOOD,marks=timber)
    for i,(y,z,r) in enumerate([(-.085,.29,.068),(-.22,.64,.071),(-.415,1.09,.083),(-.61,1.53,.101),(-.735,1.88,.124)]):
        slope=.42 if i<4 else .1
        s.wire([(0,y+.030*slope,z-.045),(0,y-.030*slope,z+.045)],r,0x6d3b22,14,WOOD)
    s.wire([(0,-.018,.075),(0,-.040,.150)],.078,LIP,12)
    for side in (-1,1):
        s.round((side*.090,.050,.005),(.028,.040,.040),0x17120f,HIDE,n=8,rings=4)
    # A braided cord with two tassels.
    s.wire([(0,-.10,.56),(.09,-.42,.72),(.07,-.62,.98),(0,-.52,1.26)],.014,0xb23a30,5,HIDE,axis=(1,0,0))
    s.tube([(.075,-.60,.90,.016,.016),(.078,-.68,.90,.045,.045),(.080,-.86,.90,.055,.055),(.080,-.87,.90,.001,.001)],
           7,0xd8a748,HIDE,axis=(0,0,1))


def french_horns(s):
    # A great brass frill, a coiled face, and three horns with open bells.
    base, rim = Vector((0,.12,-.52)), Vector((0,.42,.02))
    s.bell(base,rim,1.16,.30,28)
    raised=Vector((0,.874,-.486))
    for i in range(15):
        a=math.pi*(-.20+1.40*i/14)
        at=rim+Vector((math.cos(a)*1.16,0,0))+raised*(math.sin(a)*1.16)
        s.round(at,(.085,.085,.085),LIP,BRASS,n=7,rings=4)
    s.tube([(0,.05,-.42,.42,.42),(0,.03,.05,.44,.46),(0,-.05,.48,.36,.40),(0,-.17,.86,.23,.28),
            (0,-.24,1.10,.13,.17),(0,-.27,1.20,.001,.001)],14,0xb98743,BRASS,
           marks=lambda j,a:(GOLD if j%2 else 0xa97a3b,.90+.12*math.sin(a)))
    for side in (-1,1):
        coil=[]
        for i in range(17):
            a=math.tau*i/8-.5
            r=.27-.055*i/8
            coil.append((side*(.41+.018*i/4),.02+r*math.sin(a),.30+r*math.cos(a)))
        s.wire(coil,.044,LIP,7,axis=(1,0,0))
        s.round((side*.47,.23,.36),(.055,.080,.080),0x17120f,HIDE,n=9,rings=5)
        s.wire([(side*.25,.28,.18),(side*.30,.52,.44),(side*.38,.68,.86),(side*.42,.78,1.22)],.085,GOLD,10)
        s.bell((side*.42,.78,1.20),(side*.45,.96,1.72),.215,.082,14)
        for k in range(3):
            s.round((side*.36,.14+k*.11,.66-k*.10),(.042,.042,.042),0xeedfb4,HIDE,n=7,rings=3)
    s.wire([(0,-.02,.86),(0,.12,1.00),(0,.20,1.10)],.070,GOLD,9)
    s.bell((0,.19,1.09),(0,.40,1.33),.150,.066,12)


def bagpipe(s):
    # The tartan bag is the skull, the chanter the beak, and the drones the swept crest.
    def tartan(j,a):
        k=int(a*14/math.tau)%4
        return (0xe5c667 if j%4==1 and k==0 else 0x244a37 if (j+k)%2 else 0xa3302d),.97+.06*math.sin(a)
    s.tube([(0,0,-.26,.10,.10),(0,.02,-.12,.17,.18),(0,.05,.06,.205,.225),(0,.05,.24,.185,.20),
            (0,.02,.40,.125,.135),(0,-.01,.50,.062,.066)],14,0xa3302d,HIDE,marks=tartan)
    s.wire([(0,-.005,.46),(0,-.012,.56)],.066,LIP,10)
    s.tube([(0,-.012,.55,.046,.046),(0,-.03,.90,.036,.036),(0,-.05,1.24,.030,.030),(0,-.058,1.34,.058,.058),
            (0,-.059,1.37,.060,.060),(0,-.058,1.355,.022,.022),(0,-.055,1.28,.001,.001)],10,0x2c211c,WOOD)
    for i in range(6):
        s.round((0,.018-i*.0052,.66+i*.098),(.014,.007,.014),0xeadfc2,HIDE,n=6,rings=3)
    for i,x in enumerate((-.085,0,.085)):
        long=1.05 if i==1 else .78
        base=Vector((x,.20,-.02))
        way=Vector((x*1.9,.56,-.83)).normalized()
        def at(t):
            return tuple(base+way*t*long)
        s.wire([at(0),at(.45)],.030,0x2c211c,8,WOOD,axis=(1,0,0))
        s.wire([at(.45),at(.93)],.039,0x35271f,8,WOOD,axis=(1,0,0))
        for t in (.02,.43,.70,.93):
            s.wire([at(t),at(t+.035)],.050,0xefe5cb,9,HIDE,axis=(1,0,0))
        s.wire([at(.965),at(1.)],.056,LIP,9,axis=(1,0,0))
    for side in (-1,1):
        s.round((side*.168,.105,.215),(.040,.058,.058),0xe0a43c,HIDE,n=9,rings=5)
        s.round((side*.198,.108,.226),(.018,.031,.031),0x15100e,HIDE,n=7,rings=4)


def heron_oboe(s):
    # Held level, the reed is the nape and the flared bell the end of the bill.
    rows=[(-.13,.045),(-.04,.066),(.06,.066),(.13,.036),(.16,.042),(.20,.042),(.22,.031),(.50,.033),(.51,.042),
          (.55,.042),(.56,.033),(.82,.036),(.90,.058),(.955,.078),(.965,.078),(.955,.066),(.88,.034),(.80,.001)]
    s.tube([(0,-.05*max(0.,z),z,r,r) for z,r in rows],12,0x342520,WOOD,
           marks=lambda j,a:(0x120d0b if j>=16 else SILVER if j in (4,5,8,9,13,14) else 0x5b3a2c,.95+.09*math.sin(a*2)))
    for i in range(8):
        z=.26+i*.068
        s.round((.012*(1 if i%2 else -1),.030-.05*z,z),(.021,.011,.021),0xdedacd,BRASS,n=8,rings=3)
    for x in (-.031,.031):
        s.wire([(x,.012,.23),(x,-.028,.80)],.006,SILVER,5)
    s.tube([(0,.030,-.02,.020,.016),(0,.062,-.22,.016,.010),(0,.050,-.44,.003,.003)],6,0xd8b97c,WOOD)
    for side in (-1,1):
        s.round((side*.058,.020,.045),(.016,.023,.023),0xe9b437,HIDE,n=8,rings=4)
        s.round((side*.070,.021,.049),(.007,.012,.012),0x120d0b,HIDE,n=6,rings=3)


def ocarina(s):
    # Fired clay with a short windway. Its two largest holes stare like eyes.
    def clay(j,a):
        return (0x2f6f72 if j in (2,5) else 0xc8713f),.93+.12*math.sin(a+.3)
    s.round((0,.02,.03),(.200,.165,.140),0xc8713f,HIDE,n=16,rings=8,marks=clay)
    s.tube([(0,-.035,.13,.036,.030),(0,-.060,.215,.030,.022),(0,-.078,.255,.026,.015),(0,-.078,.256,.001,.001)],
           8,0xe0a05c,HIDE)
    for side in (-1,1):
        s.round((side*.083,.052,.140),(.066,.066,.022),0xecd9ae,HIDE,n=14,rings=4)
        s.round((side*.083,.052,.156),(.043,.043,.012),0xe4a634,HIDE,n=12,rings=3)
        s.round((side*.083,.052,.164),(.026,.026,.008),0x120c0a,HIDE,n=10,rings=3)
        s.tube([(side*.120,.140,.03,.045,.035),(side*.150,.215,.02,.024,.020),(side*.158,.245,.01,.003,.003)],
               7,0xb35f35,HIDE,axis=(0,0,1))
    for x,y in ((-.040,-.075),(.040,-.075),(0,.128)):
        s.round((x,y,.135 if y<0 else .112),(.013,.013,.010),0x2a1510,HIDE,n=7,rings=3)

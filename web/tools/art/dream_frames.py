"""Pack Brian's photographs into the parade atlas. Run from web/."""
from pathlib import Path
from PIL import Image, ImageDraw

source = Path('../docs/art_reference')
prints = [
    ('WWII.photo', (.06,.076,.94,.945)),
    ('Widower front', (.00,.04,1.,.99)),
    ('Widower.back', (.00,.03,1.,.99)),
    ('Widower.top', (.00,.015,1.,.93)),
    ('Wedding.photo', (.135,.085,.878,.902)),
    ('family photo', (.129,.085,.878,.905)),
    ('husband.photo', (.081,.077,.909,.941)),
]
atlas = Image.new('RGB',(1024,512),'#492f21')
for i,(name,bounds) in enumerate(prints):
    image = Image.open(source/f'03.{name}.jpeg').convert('RGB')
    image = image.crop(tuple(round(v*image.size[j%2]) for j,v in enumerate(bounds)))
    # The four photographs supplied with frames keep the photographed wood and metal.
    if 'Widower' in name:
        panel = Image.new('RGB',image.size,'#402c1d')
        w,h = image.size
        rim = int(min(w,h)*.055)
        draw = ImageDraw.Draw(panel)
        draw.rectangle((rim*.3,rim*.3,w-rim*.3,h-rim*.3),outline='#b08a55',width=max(2,rim//5))
        draw.rectangle((rim*.74,rim*.74,w-rim*.74,h-rim*.74),fill='#ded0b2')
        panel.paste(image.resize((w-2*rim,h-2*rim),Image.Resampling.LANCZOS),(rim,rim))
        image = panel
    tile = image.resize((250,250),Image.Resampling.LANCZOS)
    atlas.paste(tile,(i%4*256+3,i//4*256+3))
atlas.resize((640, 320), Image.Resampling.LANCZOS).save('src/areas/dream/art/parade-frames.webp',quality=88,method=6)

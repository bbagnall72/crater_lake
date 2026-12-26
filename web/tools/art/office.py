"""Run from web/. Eight 240 x 400 tags, two lines on the pen and the stand."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from math import cos, sin, pi

out = Path('src/areas/campground/art')
poster = Image.open('../docs/art_reference/03.Crater Lake Poster.jpeg')
poster.crop((0, 0, 864, 1124)).resize((768, 1024), Image.Resampling.LANCZOS).save(out/'depth.webp', quality=94)
sheet = Image.new('RGB', (1024, 1024), 'white')
colors = ['a8443a', 'f0eee6', 'e3b94e', '8b9296', '40699a', '75569a', 'd27a35', '7fa050']

def label(image, xy, text, size, ink, bold=True):
    font = ImageFont.truetype('DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf', 96)
    mask = Image.new('L', (1600, 160))
    ImageDraw.Draw(mask).text((5, 0), text, font=font, fill=255)
    mask = mask.crop(mask.getbbox()).resize(size, Image.Resampling.LANCZOS)
    image.paste(ink, (xy[0], xy[1], xy[0]+size[0], xy[1]+size[1]), mask)

for i, color in enumerate(colors):
    plastic = '#'+color
    ink = '#fff0bd' if i in (0, 4, 5) else '#681219'
    tag = Image.new('RGB', (240, 400), plastic)
    d = ImageDraw.Draw(tag)
    label(tag, (102, 73), str(i+1), (36, 34), ink)
    label(tag, (44, 148), 'METEOR', (152, 39), ink)
    label(tag, (80, 304), 'EST. 1935', (80, 14), ink)
    d.ellipse((90, 117, 150, 136), outline=ink, width=3)
    d.arc((99, 122, 141, 135), 180, 350, ink, 2)
    for x,y,r in [(69,128,15),(86,112,6),(166,126,7),(52,218,6),(176,250,15),(146,279,7),(66,278,5)]:
        d.polygon([(x+cos(j*pi/8)*(r if j%2==0 else 2), y+sin(j*pi/8)*(r if j%2==0 else 2)) for j in range(16)], ink)
    d.polygon([(82,221),(117,205),(110,213),(185,192),(156,211),(177,206),(133,232),(151,230),(115,265)], ink)
    d.ellipse((64,218,123,277), ink)
    d.ellipse((68,222,119,273), plastic)
    d.polygon([(83,224),(112,213),(102,222),(158,202),(132,221),(148,217),(117,236),(133,232),(113,257)], plastic)
    d.ellipse((74,227,113,267), ink)
    d.ellipse((77,230,106,258), plastic)
    for x,y,r in [(84,244,4),(99,238,3),(96,251,5),(89,234,2)]:
        d.ellipse((x-r,y-r,x+r,y+r), ink)
    sheet.paste(tag, (240*(i%4), 400*(i//4)))
    label(sheet, (965, i*80+5), str(i+1), (36, 51), '#29180d')

for i, words in enumerate(['Meteor Campground', 'Phone (555) 438-2015']):
    y = 800+i*72
    sheet.paste('#101116', (0,y,960,y+72))
    label(sheet, (241,y+18), words, (464,36), '#ffda94', False)
sheet.paste('#151619', (0, 946, 710, 1024))
for dy, ink in [(3,'#050608'),(-2,'#797979'),(0,'#36383c')]:
    label(sheet, (20,963+dy), 'CRATER LAKE', (660,42), ink, False)
# Only the raised lettering projects past the rack's lip.
alpha = Image.new('L', sheet.size, 255)
alpha.paste(0, (0, 946, 710, 1024))
label(alpha, (20, 962), 'CRATER LAKE', (660, 42), 255, False)
label(alpha, (20, 966), 'CRATER LAKE', (660, 42), 255, False)
sheet.putalpha(alpha)
sheet.save(out/'office.webp', lossless=True)

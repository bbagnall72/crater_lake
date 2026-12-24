"""Makes the pictures that the roadside is covered with. Needs numpy and Pillow: python3 tools/art/make.py [ground surfaces plants paint]"""
import json
import sys
from pathlib import Path
import ground
import paint
import plants
import surfaces

AREA = Path(__file__).parents[2] / 'src/areas/roadside'
OUT = AREA / 'art'
SHARED = AREA.parents[1] / 'art'  # also used by the truck in other areas
wanted = sys.argv[1:] or ['ground', 'surfaces', 'plants', 'paint']
if 'ground' in wanted:
    ground.make(OUT, json.loads((AREA / 'layout.json').read_text()))
if 'surfaces' in wanted:
    surfaces.make(OUT)
if 'plants' in wanted:
    plants.make(OUT)
if 'paint' in wanted:
    paint.make(SHARED)

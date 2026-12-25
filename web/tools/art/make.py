"""Makes the pictures of areas 1, 2 and 3. Needs numpy, Pillow and opencv-python-headless: python3 tools/art/make.py [ground surfaces plants paint hands objects axe wrench lake_road campground]"""
import json
import sys
from pathlib import Path
import axe
import camp_buildings
import camp_gear
import camp_ground
import ground
import hands
import lake_road
import objects
import paint
import plants
import surfaces
import wrench

AREA = Path(__file__).parents[2] / 'src/areas/roadside'
OUT = AREA / 'art'
SHARED = AREA.parents[1] / 'art'  # used in every area
wanted = sys.argv[1:] or ['ground', 'surfaces', 'plants', 'paint', 'hands', 'objects', 'axe', 'wrench', 'lake_road', 'campground']
if 'ground' in wanted:
    ground.make(OUT, json.loads((AREA / 'layout.json').read_text()))
if 'surfaces' in wanted:
    surfaces.make(OUT)
if 'plants' in wanted:
    plants.make(OUT)
if 'paint' in wanted:
    paint.make(SHARED)
if 'hands' in wanted:
    hands.make(SHARED)
if 'objects' in wanted:
    objects.make(SHARED)
if 'axe' in wanted:
    axe.make(SHARED)
if 'wrench' in wanted:
    wrench.make(SHARED)
if 'lake_road' in wanted:
    lake_road.make(AREA.parent / 'lake-road/art', SHARED)
if 'campground' in wanted:
    camp_buildings.make()
    camp_gear.make()
    camp_ground.make(AREA.parent / 'campground')

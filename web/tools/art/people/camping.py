"""From web: /opt/blend/bin/python tools/art/people/camping.py"""

from pathlib import Path
from body import body, parts
from atlas import bake
from rig import build

Path("tests/out").mkdir(exist_ok=True)
body()
uv = bake(parts, "../docs/art_reference/03.camping.man.jpeg", (293, 669, 1050))
build("camping", parts, uv)

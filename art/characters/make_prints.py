# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow>=10", "uharfbuzz>=0.40", "freetype-py>=2.4"]
# ///
"""Original T-shirt and jersey prints. Run: uv run make_prints.py"""
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "props/street/streetlamp"))
from PIL import Image, ImageDraw
import make_decals  # shared HarfBuzz text()

OUT = HERE / "prints"


def canvas(bg):
    return Image.new("RGB", (600, 600), bg)


def keyed(im, bg, name):
    """Background colour becomes transparent so the print sits on any fabric."""
    from PIL import ImageChops
    diff = ImageChops.difference(im, Image.new("RGB", im.size, bg)).convert("L").point(lambda v: min(255, v * 4))
    im.putalpha(diff)
    im.save(OUT / name)


def text(*a, **k):
    make_decals.text(*a, **k)


OUT.mkdir(exist_ok=True)
bg = "#000000"
im = canvas(bg); d = ImageDraw.Draw(im)
d.ellipse((90, 40, 510, 460), outline="#f4b41a", width=22)
d.rectangle((60, 300, 540, 470), fill="#000000")
for i, h in enumerate((90, 150, 70, 190, 120, 210, 100, 160, 80)):
    d.rectangle((110 + i * 43, 300 - h * .7, 146 + i * 43, 300), fill="#f3ead2")
text(im, (300, 440), "बंबई", 170, "#f4b41a"); text(im, (300, 540), "सपनों का शहर", 76, "#f3ead2")
keyed(im, bg, "tee_bambai.png")
im = canvas(bg)
text(im, (300, 190), "DADAR", 140, "#fff6df"); text(im, (300, 330), "DRAGONS", 100, "#ffcf33"); text(im, (300, 580), "10", 270, "#fff6df")
keyed(im, bg, "jersey_dragons10.png")
im = canvas(bg)
text(im, (300, 190), "DADAR", 140, "#fff6df"); text(im, (300, 330), "DRAGONS", 100, "#ffcf33"); text(im, (300, 580), "7", 270, "#fff6df")
keyed(im, bg, "jersey_dragons7.png")
im = canvas(bg); d = ImageDraw.Draw(im)
text(im, (300, 300), "अपुन", 230, "#ff4d4d"); text(im, (300, 450), "इधरीच है", 130, "#f6f6f6")
keyed(im, bg, "tee_apun.png")

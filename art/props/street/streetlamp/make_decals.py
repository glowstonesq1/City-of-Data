# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow>=10", "uharfbuzz>=0.40", "freetype-py>=2.4"]
# ///
"""Original plate/poster artwork for the street lamp. Run: uv run make_decals.py

Text goes through HarfBuzz: Pillow's basic layout misplaces Devanagari matras and conjuncts.
"""
import pathlib
import freetype, uharfbuzz as hb
from PIL import Image, ImageDraw, ImageChops

HERE = pathlib.Path(__file__).resolve().parent
FONTS = HERE.parents[2] / "fonts/mukta"
OUT = HERE / "textures"


def text(img, xy, s, size, fill, font="Bold", anchor="m"):
    """Draw shaped text; xy is (centre or left, baseline)."""
    path = str(FONTS / f"Mukta-{font}.ttf")
    face = freetype.Face(path)
    face.set_char_size(size * 64)
    hbf = hb.Font(hb.Face(hb.Blob.from_file_path(path)))
    hbf.scale = (size * 64, size * 64)
    buf = hb.Buffer()
    buf.add_str(s)
    buf.guess_segment_properties()
    hb.shape(hbf, buf)
    assert all(i.codepoint for i in buf.glyph_infos), f"missing glyph in {s!r}"
    width = sum(p.x_advance for p in buf.glyph_positions) / 64
    x = xy[0] - (width / 2 if anchor == "m" else 0)
    mask = Image.new("L", img.size)
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        face.load_glyph(info.codepoint, freetype.FT_LOAD_RENDER | freetype.FT_LOAD_NO_HINTING)
        g, b = face.glyph, face.glyph.bitmap
        if b.width:
            glyph = Image.frombytes("L", (b.width, b.rows), bytes(b.buffer), "raw", "L", b.pitch)
            at = (round(x + pos.x_offset / 64) + g.bitmap_left, round(xy[1] - pos.y_offset / 64) - g.bitmap_top)
            layer = Image.new("L", img.size)
            layer.paste(glyph, at)
            mask = ImageChops.lighter(mask, layer)
        x += pos.x_advance / 64
    img.paste(Image.new("RGB", img.size, fill), mask=mask)


def number_plate():
    im = Image.new("RGB", (900, 660), "#123a7a")
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((26, 26, 874, 634), 40, outline="#f2efe4", width=12)
    text(im, (450, 270), "दादर", 230, "#f2efe4")
    d.line((90, 345, 810, 345), fill="#f2efe4", width=8)
    text(im, (450, 450), "DADAR (W)", 92, "#f2efe4")
    text(im, (450, 590), "D-1047", 130, "#ffd23c")
    im.save(OUT / "decal_number_plate.png")


def danger_plate():
    im = Image.new("RGB", (600, 600), "#f0b800")
    d = ImageDraw.Draw(im)
    d.rectangle((14, 14, 586, 586), outline="#15130f", width=12)
    d.polygon([(330, 60), (215, 250), (292, 250), (250, 385), (395, 190), (312, 190), (365, 60)], fill="#b3160e")
    text(im, (300, 480), "खतरा · धोका", 88, "#15130f")
    text(im, (300, 562), "DANGER 440 V", 70, "#15130f")
    im.save(OUT / "decal_danger.png")


def poster_driving():
    im = Image.new("RGB", (800, 1000), "#f6e7b0")
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 800, 250), fill="#b81f1f")
    text(im, (400, 130), "प्रकाश काका", 130, "#fff4cf")
    text(im, (400, 220), "MOTOR DRIVING SCHOOL", 64, "#fff4cf")
    text(im, (400, 410), "गाडी शिका", 170, "#1b2a6b")
    text(im, (400, 560), "१५ दिवसात!", 130, "#b81f1f")
    d.rectangle((60, 640, 740, 650), fill="#1b2a6b")
    text(im, (400, 750), "CAR · SCOOTER · RICKSHAW", 60, "#1b2a6b")
    text(im, (400, 880), "हॉर्न फ्री! HORN FREE!", 72, "#22201c")
    im.save(OUT / "decal_poster_driving.png")


def poster_tiffin():
    im = Image.new("RGB", (700, 800), "#e9efe6")
    d = ImageDraw.Draw(im)
    d.rectangle((0, 560, 700, 800), fill="#1f6b46")
    for i, y in enumerate((120, 205, 290)):  # tiffin tiers
        d.rounded_rectangle((235, y, 465, y + 78), 14, fill="#9aa3a6", outline="#3c4548", width=6)
    d.arc((215, 40, 485, 250), 180, 360, fill="#3c4548", width=14)
    text(im, (350, 490), "आजीचा डबा", 120, "#1f6b46")
    text(im, (350, 665), "GHAR KA KHANA", 78, "#f4f1e0")
    text(im, (350, 760), "रोज ताजा · DAILY FRESH", 56, "#f7cf52")
    im.save(OUT / "decal_poster_tiffin.png")


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    number_plate(); danger_plate(); poster_driving(); poster_tiffin()

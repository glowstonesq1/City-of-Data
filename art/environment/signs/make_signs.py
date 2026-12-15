# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow>=10", "uharfbuzz>=0.40", "freetype-py>=2.4"]
# ///
"""Shop signs (2 x 8 atlases), hoardings and wall posters. Every business is invented. Run: uv run make_signs.py"""
import math
import pathlib
import random
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "props/street/streetlamp"))
from PIL import Image, ImageDraw, ImageFilter
from make_decals import text

OUT = HERE.parents[2] / "game/materials/signs"
OUT.mkdir(parents=True, exist_ok=True)
W, H = 1024, 256
SIGNS = [  # marathi/hindi, english, background, main, accent, tagline
    ("आनंद वडापाव", "ANAND VADA PAV", "#c8201c", "#fff3d6", "#ffc928", "गरमागरम · SINCE 1974"),
    ("राजू चहा", "RAJU CUTTING CHAI", "#1d5c3a", "#fdf4da", "#f6b52e", "कटिंग · मसाला · बन मस्का"),
    ("श्री गणेश किराणा", "SHREE GANESH KIRANA", "#f3b21b", "#8a1111", "#1c3f7c", "धान्य · मसाले · तेल"),
    ("मॉडर्न हेअर सलून", "MODERN HAIR CUTTING", "#173a78", "#ffffff", "#ff5a4e", "AC · GENTS ONLY"),
    ("प्रकाश मोटर स्कूल", "PRAKASH MOTOR DRIVING", "#b81f1f", "#fff4cf", "#ffd23c", "१५ दिवसात गाडी शिका"),
    ("दादर बुक डेपो", "DADAR BOOK DEPOT", "#f4ecd8", "#213a63", "#b5301f", "NEW · OLD · RENT"),
    ("कॅफे बहमन", "CAFE BAHMAN · IRANI", "#113b33", "#f5e7c4", "#d8a74a", "BRUN MASKA · EST. 1931"),
    ("अपना मेडिकल", "APNA MEDICAL", "#ffffff", "#11763a", "#d42626", "24 × 7 · औषधे"),
    ("माटुंगा इडली हाऊस", "MATUNGA IDLI HOUSE", "#5a2416", "#ffe9b8", "#f29b1d", "FILTER KAAPI"),
    ("पैठणी सिल्क सेंटर", "PAITHANI SILK CENTRE", "#6a1042", "#ffe1a0", "#f1c04c", "साड्या · SAREES"),
    ("चॅम्पियन स्पोर्ट्स", "CHAMPION SPORTS", "#0f2e6b", "#ffffff", "#ffcf2d", "CRICKET · KABADDI · FOOTBALL"),
    ("मोबाईल डॉक्टर", "MOBILE DOCTOR", "#101418", "#30e0c0", "#ff4b6b", "SCREEN · BATTERY · 10 MIN"),
    ("झेरॉक्स", "XEROX · PRINT · SCAN", "#ffe44d", "#111111", "#c4161c", "₹1 PER PAGE"),
    ("उडुपी गार्डन", "UDUPI GARDEN", "#e9f3df", "#1d6b2c", "#d77a0b", "PURE VEG · A/C"),
    ("गोल्डन टेलर्स", "GOLDEN TAILORS", "#2b1a0f", "#f1c765", "#ffffff", "SUITS · BLOUSES · ALTERATION"),
    ("बॉम्बे सायकल मार्ट", "BOMBAY CYCLE MART", "#d9480f", "#fff7e0", "#14213d", "REPAIR · RENT"),
    ("फ्रेश ज्यूस सेंटर", "FRESH JUICE CENTRE", "#f57f17", "#ffffff", "#2e7d32", "ऊस · मोसंबी · डाळिंब"),
    ("नेहा ब्युटी पार्लर", "NEHA BEAUTY PARLOUR", "#f7c9d9", "#8e1150", "#5b2a86", "LADIES ONLY"),
    ("पॅराडाईज स्वीट", "PARADISE SWEET MART", "#fff1c9", "#a3171c", "#e08a00", "पेढे · बर्फी · फरसाण"),
    ("काळे ऑप्टिशियन", "KALE OPTICIANS", "#e8eef4", "#12395b", "#c62828", "COMPUTERISED EYE TEST"),
    ("संगम इलेक्ट्रिकल्स", "SANGAM ELECTRICALS", "#123f2a", "#ffe04a", "#ffffff", "FANS · WIRING · INVERTER"),
    ("व्यायामशाळा", "JAI BHAVANI GYM", "#8c1c13", "#ffffff", "#ffb703", "आखाडा · मल्लखांब"),
    ("सिटी हार्डवेअर", "CITY HARDWARE", "#37474f", "#ffffff", "#ffca28", "PAINT · PIPE · LOCKS"),
    ("कोकण मासळी", "KONKAN FISH HOUSE", "#0b4f6c", "#fdf6e3", "#f28c28", "सुरमई थाळी"),
    ("विद्या नगर महाविद्यालय", "VIDYA NAGAR COLLEGE", "#5a1f1a", "#fbeecb", "#e0a52e", "ESTD. 1932 · सा विद्या या विमुक्तये"),
    ("बस नियंत्रक", "BUS CONTROLLER", "#b7232a", "#ffffff", "#ffd23c", "मदत · HELP · INFORMATION"),
    ("सागर भेळ", "SAGAR BHEL", "#0b6e8f", "#fff7df", "#ffc928", "भेळ · पाणीपुरी · कुल्फी"),
    ("गिरणगाव मिल", "NAVJEEVAN MILLS", "#6b3426", "#f3e1bf", "#c98b45", "SPINNING · WEAVING · 1909"),
    ("कोळीवाडा", "KOLIWADA", "#0e5a7a", "#ffffff", "#ff9f1c", "आई एकविरा माता प्रसन्न"),
    ("कापड बाजार", "KAPAD BAZAAR", "#7a1048", "#ffe9b8", "#f1c04c", "घाऊक · WHOLESALE · RETAIL"),
    ("काच कंपाउंड", "NAVYUG TOWERS", "#1f2f38", "#e8f4f7", "#58c4dd", "OFFICES · FOOD COURT"),
    ("चाळ वाडी क्रीडा मंडळ", "WADI KABADDI MANDAL", "#f26a1b", "#1a1a1a", "#ffffff", "कबड्डी · SINCE 1951"),
]


def sign(i, s):
    mr, en, bg, fg, ac, tag = s
    im = Image.new("RGB", (W, H), bg)
    d = ImageDraw.Draw(im)
    style = i % 4
    if style == 0:
        d.rectangle((0, 0, W, 14), fill=ac); d.rectangle((0, H - 46, W, H), fill=ac)
        text(im, (W / 2, 138), mr, 118, fg); text(im, (W / 2, 190), en, 50, fg); text(im, (W / 2, 241), tag, 34, bg)
    elif style == 1:
        d.rectangle((10, 10, W - 11, H - 11), outline=ac, width=7)
        text(im, (W / 2, 128), mr, 112, fg); text(im, (W / 2, 184), en, 48, ac); text(im, (W / 2, 228), tag, 32, fg)
    elif style == 2:
        d.polygon([(0, 0), (250, 0), (190, H), (0, H)], fill=ac)
        text(im, (112, 168), mr[0] if mr[0] != "श" else "श्री", 150, bg)
        text(im, (620, 128), mr, 104, fg); text(im, (620, 186), en, 46, fg); text(im, (620, 232), tag, 32, ac)
    else:
        for x in range(0, W, 64):
            d.polygon([(x, 0), (x + 32, 0), (x + 16, 22)], fill=ac); d.polygon([(x, H), (x + 32, H), (x + 16, H - 22)], fill=ac)
        text(im, (W / 2, 126), en, 82, fg); text(im, (W / 2, 190), mr, 66, ac); text(im, (W / 2, 228), tag, 30, fg)
    rng = random.Random(i)
    grime = Image.new("L", (W, H))
    g = ImageDraw.Draw(grime)
    for _ in range(26):
        x = rng.randrange(W); ln = rng.randrange(30, 170)
        g.line((x, 0, x + rng.randrange(-3, 4), ln), fill=rng.randrange(30, 85), width=rng.randrange(2, 9))
    im.paste(Image.new("RGB", (W, H), "#3a2f24"), mask=grime.filter(ImageFilter.GaussianBlur(5)))
    return im


for page in range(2):
    atlas = Image.new("RGB", (2048, 2048), "#222")
    for k in range(16):
        i = page * 16 + k
        atlas.paste(sign(i % len(SIGNS), SIGNS[i % len(SIGNS)]), ((k % 2) * W, (k // 2) * H))
    atlas.save(OUT / f"sign_atlas_{'ab'[page]}.jpg", quality=92)


def sky(im, top, bottom):
    d = ImageDraw.Draw(im)
    a, b = [tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) for c in (top, bottom)]
    for y in range(im.height):
        t = y / im.height
        d.line((0, y, im.width, y), fill=tuple(int(a[k] + (b[k] - a[k]) * t) for k in range(3)))
    return d


def skyline(d, w, base, col, seed, lo=60, hi=300):
    r = random.Random(seed); x = 0
    while x < w:
        bw = r.randrange(30, 90); h = r.randrange(lo, hi)
        d.rectangle((x, base - h, x + bw, base), fill=col)
        x += bw + r.randrange(-4, 12)


def hoarding_film():
    im = Image.new("RGB", (1024, 512)); d = sky(im, "#f2542d", "#3b0f2b")
    d.ellipse((620, 60, 900, 340), fill="#ffd166"); skyline(d, 1024, 470, "#1a0a16", 4)
    d.rounded_rectangle((-40, 330, 720, 455), 26, fill="#7a1420"); d.rectangle((-40, 400, 720, 418), fill="#f0e2c0")
    for x in range(20, 700, 92):
        d.rounded_rectangle((x, 348, x + 60, 392), 6, fill="#ffe9a8")
    text(im, (330, 150), "लोकल नंबर ९", 118, "#fff3d0"); text(im, (330, 225), "LAST TRAIN. FIRST LOVE.", 50, "#ffd166")
    text(im, (512, 500), "IN CINEMAS THIS DIWALI · A FILM THAT DOES NOT EXIST", 30, "#e8c9b0")
    return im


def hoarding_cricket():
    im = Image.new("RGB", (1024, 512)); d = sky(im, "#0c2d6b", "#2b7de0")
    d.ellipse((-200, 360, 1224, 900), fill="#3d8f3d"); d.polygon([(430, 512), (600, 512), (560, 372), (470, 372)], fill="#d1b07a")
    for x in (498, 512, 526):
        d.rectangle((x, 320, x + 6, 385), fill="#f4e3bd")
    d.ellipse((800, 90, 930, 220), fill="#b11226"); d.arc((780, 70, 950, 240), 40, 130, fill="#ffe", width=6)
    text(im, (400, 130), "दादर प्रीमियर लीग", 104, "#ffffff"); text(im, (400, 205), "GULLY CRICKET · SEASON 5", 56, "#ffd23c")
    text(im, (400, 270), "ONE TIP ONE HAND OUT", 44, "#cfe3ff")
    return im


def hoarding_fm():
    im = Image.new("RGB", (1024, 512), "#ffcf00"); d = ImageDraw.Draw(im)
    for r in range(9):
        d.arc((720 - r * 55, 260 - r * 55, 720 + r * 55, 260 + r * 55), 150, 390, fill="#e4007c" if r % 2 else "#111", width=18)
    text(im, (330, 190), "मुंबई पल्स", 150, "#111111"); text(im, (330, 290), "90.9 FM", 120, "#e4007c"); text(im, (330, 400), "शहराची नाडी", 80, "#111111")
    return im


def hoarding_monsoon():
    im = Image.new("RGB", (1024, 512)); d = sky(im, "#24505c", "#0c2026"); r = random.Random(3)
    for _ in range(260):
        x, y = r.randrange(1024), r.randrange(512); d.line((x, y, x - 8, y + 36), fill="#7fb6c2", width=2)
    d.pieslice((590, 120, 930, 460), 180, 360, fill="#ffb703"); d.line((760, 290, 760, 430), fill="#f5f5f5", width=10)
    text(im, (310, 190), "छत्री घेतली का?", 88, "#ffffff"); text(im, (310, 270), "CHECK THE FORECAST", 50, "#ffb703"); text(im, (310, 420), "KAKA UMBRELLAS · 3 YEAR WARRANTY", 34, "#cfe6ea")
    return im


page = Image.new("RGB", (2048, 1024))
for k, fn in enumerate((hoarding_film, hoarding_cricket, hoarding_fm, hoarding_monsoon)):
    page.paste(fn(), ((k % 2) * 1024, (k // 2) * 512))
page.save(OUT / "sign_hoardings.jpg", quality=92)

# number plates, bus boards, stall fascias and posters: 4 x 4 cells of 512 x 256
BITS = [("MH 01 DP 1047", "#f4c20d", "#111"), ("MH 01 AA 2207", "#f4c20d", "#111"), ("MH 01 ZX 0909", "#f5f5f0", "#111"), ("MH 47 K 3141", "#f5f5f0", "#111"),
        ("१६९  दादर", "#111", "#ffb000"), ("C-33 MATUNGA", "#111", "#ffb000"), ("वडापाव ₹20", "#c8201c", "#fff3d6"), ("कटिंग ₹12", "#1d5c3a", "#fdf4da"),
        ("हॉर्न नॉट ओके", "#1565c0", "#fff"), ("आमचा नेता", "#ff6f00", "#fff"), ("TO LET 1 RK", "#fff", "#b71c1c"), ("गणित · MATHS", "#fff59d", "#1a237e"),
        ("दादर DADAR", "#fdd835", "#111"), ("तिकीट TICKETS", "#0d47a1", "#fff"), ("SCHOOL BUS", "#fdd835", "#111"), ("थुंकू नये", "#fff", "#c62828")]
im = Image.new("RGB", (2048, 1024))
for k, (t, bg, fg) in enumerate(BITS):
    c = Image.new("RGB", (512, 256), bg); d = ImageDraw.Draw(c); d.rectangle((8, 8, 503, 247), outline=fg, width=6)
    size = 110
    while size > 40 and len(t) * size * .56 > 470:
        size -= 4
    text(c, (256, 128 + size * .36), t, size, fg)
    im.paste(c, ((k % 4) * 512, (k // 4) * 256))
im.save(OUT / "sign_bits.jpg", quality=92)
print("signs written")

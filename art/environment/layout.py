"""The city plan, in Godot metres (x east, z south). Single source for Blender streets and the Godot scene.

python3 layout.py  ->  game/world/city_layout.json   (stops with an error if buildings overlap, block a road or bury a footpath)
"""
import json
import math
import os
import random

R = random.Random(1966)
XS, ZS = (-205, -75, 0, 88), (-215, -80, 0, 80, 215)     # road centre lines: coast road, Maidan Rd, Gokhale Marg, Station side
HALF_X, HALF_Z = {-205: 5, -75: 4, 0: 7, 88: 4}, {-215: 4, -80: 4, 0: 5, 80: 4, 215: 4}  # half widths
CORE_X, CORE_Z = (-75, 0, 88), (-80, 0, 80)               # the original neighbourhood; the signal learner practises here
PATH = 3.0                                                # footpath width
KERB = .16
EDGE = (-222, -292, 160, 292)                             # everything paved fits inside
BEACH = (-246, -222)                                      # sand runs from the promenade down to the water

# blocks: name -> kerb line rectangle (x0, z0, x1, z1). Walkable blocks first, then the rim.
BLOCKS = {"nw": (-71, -76, -7, -5), "ne": (7, -76, 84, -5), "sw": (-71, 5, -7, 76), "se": (7, 5, 84, 76),
          "koliwada": (-200, -211, -79, -84), "seaface": (-200, -76, -79, -5), "bazaar": (-200, 5, -79, 76), "wadi": (-200, 84, -79, 211),
          "campus": (-71, -211, -7, -84), "garden": (7, -211, 84, -84), "mill": (-71, 84, -7, 211), "office": (7, 84, 84, 211)}
RIM = {"promenade": (-222, -292, -210, 292), "east": (92, -292, 160, 292), "north": (-210, -292, 92, -219), "south": (-210, 219, 92, 292)}
DISTRICTS = {  # name shown on entering, Marathi name, one-line character, blocks
    "dadar": ["Dadar", "दादर", "Trains, chai, opinions", ["nw", "ne", "sw", "se"]],
    "koliwada": ["Koliwada", "कोळीवाडा", "Boats, nets and the first Mumbaikars", ["koliwada"]],
    "seaface": ["Sagar Face", "सागर फेस", "Curved balconies and a free sunset", ["seaface"]],
    "bazaar": ["Kapad Bazaar", "कापड बाजार", "Forty shades of red, all 'last price'", ["bazaar"]],
    "wadi": ["Chawl Wadi", "चाळ वाडी", "Twelve chawls, one kabaddi court", ["wadi"]],
    "campus": ["Vidya Nagar", "विद्या नगर", "Lectures, canteen, attendance", ["campus"]],
    "garden": ["Baug Circle", "बाग सर्कल", "Filter coffee under old trees", ["garden"]],
    "mill": ["Girangaon", "गिरणगाव", "The mills stopped. The stories did not", ["mill"]],
    "office": ["Glass Compound", "काच कंपाउंड", "Where the mill land went", ["office"]]}

S, N, E, W = 0, 180, 90, -90  # rotation so that the front looks south, north, east, west
SIZE = {"chawl": (24, 10), "deco": (18, 14), "society": (20, 15), "tower": (26, 21), "irani": (16, 16), "shoprow": (20, 5), "walkup": (9, 11), "station": (34, 9), "temple": (7.4, 9.4),
        "college": (48, 14), "mill": (44, 34), "chimney": (5, 5), "office": (26, 24), "koli": (7, 7.5), "stand": (14, 4.2)}


def rect(b):
    """Footprint on the ground: x0, z0, x1, z1."""
    k, x, z, r = b
    w, d = SIZE[k]
    return {S: (x - w / 2, z - d, x + w / 2, z), N: (x - w / 2, z, x + w / 2, z + d), E: (x - d, z - w / 2, x, z + w / 2), W: (x, z - w / 2, x + d, z + w / 2)}[r]


def clash(a, b, gap=0.0):
    return a[0] < b[2] + gap and b[0] < a[2] + gap and a[1] < b[3] + gap and b[1] < a[3] + gap


BUILDINGS = [
    # ---- Dadar: north-east, north-west, south-east blocks
    ("irani", 18.5, -8, S), ("walkup", 31.4, -8, S), ("chawl", 48.6, -8, S), ("deco", 72.6, -8, S),
    ("deco", 10.5, -33.6, W), ("walkup", 10.5, -47.4, W), ("society", 10.5, -62.2, W), ("tower", 50, -40, S), ("shoprow", 45, -73, N), ("walkup", 60, -73, N), ("society", 81, -62, E), ("shoprow", 81, -37, E),
    ("deco", -10.5, -17.4, E), ("chawl", -10.5, -39.6, E), ("society", -10.5, -63, E), ("chawl", -39, -8, S), ("walkup", -55.6, -8, S), ("walkup", -64.9, -8, S),
    ("chawl", -68, -38, W), ("shoprow", -68, -62, W), ("society", -44, -73, N),
    ("walkup", 15.2, 8, N), ("shoprow", 31, 8, N), ("shoprow", 52, 8, N), ("deco", 72.4, 8, N), ("society", 10.5, 30.6, W), ("chawl", 10.5, 54.0, W),
    ("temple", 46, 63, S), ("chawl", 68, 73, S), ("deco", 81, 40, E),
    # ---- Vidya Nagar: the college, its quad, a canteen
    ("college", -39, -165, S), ("deco", -60.2, -87, S), ("walkup", -14, -87, S), ("walkup", -10.5, -104, E), ("deco", -10.5, -121, E), ("chawl", -10.5, -197, E), ("shoprow", -64, -122, E), ("society", -68, -150, W),
    ("chawl", -68, -197, W), ("society", -40, -208, N),
    # ---- Baug Circle
    ("irani", 17, -87, S), ("society", 36, -87, S), ("walkup", 51, -87, S), ("deco", 66, -87, S), ("walkup", 10.5, -112, W), ("deco", 10.5, -128, W), ("walkup", 10.5, -146, W), ("deco", 10.5, -163, W), ("society", 10.5, -183, W),
    ("deco", 30, -208, N), ("walkup", 46, -208, N), ("deco", 60, -208, N), ("shoprow", 81, -112, E), ("deco", 81, -133, E), ("walkup", 81, -148, E), ("deco", 81, -164, E), ("walkup", 81, -200, E),
    # ---- Koliwada edges (the lanes are filled below)
    ("chawl", -82, -105, E), ("shoprow", -82, -132, E), ("chawl", -82, -160, E), ("walkup", -82, -180, E), ("deco", -82, -198, E), ("society", -106, -87, S), ("chawl", -140, -87, S), ("shoprow", -168, -87, S),
    # ---- Sagar Face
    ("deco", -197, -64.5, W), ("deco", -197, -45.5, W), ("deco", -197, -26.5, W), ("walkup", -197, -12.3, W), ("society", -82, -64.2, E), ("deco", -82, -44.9, E), ("chawl", -82, -22, E),
    ("deco", -170, -8, S), ("society", -148, -8, S), ("deco", -127, -8, S), ("walkup", -111, -8, S), ("society", -165, -73, N), ("deco", -143, -73, N), ("society", -121, -73, N),
    # ---- Kapad Bazaar: three covered lanes
    ("shoprow", -82, 16, E), ("society", -82, 37, E), ("deco", -82, 56.2, E), ("walkup", -82, 69.9, E), ("chawl", -182, 8, N), ("chawl", -154, 8, N), ("shoprow", -129, 8, N), ("shoprow", -107, 8, N),
    ("society", -184, 73, S), ("deco", -162, 73, S), ("chawl", -138, 73, S), ("society", -113, 73, S)] + [
    (k, x, z, r) for x in (-180, -159, -138, -117) for k, z, r in (("shoprow", 31, S), ("shoprow", 36, N), ("shoprow", 46, S), ("shoprow", 51, N)) if not (k == "shoprow" and x < -170 and z in (51,))] + [
    # ---- Chawl Wadi: chawls round a court
    ("chawl", -182, 98, S), ("chawl", -156, 98, S), ("chawl", -130, 98, S), ("society", -106, 87, N), ("deco", -82, 118, E), ("chawl", -82, 142, E), ("chawl", -82, 170, E), ("society", -82, 197, E),
    ("chawl", -186, 122, E), ("chawl", -186, 148, E), ("chawl", -186, 174, E), ("chawl", -178, 197, N), ("chawl", -152, 197, N), ("chawl", -126, 197, N), ("shoprow", -142, 118, S), ("stand", -142, 141.5, S), ("stand", -142, 158.5, N), ("temple", -108, 182, S),
    # ---- Girangaon
    ("mill", -24, 157, E), ("chimney", -18, 187, S), ("deco", -60.2, 87, N), ("society", -41, 87, N), ("walkup", -14, 87, N), ("shoprow", -10.5, 112, E), ("chawl", -68, 120, W), ("chawl", -68, 195, W), ("society", -35, 208, S), ("walkup", -14, 208, S),
    # ---- Glass Compound
    ("society", 19.2, 87, N), ("deco", 38.5, 87, N), ("walkup", 52.2, 87, N), ("society", 68, 87, N), ("office", 14, 136, W), ("office", 77, 174, E), ("tower", 31, 184, S), ("deco", 81, 122, E), ("deco", 30, 208, S), ("society", 62, 208, S)]

# east side of the station road, backing on to the railway
BUILDINGS += [("walkup", 95, -70, W), ("society", 95, -54, W), ("shoprow", 95, -32, W), ("station", 96, 0, W), ("shoprow", 95, 32, W), ("deco", 95, 53, W), ("walkup", 95, 68, W)]
for s in (-1, 1):
    for k, z in (("chawl", 100), ("walkup", 119), ("shoprow", 136), ("chawl", 160), ("walkup", 178), ("chawl", 197)):
        BUILDINGS.append((k, 95, s * z, W))
# the rim: what you see at the end of every road
for face, z in ((S, -222), (N, 222)):
    x = -196
    while x < 84:
        k = R.choice(("chawl", "society", "deco", "walkup", "society", "deco"))
        w = SIZE[k][0]
        BUILDINGS.append((k, round(x + w / 2, 1), z, face))
        x += w + R.choice((.8, 1.2, 4.0))
    for k in range(6):
        BUILDINGS.append((("tower", "office", "tower")[k % 3], -170 + k * 46 + R.randint(-6, 6), z + (30 if z > 0 else -30), face))
for z in range(-250, 260, 38):  # beyond the tracks
    BUILDINGS.append((R.choice(("tower", "society", "society", "tower", "chawl")), 138, z, W))
# Koliwada: small houses shoulder to shoulder, with a drying yard in the middle
YARD = (-168, -176, -138, -150)
ALLEY = (-130, -114, -112, -84)
for lane in (-198, -177.5, -157, -136.5, -116):  # five lanes, houses facing each other across four metres
    for x in (-193.5, -185.9, -175.5, -167.9, -160.3, -152.7, -142.3, -134.7, -127.1, -119.5, -109, -101.4):
        for b in (("koli", x, lane - 2.2, S), ("koli", x, lane + 2.2, N)):
            q = rect(b)
            if not clash(q, YARD, .5) and not clash(q, ALLEY) and q[1] > -209 and not any(clash(q, rect(o), .4) for o in BUILDINGS) and R.random() < .95:
                BUILDINGS.append(b)

DARK = (26, -190, 84, -84)  # Baug Circle's inner lane and back road, where the municipal lamps have been dead since June
LAMPS, dead = [], []


def lamp(x, z, r):
    if any(clash((x - .4, z - .4, x + .4, z + .4), rect(b)) for b in BUILDINGS):
        return
    (dead if DARK[0] < x < DARK[2] + 2 and DARK[1] < z < DARK[3] - 1 else LAMPS).append((x, z, r))


for z in range(-204, 209, 17):
    if min(abs(z - c) for c in ZS) > 9:
        lamp(-7.7, z, E), lamp(7.7, z + 6 if min(abs(z + 6 - c) for c in ZS) > 7 else z - 3, W)
for x in list(range(-192, -84, 18)) + list(range(-64, -10, 18)) + list(range(17, 82, 16)):
    lamp(x, -5.7, S), lamp(x + 7, 5.7, N)
for z in range(-200, 212, 26):
    if min(abs(z - c) for c in ZS) > 8:
        lamp(-71.7, z, W), lamp(84.7 if z > -84 else 83.3, z + (8 if min(abs(z + 8 - c) for c in ZS) > 6 else 2), E)
for z in range(-206, 212, 22):  # the promenade
    lamp(-211.5, z, E)
for z0 in (-211, -76.7, 84.7, 211):
    for x in range(-188, 84, 30):
        if min(abs(x - c) for c in XS) > 10:
            lamp(x, z0, N if z0 in (-211, -76.7) else S)
for x, z, r in ((-110, 33.5, E), (-148.5, 33.5, E), (-110, 48.5, E), (-148.5, 48.5, E), (-153, -153, E), (-113, -138.4, E), (-182, -134.5, E), (-147.5, -118, E), (-180, -179, E), (-30, -135, S), (-46, -112, S), (-130, 150, W), (-154, 150, E), (-112, 150, E), (52, 136, S), (46, 160, S), (-140, -40, S)):
    lamp(x, z, r)
for x, z, r in ((28, -120, S), (45, -126, S), (66, -140, W), (66, -166, W), (45, -172, N), (27, -150, E)):
    lamp(x, z, r)

TREES = [("rain", -24, 14), ("rain", -52, 13.5), ("rain", -66, 34), ("rain", -66, 60), ("rain", -38, 70.5), ("rain", -12.5, 66), ("gulmohar", -12.5, 40), ("palm", -14, 16), ("palm", -60, 71),
         ("gulmohar", -33, -38), ("rain", -46, -48), ("palm", -28, -54), ("gulmohar", 30, -30), ("rain", 34, -58), ("palm", 68, -30), ("gulmohar", 62, 44), ("rain", 36, 60), ("palm", 57, 66),
         ("rain", 32, 46), ("gulmohar", -8.6, -28), ("gulmohar", 8.8, 22), ("rain", -8.7, 6.8 + 22), ("gulmohar", 8.7, -55), ("gulmohar", -72.3, 20), ("rain", 93.7, 18), ("gulmohar", 93.4, -18),
         ("palm", 93.6, 12), ("palm", -66.5, -20), ("palm", 24, -24),
         # campus quad
         ("rain", -46, -150), ("rain", -22, -148), ("gulmohar", -48, -128), ("rain", -28, -120), ("gulmohar", -38, -108), ("palm", -50, -108), ("rain", -24, -186),
         # sea face garden and bazaar edges
         ("palm", -158, -42), ("palm", -146, -50), ("gulmohar", -134, -38), ("palm", -122, -46), ("rain", -110, -40), ("gulmohar", -104, 46), ("rain", -101, 24),
         # chawl wadi, mill, glass compound
         ("rain", -118, 130), ("rain", -166, 132), ("gulmohar", -168, 168), ("rain", -120, 168), ("gulmohar", -48, 186), ("rain", -46, 120), ("palm", 46, 122), ("palm", 46, 134), ("palm", 46, 146), ("gulmohar", 58, 140), ("rain", 50, 190), ("palm", 60, 118),
         ("palm", -140, -160), ("gulmohar", -104, -186)]
TREES += [("rain" if k % 3 else "gulmohar", round(45 + 16.5 * math.cos(k * math.tau / 9), 1), round(-148 + 16.5 * math.sin(k * math.tau / 9), 1)) for k in range(9)]
TREES += [("palm", -212.6, z) for z in range(-196, 206, 24)]
for x, zs in ((-8.7, range(-200, 210, 31)), (8.8, range(-190, 206, 34)), (-72.3, range(-196, 206, 37)), (-199, range(-190, 206, 41))):
    for z in zs:
        if min(abs(z - c) for c in ZS) > 12 and abs(z) > 84:
            TREES.append((R.choice(("rain", "gulmohar")), x, z))
TREES = [t for t in TREES if not any(clash((t[1] - .5, t[2] - .5, t[1] + .5, t[2] + .5), rect(b)) for b in BUILDINGS)]

CARTS = ("fruit_cart", "veg_cart", "veg_cart", "fruit_cart", "cloth_cart")
PROPS = [  # name, x, z, rotation
    ("chai_stall", -13.5, 6.9, N), ("vadapav_stall", 10.2, -6.6, S), ("bus_shelter", -9.0, 12, E), ("bus_shelter", 9.0, -20, W),
    ("flower_stall", 40.5, 66.5, 60), ("flower_stall", 51.8, 66.2, -50), ("katta", -28, 8.9, N), ("katta", -40, 8.9, N), ("katta", -56, 8.9, N), ("katta", -12.2, 30, W), ("katta", -12.2, 52, W), ("katta", -67, 46, E),
    ("bin_set", -18.5, 6.6, N), ("bin_set", 25.8, -6.6, S), ("bin_set", 64, 6.6, N), ("bin_set", -72.3, -24, W),
    ("barricade", 12, 3.9, 8), ("barricade", 14.2, 4.0, -5),
    ("tulsi", -38, -33, S), ("handpump", -30, -27, S), ("utility", 8.6, -14.5, W), ("utility", -8.6, 60, E), ("utility", -62, -6.4, S),
    ("goalpost", -59, 64, E), ("goalpost", -29.5, 64, W), ("kabaddi_court", -24, 62, S), ("cricket_pitch", -40, 36, S),
    ("postbox", 12.4, -6.4, S), ("postbox", 79, 6.5, N),
    # Vidya Nagar
    ("bus_shelter", -9.0, -141, E), ("booth", -9.0, -93.6, E), ("gate", -35, -86, S), ("katta", -34, -133, S), ("katta", -44, -138, E), ("katta", -24, -138, W), ("bin_set", -52, -116, E), ("postbox", -20, -86, S),
    # Baug Circle
    ("bandstand", 45, -148, S), ("katta", 45, -136, S), ("katta", 33.5, -148, W), ("katta", 56.5, -148, E), ("flower_stall", 27.5, -110, 90), ("flower_stall", 27.5, -116, 80), ("tulsi", 45, -162, S), ("bus_shelter", 9.0, -158, W),
    # Koliwada
    ("fish_rack", -160, -158, 0), ("fish_rack", -153, -158, 0), ("fish_rack", -146, -158, 0), ("fish_rack", -160, -169, 0), ("fish_rack", -146, -169, 0), ("net_heap", -152, -168, 20), ("net_heap", -166, -163, 70), ("handpump", -141, -152, S),
    # the shore
    ("boat", -229, -190, 80), ("boat", -231, -174, 95), ("boat", -228, -158, 86), ("boat", -232, -139, 100), ("boat", -229, -118, 78), ("net_heap", -225, -182, 10), ("net_heap", -226, -150, 50),
    ("bhel_cart", -213.4, -62, 90), ("bhel_cart", -213.4, -38, 90), ("bhel_cart", -213.4, -16, 90), ("bhel_cart", -213.4, 26, 90), ("bus_shelter", -198.2, 30, W),
    # Chawl Wadi
    ("kabaddi_court", -142, 150, S), ("handpump", -118, 148, S), ("tulsi", -116, 180, S), ("katta", -166, 150, W), ("bin_set", -100, 128, E),
    # Girangaon and the Glass Compound
    ("bus_shelter", -9.0, 130, E), ("barricade", -20, 130, 90), ("bus_shelter", 9.0, 168, W), ("katta", 50, 128, S), ("katta", 50, 152, N), ("katta", 62, 146, W), ("bin_set", 42, 120, S), ("postbox", 12, 118, W)]
PROPS += [(R.choice(CARTS), 33 + i * 7.2, z, R.choice((0, 180)) + R.uniform(-9, 9)) for z in (24, 31, 38, 46) for i in range(5)]
PROPS += [("fruit_cart", 22, 6.5, N), ("fruit_cart", 58, -6.5, S), ("veg_cart", -50, -6.5, S), ("fruit_cart", 93.6, -9, W), ("cloth_cart", 93.6, 9.5, W), ("veg_cart", 70, 6.5, N)]
PROPS += [("canopy", x, z, 0) for x in (-180, -159, -138, -117) for z in (33.5, 48.5) if not (x < -170 and z > 40)]
PROPS += [("cloth_cart", x, z + R.uniform(-.5, .5), R.choice((0, 180))) for x, z in ((-169.5, 33.5), (-148.5, 33.5), (-127.5, 33.5), (-127.5, 48.5), (-106, 40), (-104, 33))]
PROPS += [("veg_cart", 27.5, -104, 90), ("fruit_cart", 72, -105, 10), ("fruit_cart", -12, 127, 90), ("veg_cart", -95, -130, 85), ("fruit_cart", 40, 110, 0), ("cloth_cart", -100, 136, 90), ("veg_cart", -118, 112, 0)]
PROPS += [("tetrapods", -247.5, z, (z * 37) % 360) for z in range(-100, 290, 13)]

PARKED = [("scooter", -7.9, -11, E), ("scooter", -8.0, -12.2, E), ("motorbike", -8.0, -13.4, E), ("scooter", 35, -6.4, 10), ("scooter", 36.1, -6.4, 4), ("motorbike", 37.3, -6.4, 0), ("motorbike", 45, 6.3, 176),
          ("scooter", 46.2, 6.3, 184), ("car_hatch", -70.2, -15, 0), ("car_hatch", 5.8, -36, 180), ("taxi", 5.8, -43, 180), ("car_sedan", 5.8, 40, 180), ("car_hatch", -5.8, 47, 0), ("taxi", 85.6, -14, 0), ("taxi", 85.6, -20, 0),
          ("auto", 85.7, 12, 180), ("auto", 85.7, 15.5, 180), ("auto", 85.7, 19, 180), ("auto", -5.6, 17, 0), ("car_sedan", 22, -33, 90), ("car_hatch", 22, -37, 90), ("bicycle", -20.5, 6.6, 85), ("bicycle", 94, 6.5, 0), ("scooter", -58.5, -6.4, 0),
          ("auto", -5.7, -147, 0), ("auto", -5.7, -151, 0), ("scooter", -30, -101, 90), ("scooter", -30, -102.2, 90), ("bicycle", -32, -101, 80), ("motorbike", -30, -103.4, 90), ("taxi", 5.8, -120, 180), ("car_hatch", 5.8, -170, 180),
          ("scooter", -201.6, -40, 0), ("car_sedan", -201.5, -52, 0), ("taxi", -201.5, 40, 0), ("auto", -201.6, 47, 0), ("auto", -201.6, 51, 0), ("motorbike", -123, 132, 40), ("scooter", -122, 134, 30), ("bus", -5.2, 190, 0), ("car_sedan", 46, 112, 90), ("car_sedan", 46, 115, 90), ("car_hatch", 52, 112, 90), ("taxi", 5.8, 150, 180)]
TREES = [t for t in TREES if not any(p[0] in ("bus_shelter", "booth", "gate", "bhel_cart", "chai_stall", "vadapav_stall") and abs(p[1] - t[1]) < 3.4 and abs(p[2] - t[2]) < 5.0 for p in PROPS)]


def lanes():
    """Directed lane segments between junctions, keeping left. Node id = 'x,z' of the junction. Core lanes come first."""
    out = []
    for i, x in enumerate(XS):
        for j in range(len(ZS) - 1):
            off = 3.4 if x == 0 else (2.5 if x == -205 else 1.9)
            a, b = f"{x},{ZS[j]}", f"{x},{ZS[j + 1]}"
            z0, z1 = ZS[j] + HALF_Z[ZS[j]] + 4.5, ZS[j + 1] - HALF_Z[ZS[j + 1]] - 4.5
            core = x in CORE_X and ZS[j] in CORE_Z and ZS[j + 1] in CORE_Z
            out.append(dict(a=a, b=b, p=[[x + off, z0], [x + off, z1]], core=core))  # southbound keeps to the east side
            out.append(dict(a=b, b=a, p=[[x - off, z1], [x - off, z0]], core=core))
    for j, z in enumerate(ZS):
        for i in range(len(XS) - 1):
            off = 2.4 if z == 0 else 1.9
            a, b = f"{XS[i]},{z}", f"{XS[i + 1]},{z}"
            x0, x1 = XS[i] + HALF_X[XS[i]] + 4.5, XS[i + 1] - HALF_X[XS[i + 1]] - 4.5
            core = z in CORE_Z and XS[i] in CORE_X
            out.append(dict(a=a, b=b, p=[[x0, z - off], [x1, z - off]], core=core))  # eastbound keeps to the north side
            out.append(dict(a=b, b=a, p=[[x1, z + off], [x0, z + off]], core=core))
    return sorted(out, key=lambda l: not l["core"])


INSIDE = {  # block: (points of an inner loop, links from the loop to the street footpath)
    "sw": ([(-30, 11), (-44, 11), (-58, 14), (-64, 40), (-60, 56), (-44, 68), (-18, 70), (-15, 50), (-15, 28)], [(-30, 6.4), (-69.6, 40), (-44, 74.6), (-8.4, 50)]),
    "se": ([(30, 20), (30, 27.5), (45, 27.5), (61, 27.5), (61, 34.5), (45, 34.5), (30, 34.5), (30, 42), (45, 42), (61, 42), (55, 50), (53, 65), (46, 66.5), (39, 65), (36, 52)], [(41.5, 6.4), (46, 74.6), (82.6, 56), (8.4, 42)]),
    "nw": ([(-30, -24), (-42, -24), (-52, -30), (-46, -42), (-32, -46), (-28, -34)], [(-25.2, -6.4), (-8.4, -52), (-69.6, -51.5)]),
    "campus": ([(-35, -100), (-40, -114), (-52, -128), (-50, -145), (-39, -160), (-26, -145), (-22, -136), (-27, -114)], [(-35, -85.4), (-8.4, -137)]),
    "garden": ([(27, -107), (45, -107), (62, -112), (64, -132), (64.5, -150), (62, -168), (45, -172), (28, -168), (27, -136), (27, -120)], [(27, -85.4), (82.6, -123), (8.4, -137), (82.6, -178)]),
    "koliwada": ([(-114.2, -116), (-147.5, -116), (-180.7, -116), (-180.7, -136.5), (-180.7, -157), (-164, -154), (-153, -164), (-147.5, -177.5), (-114.2, -177.5), (-114.2, -157), (-114.2, -136.5)], [(-80.4, -119.5), (-198.6, -157), (-122, -85.4)]),
    "seaface": ([(-158, -36), (-140, -32), (-120, -36), (-104, -30), (-106, -52), (-130, -54), (-158, -54)], [(-99, -6.4), (-80.4, -56), (-198.6, -36), (-154, -74.6)]),
    "bazaar": ([(-103, 24), (-103, 33.5), (-127.5, 33.5), (-148.5, 33.5), (-169.5, 33.5), (-193, 33.5), (-193, 50), (-172, 54), (-169.5, 48.5), (-148.5, 48.5), (-127.5, 48.5), (-103, 48.5)], [(-94.6, 6.4), (-198.6, 40), (-80.4, 48)]),
    "wadi": ([(-118, 106), (-106, 130), (-108, 150), (-112, 166), (-142, 172), (-170, 166), (-172, 150), (-172, 128), (-142, 127), (-128, 108)], [(-118, 85.4), (-80.4, 156), (-198.6, 162), (-112, 209.6)]),
    "mill": ([(-20, 127), (-40, 127), (-62, 140), (-62, 178), (-40, 182), (-20, 178), (-18, 150)], [(-8.4, 127), (-69.6, 136), (-22, 85.4)]),
    "office": ([(46, 108), (46, 128), (46, 152), (48, 188), (50, 157), (62, 150), (62, 132), (60, 110)], [(59, 85.4), (8.4, 156), (82.6, 144), (48, 209.6)])}


def walks():
    """Footpath graph: nodes every ~12 m round each block, crossings at junctions, plus interior paths."""
    nodes, edges, rings = [], [], {}

    def add(x, z, tag=""):
        nodes.append([round(x, 2), round(z, 2), tag])
        return len(nodes) - 1
    inset = 1.35

    def loop(x0, z0, x1, z1, tag):
        ring = []
        for (ax, az), (bx, bz) in (((x0, z0), (x1, z0)), ((x1, z0), (x1, z1)), ((x1, z1), (x0, z1)), ((x0, z1), (x0, z0))):
            n = max(1, round(math.hypot(bx - ax, bz - az) / 12))
            ring += [add(ax + (bx - ax) * k / n, az + (bz - az) * k / n, tag) for k in range(n)]
        edges.extend([a, b, 0] for a, b in zip(ring, ring[1:] + ring[:1]))
        return ring
    for name, (x0, z0, x1, z1) in BLOCKS.items():
        rings[name] = loop(x0 + inset, z0 + inset, x1 - inset, z1 - inset, name)
    outer = loop(-210 - inset, -219 - inset, 92 + inset, 219 + inset, "outer")
    near = lambda x, z, pool: min(pool, key=lambda i: math.hypot(nodes[i][0] - x, nodes[i][1] - z))
    everyone = [i for r in rings.values() for i in r] + outer
    owner = {i: b for b, r in rings.items() for i in r}
    seen = set()

    def cross(i, j, kind):
        if (min(i, j), max(i, j)) not in seen:
            seen.add((min(i, j), max(i, j)))
            edges.append([i, j, kind])
    for x in XS:  # four corners of every junction
        for z in ZS:
            hx, hz = HALF_X[x] + inset, HALF_Z[z] + inset
            c = [near(x + sx * hx, z + sz * hz, everyone) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            for a, b in zip(c, c[1:] + c[:1]):
                if a != b and owner.get(a, "o") != owner.get(b, "o") and math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]) < 18:
                    cross(a, b, 1 if (x, z) == (0, 0) else 2)
    for b, ring in rings.items():  # quiet crossings in mid-block, not over the divided main road
        for i in ring:
            x, z = nodes[i][:2]
            j = near(x, z, [k for k in everyone if owner.get(k) != b])
            if math.hypot(nodes[j][0] - x, nodes[j][1] - z) < 13.2 and R.random() < .30:
                cross(i, j, 2)
    for block, (pts, links) in INSIDE.items():
        ids = [add(x, z, "in_" + block) for x, z in pts]
        edges += [[a, b, 0] for a, b in zip(ids, ids[1:])]
        edges.append([ids[-1], ids[0], 0])
        for x, z in links:
            edges.append([near(x, z, rings[block]), near(x, z, ids), 0])
    return nodes, edges


SPOTS = {  # where the first missions happen
    "home": [-41, 1.0, -24], "chai": [-13.5, .16, 8.9], "vadapav": [10.2, .16, -4.6], "signal": [-9.5, .16, -7.5], "station": [93, .16, 0], "maidan": [-40, .16, 36], "kabaddi": [-24, .16, 62],
    "temple": [46, .16, 70], "market": [45, .16, 34], "dabba_start": [92.9, .16, 5], "cafe": [12.0, .16, -5.9], "courtyard": [-38, .16, -30], "driving_school": [61, .16, 6.4]}

PLACES = {  # id: name, x, z, yaw people face, spread of standing room. Lives, stories and the map all use these.
    "chawl_steps": ["Shanti Chawl", -30, -6.3, 0, 2.0], "courtyard": ["Chawl courtyard", -38, -30, 40, 2.6], "society_gate": ["Saraswati Society", -44, -74.6, 180, 2.0], "chai": ["Raju's chai stall", -15.4, 9.2, 100, 1.5],
    "chai_counter": ["Raju's chai stall", -13.5, 7.75, 180, .0], "kirana": ["Shree Ganesh Kirana", 38.1, -6.5, 0, 1.2], "kirana_counter": ["Shree Ganesh Kirana", 38.4, -9.0, 0, .0], "vadapav": ["Anand Vada Pav", 9.2, -4.6, 180, 1.4],
    "signal": ["Main signal", -8.6, -7.2, 45, .0], "station": ["Dadar station", 93.4, 3, -90, 2.4], "bus_dadar": ["Dadar bus stop", -8.8, 12, 90, 1.2], "maidan": ["The maidan", -43.2, 26.8, 0, 2.2], "nets": ["Cricket nets", -36.8, 48, 170, 1.2],
    "mat": ["Maidan kabaddi mat", -24, 69, 180, 2.4], "katta": ["The katta", -28.6, 8.86, 180, .0], "katta2": ["The katta", -40.6, 8.86, 180, .0], "market": ["Bhaji market", 43.4, 29.2, 20, 1.6], "temple": ["Ganesh mandir", 43.4, 72.6, 160, 1.6],
    "bike_corner": ["Ronnie's bike", 34, -5.6, 10, .6], "dabba": ["Dabba sorting, station gate", 92.4, 5.6, -90, 1.2], "irani": ["Cafe Bahman", 12.2, -6.8, 45, 1.0], "bookshop": ["Dadar Book Depot", 72.6, -6.4, 0, 1.4],
    "campus_gate": ["College gate", -35, -88.5, 0, 2.0], "quad": ["College quad", -33, -131.6, 0, 2.2], "lecture": ["Lecture hall", -39, -163.6, 0, 1.6], "canteen": ["College canteen", -62.6, -122, 90, 2.2], "bus_campus": ["Vidya Nagar bus stop", -8.8, -141, 90, 1.4], "booth": ["Bus controller's booth", -7.9, -93.6, 90, .6],
    "xerox": ["Xerox, campus gate", -14, -85.7, 0, .8], "garden": ["Baug Circle garden", 45, -134.6, 0, 2.0], "udupi": ["Udupi Garden", 8.8, -112, -90, 1.2], "bandstand": ["Bandstand", 45, -144, 180, 1.8], "meera_home": ["Meera's building", 60, -85.6, 0, .6],
    "fish_yard": ["Fish-drying yard", -153, -163, 30, 2.4], "koli_lane": ["Koliwada lane", -146, -117, 90, 1.2], "boats": ["The boats", -224, -165, -90, 2.4], "promenade": ["Sagar Face promenade", -213.2, -28, -90, 2.2], "bhel": ["Bhel carts", -211.8, -38, -90, 1.2],
    "bus_sea": ["Sagar Face bus stop", -199, 30, -90, 1.2], "cloth_lane": ["Cloth lane", -148.5, 33.5, 90, 1.6], "wholesaler": ["Wholesale depot", -127.5, 48.5, 90, 1.2], "court": ["Wadi kabaddi court", -133, 150, -90, 1.6], "gym": ["Jai Bhavani Gym", -142, 119.4, 0, 1.6],
    "mill_gate": ["Mill gate", -9, 127, 90, 1.6], "mill_yard": ["Mill yard", -20, 150, 90, 1.8], "bus_mill": ["Girangaon bus stop", -8.8, 130, 90, 1.2], "plaza": ["Office plaza", 48, 140, 90, 2.4], "office": ["Kabir's office", 12.4, 136, -90, 1.0], "khadda": ["Khadda Chowk", -69.6, -6.4, 45, 1.2]}
STOPS = {"dadar": "bus_dadar", "campus": "bus_campus", "seaface": "bus_sea", "mill": "bus_mill"}  # bus network, in order
FLOOD = [-75, 0, 26]  # Khadda Chowk: the lowest junction. Water collects here first


def check(nodes):
    rs = [(b, rect(b)) for b in BUILDINGS]
    bad = [f"{a} overlaps {b}" for i, (a, ra) in enumerate(rs) for b, rb in rs[i + 1:] if clash(ra, rb, -.15)]
    for b, r in rs:
        for x in XS:
            if clash(r, (x - HALF_X[x], ZS[0], x + HALF_X[x], ZS[-1])):
                bad.append(f"{b} stands in the road x={x}")
        for z in ZS:
            if clash(r, (XS[0], z - HALF_Z[z], XS[-1], z + HALF_Z[z])):
                bad.append(f"{b} stands in the road z={z}")
    for x, z, tag in nodes:
        bad += [f"footpath node {x},{z} {tag} is inside {b}" for b, r in rs if b[0] != "station" and clash((x - .2, z - .2, x + .2, z + .2), r)]
    for k, p in PLACES.items():
        bad += [f"place {k} is inside {b}" for b, r in rs if k not in ("kirana_counter", "irani") and clash((p[1] - .2, p[2] - .2, p[1] + .2, p[2] + .2), r)]
    for p in PROPS:
        if p[0] not in ("canopy", "gate"):
            bad += [f"prop {p[:3]} is inside {b}" for b, r in rs if clash((p[1] - .5, p[2] - .5, p[1] + .5, p[2] + .5), r)]
    return bad


if __name__ == "__main__":
    nodes, edges = walks()
    problems = check(nodes)
    out = dict(xs=XS, zs=ZS, half_x={str(k): v for k, v in HALF_X.items()}, half_z={str(k): v for k, v in HALF_Z.items()}, blocks={**BLOCKS, **RIM}, districts=DISTRICTS, kerb=KERB, buildings=BUILDINGS, sizes=SIZE, lamps=LAMPS, dead_lamps=dead,
               trees=TREES, props=PROPS, parked=PARKED, lanes=lanes(), signal="0,0", walk_nodes=nodes, walk_edges=edges, spots=SPOTS, places=PLACES, stops=STOPS, flood=FLOOD, beach=BEACH)
    print("\n".join(problems[:60]))
    if problems:
        raise SystemExit(f"{len(problems)} problems, nothing written")
    p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../game/world/city_layout.json")
    json.dump(out, open(p, "w"), indent=None, separators=(",", ":"), ensure_ascii=False)
    print(len(BUILDINGS), "buildings", len(LAMPS), "lamps", len(dead), "dead", len(TREES), "trees", len(nodes), "walk nodes", len(edges), "edges")

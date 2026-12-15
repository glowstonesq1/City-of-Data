"""The neighbourhood plan, in Godot metres (x east, z south). Single source for Blender streets and the Godot scene.

python3 layout.py  ->  game/world/city_layout.json
"""
import json
import math
import os
import random

R = random.Random(1966)
XS, ZS = (-75, 0, 88), (-80, 0, 80)          # road centre lines
HALF_X, HALF_Z = {-75: 4, 0: 7, 88: 4}, {-80: 4, 0: 5, 80: 4}  # half widths
PATH = 3.0                                     # footpath width
KERB = .16

# blocks: name -> kerb line rectangle (x0, z0, x1, z1)
BLOCKS = {"nw": (-71, -76, -7, -5), "ne": (7, -76, 84, -5), "sw": (-71, 5, -7, 76), "se": (7, 5, 84, 76),
          "west": (-150, -150, -79, 150), "east": (92, -150, 160, 150), "north": (-79, -150, 92, -84), "south": (-79, 84, 92, 150)}

S, N, E, W = 0, 180, 90, -90  # rotation so that the front looks south, north, east, west
BUILDINGS = [
    # north-east block
    ("irani", 18.5, -8, S), ("walkup", 31.4, -8, S), ("chawl", 48.6, -8, S), ("deco", 72.6, -8, S),
    ("deco", 10.5, -33.6, W), ("walkup", 10.5, -47.4, W), ("society", 10.5, -62.2, W), ("tower", 50, -40, S), ("shoprow", 45, -73, N), ("walkup", 60, -73, N), ("society", 81, -62, E), ("shoprow", 81, -37, E),
    # north-west block
    ("deco", -10.5, -17.4, E), ("chawl", -10.5, -39.6, E), ("society", -10.5, -63, E), ("chawl", -39, -8, S), ("walkup", -56.6, -8, S), ("walkup", -65.8, -8, S),
    ("chawl", -68, -38, W), ("shoprow", -68, -62, W), ("society", -44, -73, N),
    # south-east block
    ("walkup", 15.2, 8, N), ("shoprow", 31, 8, N), ("shoprow", 52, 8, N), ("deco", 72.4, 8, N), ("society", 10.5, 30.6, W), ("chawl", 10.5, 54.0, W),
    ("temple", 46, 63, S), ("chawl", 68, 73, S), ("deco", 81, 40, E),
    # outer ring
    ("society", -82, -66, E), ("deco", -82, -45, E), ("chawl", -82, -22, E), ("walkup", -82, -4, E), ("shoprow", -82, 14, E), ("society", -82, 36, E), ("deco", -82, 58, E), ("walkup", -82, 73, E),
    ("chawl", -55, -87, S), ("society", -31, -87, S), ("deco", -10, -87, S), ("irani", 9, -87, S), ("society", 28.5, -87, S), ("walkup", 44, -87, S), ("chawl", 62, -87, S), ("deco", 84, -87, S),
    ("deco", -64, 87, N), ("society", -43, 87, N), ("walkup", -27, 87, N), ("chawl", -9, 87, N), ("society", 15, 87, N), ("deco", 35, 87, N), ("walkup", 50, 87, N), ("society", 66, 87, N), ("chawl", 88, 87, N),
    ("walkup", 95, -70, W), ("society", 95, -54, W), ("shoprow", 95, -32, W), ("station", 96, 0, W), ("shoprow", 95, 32, W), ("deco", 95, 53, W), ("walkup", 95, 68, W),
    # skyline behind
    ("tower", -115, -70, E), ("tower", -118, 20, E), ("tower", -60, -122, S), ("tower", 20, -125, S), ("tower", 75, -118, S), ("tower", -20, 122, N), ("tower", 55, 125, N), ("society", 136, -62, W),
    ("tower", 140, -25, W), ("society", 136, 8, W), ("tower", 142, 45, W), ("society", 136, 80, W), ("chawl", 136, -95, W), ("society", -108, -20, E), ("society", -106, 62, E), ("deco", -30, -112, S), ("deco", 35, 112, N)]

LAMPS = []
for z in range(-68, 76, 17):
    if abs(z) > 9:
        LAMPS += [(-7.7, z, E), (7.7, z + 6, W)]
for x in list(range(-64, -10, 18)) + list(range(17, 82, 16)):
    LAMPS += [(x, -5.7, S), (x + 7, 5.7, N)]
for z in range(-64, 76, 26):
    if abs(z) > 8:
        LAMPS += [(-71.7, z, W), (84.7, z + 8, E)]
for x in range(-60, 84, 28):
    if abs(x) > 10:
        LAMPS += [(x, -76.7, N), (x + 10, 76.7, S)]

TREES = [("rain", -24, 14), ("rain", -52, 13.5), ("rain", -66, 34), ("rain", -66, 60), ("rain", -38, 70.5), ("rain", -12.5, 66), ("gulmohar", -12.5, 40), ("palm", -14, 16), ("palm", -60, 71),
         ("gulmohar", -33, -38), ("rain", -46, -48), ("palm", -28, -54), ("gulmohar", 30, -30), ("rain", 34, -58), ("palm", 68, -30), ("gulmohar", 62, 44), ("rain", 36, 60), ("palm", 57, 66),
         ("rain", 32, 46), ("gulmohar", -8.6, -28), ("gulmohar", 8.8, 22), ("rain", -8.7, 6.8 + 22), ("gulmohar", 8.7, -55), ("gulmohar", -72.3, 20), ("rain", 89.5 + 4.2, 18), ("gulmohar", 93.4, -18),
         ("palm", 93.6, 12), ("gulmohar", -30, 78 + 7.2), ("gulmohar", 30, -78 - 7.0), ("rain", -80.4, 24), ("palm", -66.5, -20), ("palm", 24, -24)]

PROPS = [  # name, x, z, rotation
    ("chai_stall", -13.5, 6.9, N), ("vadapav_stall", 10.2, -6.6, S), ("bus_shelter", -9.0, -34 + 46, E), ("bus_shelter", 9.0, -20, W),
    ("flower_stall", 40.5, 66.5, 60), ("flower_stall", 51.8, 66.2, -50), ("katta", -28, 8.9, N), ("katta", -40, 8.9, N), ("katta", -56, 8.9, N), ("katta", -12.2, 30, W), ("katta", -12.2, 52, W), ("katta", -67, 46, E),
    ("bin_set", -18.5, 6.6, N), ("bin_set", 25.8, -6.6, S), ("bin_set", 64, 6.6, N), ("bin_set", -72.3, -24, W),
    ("barricade", 12, 3.9, 8), ("barricade", 14.2, 4.0, -5), ("barricade", -71.5, 3.2, 40),
    ("tulsi", -38, -33, S), ("handpump", -30, -27, S), ("utility", 8.6, -14.5, W), ("utility", -8.6, 60, E), ("utility", -62, -6.4, S),
    ("goalpost", -59, 64, E), ("goalpost", -29.5, 64, W), ("kabaddi_court", -24, 62, S), ("cricket_pitch", -40, 36, S),
    ("postbox", 12.4, -6.4, S), ("postbox", 79, 6.5, N),
] + [(R.choice(("fruit_cart", "veg_cart", "veg_cart", "fruit_cart", "cloth_cart")), 33 + i * 7.2, z, R.choice((0, 180)) + R.uniform(-9, 9)) for z in (24, 31, 38, 46) for i in range(5)] + [
    ("fruit_cart", 22, 6.5, N), ("fruit_cart", 58, -6.5, S), ("veg_cart", -50, -6.5, S), ("fruit_cart", 93.6, -9, W), ("cloth_cart", 93.6, 9.5, W), ("veg_cart", 70, 6.5, N)]

PARKED = [("scooter", -7.9 + .0, -11, E), ("scooter", -8.0, -12.2, E), ("motorbike", -8.0, -13.4, E), ("scooter", 35, -6.4, 10), ("scooter", 36.1, -6.4, 4), ("motorbike", 37.3, -6.4, 0), ("motorbike", 45, 6.3, 176),
          ("scooter", 46.2, 6.3, 184), ("car_hatch", -70.2 + .0, -15, 0), ("car_hatch", 5.8, -36, 180), ("taxi", 5.8, -43, 180), ("car_sedan", 5.8, 40, 180), ("car_hatch", -5.8, 47, 0), ("taxi", 85.6, -14, 0), ("taxi", 85.6, -20, 0),
          ("auto", 85.7, 12, 180), ("auto", 85.7, 15.5, 180), ("auto", 85.7, 19, 180), ("auto", -5.6, 17, 0), ("car_sedan", 22, -33, 90), ("car_hatch", 22, -37, 90), ("bicycle", -20.5, 6.6, 85), ("bicycle", 94, 6.5, 0), ("scooter", -58.5, -6.4, 0)]


def lanes():
    """Directed lane segments between junctions, keeping left. node id = 'xi,zi'."""
    out = []
    for i, x in enumerate(XS):
        for j in range(2):
            off = 3.4 if x == 0 else 1.9
            a, b = (f"{i},{j}", f"{i},{j + 1}")
            z0, z1 = ZS[j] + HALF_Z[ZS[j]] + 4.5, ZS[j + 1] - HALF_Z[ZS[j + 1]] - 4.5
            out.append(dict(a=a, b=b, p=[[x + off, z0], [x + off, z1]]))  # southbound keeps to the east side
            out.append(dict(a=b, b=a, p=[[x - off, z1], [x - off, z0]]))
    for j, z in enumerate(ZS):
        for i in range(2):
            off = 2.4 if z == 0 else 1.9
            a, b = (f"{i},{j}", f"{i + 1},{j}")
            x0, x1 = XS[i] + HALF_X[XS[i]] + 4.5, XS[i + 1] - HALF_X[XS[i + 1]] - 4.5
            out.append(dict(a=a, b=b, p=[[x0, z - off], [x1, z - off]]))  # eastbound keeps to the north side
            out.append(dict(a=b, b=a, p=[[x1, z + off], [x0, z + off]]))
    return out


def walks():
    """Footpath graph: nodes every ~12 m round each block, crossings at junctions, plus interior paths."""
    nodes, edges, rings = [], [], {}

    def add(x, z, tag=""):
        nodes.append([round(x, 2), round(z, 2), tag])
        return len(nodes) - 1
    inset = 1.35
    for name in ("nw", "ne", "sw", "se"):
        x0, z0, x1, z1 = BLOCKS[name]
        x0, z0, x1, z1 = x0 + inset, z0 + inset, x1 - inset, z1 - inset
        ring = []
        for (ax, az), (bx, bz) in (((x0, z0), (x1, z0)), ((x1, z0), (x1, z1)), ((x1, z1), (x0, z1)), ((x0, z1), (x0, z0))):
            n = max(1, round(math.hypot(bx - ax, bz - az) / 12))
            ring += [add(ax + (bx - ax) * k / n, az + (bz - az) * k / n, "corner" if k == 0 else name) for k in range(n)]
        edges += [[a, b, 0] for a, b in zip(ring, ring[1:] + ring[:1])]
        rings[name] = ring
    ring = []  # outer footpath, inner edge of the ring blocks
    x0, z0, x1, z1 = -79 - inset, -84 - inset, 92 + inset, 84 + inset
    for (ax, az), (bx, bz) in (((x0, z0), (x1, z0)), ((x1, z0), (x1, z1)), ((x1, z1), (x0, z1)), ((x0, z1), (x0, z0))):
        n = round(math.hypot(bx - ax, bz - az) / 12)
        ring += [add(ax + (bx - ax) * k / n, az + (bz - az) * k / n, "outer") for k in range(n)]
    edges += [[a, b, 0] for a, b in zip(ring, ring[1:] + ring[:1])]
    near = lambda x, z, pool: min(pool, key=lambda i: math.hypot(nodes[i][0] - x, nodes[i][1] - z))
    c = lambda b, sx, sz: near((BLOCKS[b][0] if sx < 0 else BLOCKS[b][2]) - sx * inset, (BLOCKS[b][1] if sz < 0 else BLOCKS[b][3]) - sz * inset, rings[b])
    edges += [[c("nw", 1, 1), c("ne", -1, 1), 1], [c("sw", 1, -1), c("se", -1, -1), 1], [c("nw", 1, 1), c("sw", 1, -1), 1], [c("ne", -1, 1), c("se", -1, -1), 1]]  # signalled crossings
    for b in rings:  # quiet crossings to the outer ring
        for i in rings[b]:
            x, z = nodes[i][:2]
            j = near(x, z, ring)
            d = math.hypot(nodes[j][0] - x, nodes[j][1] - z)
            if d < 11.5 and R.random() < .35:
                edges.append([i, j, 2])
    edges += [[c("ne", 1, 1), c("se", 1, -1), 2], [c("nw", -1, 1), c("sw", -1, -1), 2]]
    # interiors: maidan, market, courtyard
    for block, pts, links in (("sw", [(-30, 11), (-44, 11), (-58, 14), (-64, 40), (-60, 56), (-44, 68), (-18, 70), (-15, 50), (-15, 28)], [(-30, 6.4), (-69.6, 40), (-44, 74.6), (-8.4, 50)]),
                              ("se", [(30, 20), (30, 27.5), (45, 27.5), (61, 27.5), (61, 34.5), (45, 34.5), (30, 34.5), (30, 42), (45, 42), (61, 42), (45, 54), (46, 59), (60, 54), (32, 54)], [(41.5, 6.4), (46, 74.6), (82.6, 56), (8.4, 42)]),
                              ("nw", [(-30, -24), (-42, -24), (-52, -30), (-46, -42), (-32, -46), (-28, -34)], [(-25.2, -6.4), (-8.4, -52), (-69.6, -51.5)])):
        ids = [add(x, z, "in_" + block) for x, z in pts]
        edges += [[a, b, 0] for a, b in zip(ids, ids[1:])]
        edges.append([ids[-1], ids[0], 0])
        for x, z in links:
            edges.append([near(x, z, rings[block]), near(x, z, ids), 0])
    return nodes, edges


SPOTS = {  # where the story happens
    "home": [-41, 1.0, -24], "chai": [-13.5, .16, 8.9], "vadapav": [10.2, .16, -8.0 + 3.4], "signal": [-9.5, .16, -7.5], "station": [93, .16, 0], "maidan": [-40, .16, 36], "kabaddi": [-24, .16, 62],
    "temple": [46, .16, 70], "market": [45, .16, 34], "dabba_start": [92.9, .16, 5], "cafe": [12.0, .16, -5.9], "courtyard": [-38, .16, -30], "driving_school": [61, .16, 6.4]}

if __name__ == "__main__":
    nodes, edges = walks()
    out = dict(xs=XS, zs=ZS, half_x={str(k): v for k, v in HALF_X.items()}, half_z={str(k): v for k, v in HALF_Z.items()}, blocks=BLOCKS, kerb=KERB, buildings=BUILDINGS, lamps=LAMPS, trees=TREES,
               props=PROPS, parked=PARKED, lanes=lanes(), walk_nodes=nodes, walk_edges=edges, spots=SPOTS)
    p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../game/world/city_layout.json")
    os.makedirs(os.path.dirname(p), exist_ok=True)
    json.dump(out, open(p, "w"), indent=1)
    print(len(BUILDINGS), "buildings", len(LAMPS), "lamps", len(nodes), "walk nodes", len(edges), "edges")

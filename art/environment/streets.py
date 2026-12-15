"""Ground, kerbs, markings, drains, divider, railway and overhead wires, all from layout.py."""
import math
import os
import sys

import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import layout as L
from kit import TAU, WHITE, X, Y, Z, Mesh, lin, railing, wall

G = lambda x, z, h=0.0: Vector((x, -z, h))  # Godot plan position -> Blender
M = Mesh(5)
K = L.KERB
ramps = []


def rounded(x0, z0, x1, z1, r=2.6, n=7):
    """Counter-clockwise in Blender's XY."""
    pts = []
    for cx, cz, a0 in ((x0 + r, z1 - r, math.pi), (x1 - r, z1 - r, 1.5 * math.pi), (x1 - r, z0 + r, 0), (x0 + r, z0 + r, .5 * math.pi)):
        pts += [(cx + r * math.cos(a0 + t * math.pi / 2), -cz + r * math.sin(a0 + t * math.pi / 2)) for t in np.linspace(0, 1, n)]
    return pts


# road bed: one plate, coarse grid so fog and lights shade well
xs, zs = np.linspace(-160, 170, 24), np.linspace(-160, 160, 24)
for a, b in zip(xs, xs[1:]):
    for c, d in zip(zs, zs[1:]):
        M.poly([G(a, d), G(b, d), G(b, c), G(a, c)], "ground_road")
for name, (x0, z0, x1, z1) in L.BLOCKS.items():
    out = rounded(x0, z0, x1, z1)
    n = len(out)
    for i in range(n):  # kerbstones with a worn chamfer, painted in places
        a, b = Vector((*out[i], 0)), Vector((*out[(i + 1) % n], 0))
        d = (b - a).length
        m = max(1, int(d / 1.0))
        out_n = (b - a).normalized().cross(Z)
        for k in range(m):
            p, q = a.lerp(b, k / m), a.lerp(b, (k + 1) / m)
            near = min(abs(p.x), 99) < 12 or abs(p.y) < 9
            c = (lin("#e3b21c") if k % 2 else lin("#26241f")) if near else lin("#a9a397")
            M.poly([p, q, q + Z * (K - .03) - out_n * .0, p + Z * (K - .03)], "kerb", c)
            M.poly([p + Z * (K - .03), q + Z * (K - .03), q + Z * K - out_n * .04, p + Z * K - out_n * .04], "kerb", c)
            M.poly([p + Z * K - out_n * .04, q + Z * K - out_n * .04, q + Z * (K + .004) - out_n * .24, p + Z * (K + .004) - out_n * .24], "kerb", c)
    top = "ground_paving" if name in ("nw", "ne", "se", "sw") else "ground_paving_hex"
    M.poly([(x, y, K) for x, y in out], top, WHITE, [(x, y) for x, y in out])
inset = lambda b, d: (b[0] + d, b[1] + d, b[2] - d, b[3] - d)


def patch(x0, z0, x1, z1, mat, h):
    nx, nz = max(1, int((x1 - x0) / 12)), max(1, int((z1 - z0) / 12))
    for i in range(nx):
        for j in range(nz):
            a, b = x0 + (x1 - x0) * i / nx, x0 + (x1 - x0) * (i + 1) / nx
            c, d = z0 + (z1 - z0) * j / nz, z0 + (z1 - z0) * (j + 1) / nz
            M.poly([G(a, d, h), G(b, d, h), G(b, c, h), G(a, c, h)], mat)


for b in ("nw", "ne", "se"):
    patch(*inset(L.BLOCKS[b], 3.4), "ground_yard", K + .008)
patch(*inset(L.BLOCKS["sw"], 3.6), "ground_maidan", K + .008)
for x0, z0, x1, z1 in ((-150, -150, -84, 150), (102, -150, 160, 150), (-79, -150, 92, -89), (-79, 89, 92, 150)):
    patch(x0, z0, x1, z1, "ground_yard", K + .008)

# ---------------------------------------------------------------- paint on the road
white, yellow = lin("#d8d5cb"), lin("#d9a520")


def strip(x0, z0, x1, z1, w, col=white, h=.006):
    a, b = G(x0, z0, h), G(x1, z1, h)
    u = (b - a).normalized()
    s = u.cross(Z) * w / 2
    M.poly([a + s, b + s, b - s, a - s], "concrete", col)


def dashes(x0, z0, x1, z1, w=.13, on=2.4, off=3.2, col=white):
    d = math.hypot(x1 - x0, z1 - z0)
    t = 0
    while t < d:
        e = min(d, t + on)
        strip(x0 + (x1 - x0) * t / d, z0 + (z1 - z0) * t / d, x0 + (x1 - x0) * e / d, z0 + (z1 - z0) * e / d, w, col)
        t += on + off


for xi, x in enumerate(L.XS):
    for z0, z1 in zip(L.ZS, L.ZS[1:]):
        a, b = z0 + L.HALF_Z[z0] + 6, z1 - L.HALF_Z[z1] - 6
        if x == 0:
            for s in (-1, 1):
                dashes(s * 3.6, a, s * 3.6, b)
                strip(s * 6.7, a, s * 6.7, b, .12)
        else:
            dashes(x, a, x, b)
for z in L.ZS:
    for x0, x1 in zip(L.XS, L.XS[1:]):
        dashes(x0 + L.HALF_X[x0] + 6, z, x1 - L.HALF_X[x1] - 6, z)


def zebra(x, z, along_x, length, width=3.0):
    """Bars across a road. along_x: pedestrians walk along x."""
    n = int(length / .95)
    for i in range(n):
        t = -length / 2 + (i + .5) * length / n
        if along_x:
            strip(x + t, z - width / 2, x + t, z + width / 2, .48)
        else:
            strip(x - width / 2, z + t, x + width / 2, z + t, .48)


for s in (-1, 1):
    zebra(0, s * (5 + 2.2), True, 13.6)
    zebra(s * (7 + 2.2), 0, False, 9.4)
    strip(-s * 3.5 - 3.2, s * (5 + 4.4) * 1, -s * 3.5 + 3.2, s * (5 + 4.4), .4) if False else None
    strip(min(0, -s * 6.8) if s > 0 else .3, -s * 9.6 if s > 0 else 9.6, -.3 if s > 0 else 6.8, -s * 9.6 if s > 0 else 9.6, .4)
zebra(88, 8.4, True, 7.6)
zebra(88, -8.4, True, 7.6)
zebra(-75, 8.4, True, 7.6)
for x, z, along in ((0, 73, True), (0, -73, True), (-40, -80, False), (46, 80, False), (-75, -45, True), (88, 45, True)):
    zebra(x, z, along, 13.6 if x == 0 else 7.6)

# ---------------------------------------------------------------- central divider on the main road
for z0, z1 in ((-74, -13), (13, 74)):
    z = z0
    k = 0
    while z < z1 - .5:
        c = lin("#e3b21c") if k % 2 else lin("#1f1e1b")
        M.box(G(0, z + .5, .17), (.46, .985, .34), "kerb", c, skip="z")
        z += 1
        k += 1
    a, b = G(0, z0 + 1, .34), G(0, z1 - 1, .34)
    n = int((z1 - z0) / 2.4)
    for i in range(n + 1):
        M.tube([a.lerp(b, i / n), a.lerp(b, i / n) + Z * .78], .028, "metal", lin("#3f6f5a"), 6, "detail")
    for h in (.30, .72):
        M.tube([a + Z * h, b + Z * h], .022, "metal", lin("#3f6f5a"), 6, "shell")

# ---------------------------------------------------------------- manholes, drains, patches
for _ in range(34):
    road = M.r.choice(("x", "z"))
    if road == "z":
        x, z = M.r.choice(L.XS) + M.r.uniform(-2.5, 2.5), M.r.uniform(-74, 74)
    else:
        x, z = M.r.uniform(-70, 82), M.r.choice(L.ZS) + M.r.uniform(-2.5, 2.5)
    ring = [G(x + .36 * math.cos(TAU * k / 16), z - .36 * math.sin(TAU * k / 16), .012) for k in range(16)]
    M.poly(ring, "metal", lin("#3b3a37"))
    M.poly([G(x + .44 * math.cos(TAU * k / 16), z - .44 * math.sin(TAU * k / 16), .007) for k in range(16)], "concrete", lin("#8b867c"))
    for k in (-2, -1, 0, 1, 2):
        M.box(G(x, z + k * .11, .018), (.5 * math.cos(k * .42), .03, .012), "metal", lin("#4b4a46"), "detail")
for _ in range(26):  # trench repairs nobody finished
    x, z = M.r.choice(L.XS) + M.r.uniform(-2, 2), M.r.uniform(-72, 72)
    w, d = M.r.uniform(.6, 1.6), M.r.uniform(1.2, 5)
    M.poly([G(x - w, z + d, .004), G(x + w, z + d * .95, .004), G(x + w * .94, z - d, .004), G(x - w * 1.04, z - d * .9, .004)], "ground_road", lin("#8a8a90"))

# ---------------------------------------------------------------- maidan edge: low wall with gates
x0, z0, x1, z1 = inset(L.BLOCKS["sw"], 3.5)
gates = {"n": [-30, -58], "s": [-44], "w": [40], "e": [50]}
cols = []


def low_wall(ax, az, bx, bz, skip):
    d = math.hypot(bx - ax, bz - az)
    ux, uz = (bx - ax) / d, (bz - az) / d
    cuts = sorted((s - (ax if ux else az)) * (ux or uz) for s in skip)
    t = 0
    for c in cuts + [d + 2.2]:
        e = c - 2.2
        if e > t:
            m = G(ax + ux * (t + e) / 2, az + uz * (t + e) / 2, K)
            sx, sy = (e - t, .28) if ux else (.28, e - t)
            M.box(m + Z * .30, (sx, sy, .60), "plaster", lin("#c9803f"))
            M.box(m + Z * .64, (sx + .06 if ux else .40, .40 if ux else sy + .06, .09), "concrete", lin("#d8cfbc"))
            cols.append((m + Z * .33, (sx, sy, .66)))
            for k in range(int((e - t) / 2.5)):
                p = G(ax + ux * (t + 1.2 + k * 2.5), az + uz * (t + 1.2 + k * 2.5), K + .68)
                M.tube([p, p + Z * .75], .03, "metal", lin("#2f5f4f"), 6, "detail")
        t = c + 2.2


low_wall(x0, z0, x1, z0, gates["n"])
low_wall(x0, z1, x1, z1, gates["s"])
low_wall(x0, z0, x0, z1, gates["w"])
low_wall(x1, z0, x1, z1, gates["e"])

# ---------------------------------------------------------------- railway: platform, tracks, wall, overhead
px0, px1, ph = 107.0, 113.5, .95
M.box(G((px0 + px1) / 2, 0, ph / 2), (px1 - px0, 180, ph), "concrete", lin("#b9b3a6"), skip="zZ")
patch(px0, -90, px1, 90, "ground_paving_hex", ph)
for x in (px0 + .25, px1 - .25):
    patch(x - .22, -90, x + .22, 90, "ground_paving", ph + .006)
    M.box(G(x, 0, ph + .01), (.12, 180, .012), "concrete", yellow)
cols.append((G((px0 + px1) / 2, 0, ph / 2), (px1 - px0, 180, ph)))
patch(113.6, -150, 127, 150, "ground_ballast", .20 + K)
for tx in (116.2, 122.0):
    for rail in (-.838, .838):  # Indian broad gauge, 1676 mm
        M.box(G(tx + rail, 0, K + .42), (.07, 300, .05), "metal", lin("#8c7a68"))
        M.box(G(tx + rail, 0, K + .34), (.025, 300, .12), "metal", lin("#5a4636"))
    for k in range(-115, 116):
        M.box(G(tx, k * 1.3, K + .24), (2.6, .24, .13), "concrete", lin("#8f8a80"), "detail")
for z in range(-72, 80, 12):  # platform roof on steel posts
    M.tube([G(110.2, z, ph), G(110.2, z, ph + 3.3)], .09, "metal", lin("#6b2f2a"), 8, "shell")
    for s in (-1, 1):
        M.tube([G(110.2, z, ph + 2.5), G(110.2 + s * 2.9, z, ph + 3.65)], .05, "metal", lin("#6b2f2a"), 6, "shell")
for s in (-1, 1):
    rows = [[G(110.2 + s * t * 3.4, z, ph + 3.35 + t * .38) for z in np.linspace(80, -78, 40)] for t in (0, .5, 1)]
    M.grid(rows, "corrugated", lin("#aeb8b6"), smooth=False, flip=s > 0)
for z in range(-66, 78, 12):
    M.box(G(110.2, z, ph + 3.1), (.12, 1.2, .07), "lightbox", lin("#ffffff"))
    M.box(G(110.2, z + 3, ph + .42), (.5, 2.2, .06), "wood", lin("#6b4226"))
    for s in (-.8, .8):
        M.box(G(110.2, z + 3 + s, ph + .2), (.4, .08, .4), "metal", lin("#444444"), "detail")
for z in (-48, 0, 48):
    for face in (-1, 1):  # station name boards
        M.sign(G(108.2 if face < 0 else 112.2, z - face * 1.5 * -1, ph + 1.5), -Y * face, 3.0, 1.0, "sign_bits", 12, 4, 4, .06)
    for s in (-1.3, 1.3):
        M.tube([G(108.2, z + s, ph), G(108.2, z + s, ph + 2.6)], .04, "metal", lin("#555555"), 6)
        M.tube([G(112.2, z + s, ph), G(112.2, z + s, ph + 2.6)], .04, "metal", lin("#555555"), 6)
for z in range(-140, 150, 28):  # overhead electrification
    for x in (114.4, 124.4):
        M.tube([G(x, z, K), G(x, z, 7.6)], .11, "metal", lin("#8f9694"), 6, "shell")
    M.tube([G(114.4, z, 7.2), G(124.4, z, 7.2)], .08, "metal", lin("#8f9694"), 6, "shell")
for tx in (116.2, 122.0):
    M.tube([G(tx, -150, 6.0), G(tx, 150, 6.0)], .012, "rubber", lin("#1b1b1b"), 4, "shell")
    for z in range(-140, 122, 28):
        M.tube([G(tx, z + 28 * t, 6.9 - .75 * math.sin(math.pi * t)) for t in np.linspace(0, 1, 9)], .010, "rubber", lin("#1b1b1b"), 4, "detail")
wall(M, G(127.5, 150, K), Y, 300, 2.4, [], "plaster_worn", lin("#c9bb9f"))
wall(M, G(127.8, -150, K), -Y, 300, 2.4, [], "plaster_worn", lin("#c9bb9f"))
cols.append((G(127.6, 0, 1.3), (.4, 300, 2.8)))
for z0, z1 in ((-150, -18), (18, 150)):  # wall between street and platform
    wall(M, G(105.6, z1, K), Y, z1 - z0, 2.2, [], "plaster_worn", lin("#d1b98c"))
    wall(M, G(105.9, z0, K), -Y, z1 - z0, 2.2, [], "plaster_worn", lin("#d1b98c"))
    cols.append((G(105.75, (z0 + z1) / 2, 1.2), (.4, z1 - z0, 2.4)))
for k in range(5):  # steps from the ticket hall up to the platform
    M.box(G(105.4 + k * .34, 0, (k + 1) * .5 * ph / 5 + K / 2), (.36, 34, (k + 1) * ph / 5 - K * .2), "concrete", lin("#a9a294"))

# ---------------------------------------------------------------- overhead cable-wallah web between lamps and roofs
def wire(a, b, sag, r=.011):
    M.tube([a.lerp(b, t) - Z * sag * 4 * t * (1 - t) for t in np.linspace(0, 1, 12)], r, "rubber", lin("#141414"), 4, "detail", False)


lamps = [(x, z) for x, z, _ in L.LAMPS]
for i, (x, z) in enumerate(lamps):
    near = sorted((math.hypot(a - x, b - z), a, b) for a, b in lamps if (a, b) != (x, z) and (abs(a - x) < .1 or abs(b - z) < .1))[:1]
    for d, a, b in near:
        if d < 40:
            for k in range(3):
                wire(G(x, z, 5.6 + k * .16), G(a, b, 5.6 + k * .16), M.r.uniform(.3, .9))
    if abs(x) < 9 and M.r.random() < .8:
        wire(G(x, z, 5.9), G(-x, z + M.r.uniform(-5, 5), 6.4), M.r.uniform(.4, .9), .014)
for z in (-30, -52, 26, 48):  # festival buntings over the main road
    a, b = G(-10.4, z, 9.5), G(10.4, z + 2, 9.2)
    P = lambda t: a.lerp(b, t) - Z * 1.5 * 4 * t * (1 - t)
    M.tube([P(t) for t in np.linspace(0, 1, 16)], .008, "rubber", lin("#cccccc"), 3, "detail", False)
    for k in range(34):
        p = P((k + .5) / 34)
        c = lin(("#f26a1b", "#f7c52b", "#2e9e5b", "#d8345f", "#2b7de0")[k % 5])
        for flip in (1, -1):
            q = [p - X * .16, p + X * .16, p - Z * .42]
            M.poly(q if flip > 0 else q[::-1], "cloth", c, layer="detail")

for name, (x0, z0, x1, z1) in L.BLOCKS.items():
    cols.append((G((x0 + x1) / 2, (z0 + z1) / 2, K / 2), (x1 - x0, z1 - z0, K)))
for z0, z1 in ((-74, -13), (13, 74)):
    cols.append((G(0, (z0 + z1) / 2, .55), (.5, z1 - z0, 1.1)))
for k in range(5):
    cols.append((G(105.4 + k * .34, 0, (k + 1) * ph / 10), (.36, 34, (k + 1) * ph / 5)))
M.export("environments/streets", "streets", smooth_angle=30, collide=cols)

"""Rain tree, gulmohar and coconut palm: branching trunks plus leaf cards from our own painted atlas."""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import GAME, TAU, WHITE, X, Y, Z, Mesh, lin

ATLAS = os.path.join(GAME, "materials/foliage/leaf_cards.png")


def paint_atlas(n=1024):
    """Four cells: rain-tree sprig, gulmohar sprig with blossom, palm frond, dense clump."""
    a = np.zeros((n, n, 4), np.float32)
    a[..., :3] = (.20, .33, .12)
    rng = np.random.default_rng(8)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)

    def leaf(cx, cy, ang, l, w, col):
        x0, x1, y0, y1 = int(cx - l) - 2, int(cx + l) + 3, int(cy - l) - 2, int(cy + l) + 3
        x0, y0 = max(x0, 0), max(y0, 0)
        X_, Y_ = xx[y0:y1, x0:x1] - cx, yy[y0:y1, x0:x1] - cy
        u = X_ * math.cos(ang) + Y_ * math.sin(ang)
        v = -X_ * math.sin(ang) + Y_ * math.cos(ang)
        t = u / l
        m = (t > 0) & (t < 1) & (np.abs(v) < w * np.sin(np.pi * np.clip(t, 0, 1)) ** .7)
        s = a[y0:y1, x0:x1]
        sh = 1.0 + .35 * (v / max(w, 1)) - .25 * (np.abs(v) < .7)
        for k in range(3):
            s[..., k][m] = np.clip(col[k] * sh[m], 0, 1)
        s[..., 3][m] = 1

    def stem(x0, y0, x1, y1, w=2.0):
        for t in np.linspace(0, 1, 200):
            x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            xi, yi = int(x), int(y)
            a[max(yi - 1, 0):yi + 2, max(xi - 1, 0):xi + 2] = (.28, .22, .12, 1)
    h = n // 2
    greens = [(.22, .42, .13), (.28, .50, .16), (.17, .35, .11), (.36, .55, .19)]
    for cell, (ox, oy) in enumerate(((0, h), (h, h), (0, 0), (h, 0))):
        if cell in (0, 1, 3):
            for b in range(11 if cell != 3 else 18):
                ang = math.pi / 2 + (b / (10 if cell != 3 else 17) - .5) * 2.7
                L = h * rng.uniform(.34, .47)
                x0, y0 = ox + h / 2, oy + h * .10 + (h * .25 if cell == 3 else h * .06 * b / 10)
                x1, y1 = x0 + L * math.cos(ang), y0 + L * max(.15, math.sin(ang)) * 1.25
                x1, y1 = min(max(x1, ox + 26), ox + h - 26), min(y1, oy + h - 26)
                stem(x0, y0, x1, y1)
                d = math.atan2(y1 - y0, x1 - x0)
                k = int(math.hypot(x1 - x0, y1 - y0) / (9 if cell == 0 else 6.5))
                for i in range(2, k + 1):
                    px, py = x0 + (x1 - x0) * i / k, y0 + (y1 - y0) * i / k
                    for s in (-1, 1):
                        c = greens[rng.integers(4)]
                        leaf(px, py, d + s * rng.uniform(.9, 1.25), 24 if cell == 0 else 17, 6.5 if cell == 0 else 3.6, c)
                if cell == 1:
                    for _ in range(9):
                        leaf(x1 + rng.uniform(-18, 18), y1 + rng.uniform(-18, 12), rng.uniform(0, 6.28), 17, 8, (.88, rng.uniform(.16, .34), .08))
        else:
            stem(ox + h / 2, oy + 4, ox + h / 2, oy + h - 8)
            for i in range(64):
                y = oy + 10 + (h - 30) * i / 63
                l = h * .42 * math.sin(math.pi * (.12 + .84 * i / 63)) ** .6
                for s in (-1, 1):
                    leaf(ox + h / 2, y, math.pi / 2 + s * rng.uniform(.95, 1.2), l, 5.2, greens[rng.integers(4)])
    os.makedirs(os.path.dirname(ATLAS), exist_ok=True)
    # bleed colour outwards so mipmaps do not fringe
    img = bpy.data.images.new("leaf_cards", n, n, alpha=True)
    img.pixels.foreach_set(a.ravel())
    img.filepath_raw = ATLAS
    img.file_format = "PNG"
    img.save()


CELL = {0: (0, .5), 1: (.5, .5), 2: (0, 0), 3: (.5, 0)}


def card(M, at, d, size, cell, col, roll=0.0, bend=.25):
    """Two-quad leaf card, root at `at`, growing along d."""
    d = d.normalized()
    s = (d.cross(Z) if abs(d.z) < .95 else X).normalized()
    s = (Matrix.Rotation(roll, 3, d) @ s).normalized()
    n = s.cross(d)
    ox, oy = CELL[cell]
    e = .008
    P = [at - s * size / 2, at + s * size / 2, at + s * size / 2 + d * size * .55 + n * size * bend * .4, at - s * size / 2 + d * size * .55 + n * size * bend * .4,
         at + s * size / 2 + d * size - n * size * bend * .3, at - s * size / 2 + d * size - n * size * bend * .3]
    U = lambda u, v: (ox + e + u * (.5 - 2 * e), oy + e + v * (.5 - 2 * e))
    M.poly([P[0], P[1], P[2], P[3]], "leaf", col, [U(0, 0), U(1, 0), U(1, .55), U(0, .55)], "shell", True)
    M.poly([P[3], P[2], P[4], P[5]], "leaf", col, [U(0, .55), U(1, .55), U(1, 1), U(0, 1)], "shell", True)


def broadleaf(name, seed, height, spread, trunk_r, cell, cards, col, planter=True):
    M = Mesh(seed)
    tips = []

    def grow(p, d, r, length, depth):
        pts, rad = [p], [r]
        n = 5
        for i in range(n):
            d = (d + Vector((M.r.uniform(-.22, .22), M.r.uniform(-.22, .22), M.r.uniform(-.04, .12)))).normalized()
            p = p + d * length / n
            pts.append(p)
            rad.append(r * (1 - .38 * (i + 1) / n))
        M.tube(pts, rad, "bark", lin("#9a8468"), 9 if depth == 0 else (7 if depth < 2 else 5), "shell", False)
        if depth >= 3:
            tips.append((p, d, pts[len(pts) // 2]))
            return
        k = M.r.randint(3, 4) if depth < 2 else 3
        a0 = M.r.uniform(0, TAU)
        for i in range(k):
            a = a0 + TAU * i / k + M.r.uniform(-.4, .4)
            lean = M.r.uniform(.65, 1.0) if depth == 0 else M.r.uniform(.45, .85)
            side = Vector((math.cos(a), math.sin(a), 0)) * spread
            nd = (d * (1 - lean * .5) + side * lean + Z * .18).normalized()
            grow(p, nd, rad[-1] * .72, length * M.r.uniform(.62, .82), depth + 1)
    trunk = height * .34
    grow(Vector((0, 0, -.1)), Vector((M.r.uniform(-.08, .08), M.r.uniform(-.08, .08), 1)), trunk_r, trunk, 0)
    for k in range(6):  # buttress roots
        a = TAU * k / 6 + .3
        M.tube([(0, 0, .45), (trunk_r * 1.3 * math.cos(a), trunk_r * 1.3 * math.sin(a), .12), (trunk_r * 2.6 * math.cos(a), trunk_r * 2.6 * math.sin(a), -.08)], [trunk_r * .5, trunk_r * .38, trunk_r * .12], "bark", lin("#8f7a60"), 6, "shell", False)
    per = max(2, cards // max(1, len(tips)))
    centre = sum((t[0] for t in tips), Vector()) / len(tips)
    for p, d, mid in tips:
        for i in range(per):
            q = p.lerp(mid, M.r.uniform(0, .8)) + Vector((M.r.uniform(-.5, .5), M.r.uniform(-.5, .5), M.r.uniform(-.2, .5)))
            out = ((q - centre) * Vector((1, 1, .7))).normalized()
            dd = (out + Vector((M.r.uniform(-.7, .7), M.r.uniform(-.7, .7), M.r.uniform(-.25, .5)))).normalized()
            depth = min(1, (q - centre).length / (height * .4))
            shade = .45 + .55 * depth  # inner leaves sit in shade
            c = lin(M.r.choice(col))
            use = cell if M.r.random() < .75 else 3
            card(M, q, dd, M.r.uniform(1.1, 1.75), use, (c[0] * shade, c[1] * shade, c[2] * shade, .6 + M.r.random() * .8), M.r.uniform(-.9, .9))
    if planter:  # painted lime band, as the corporation does it
        M.tube([(0, 0, .1), (0, 0, 1.1)], trunk_r * 1.12, "concrete", lin("#e6e1d4"), 12, "shell", False)
    M.export("environments/trees", name, smooth_angle=60, collide=[((0, 0, 1.5), (trunk_r * 1.8, trunk_r * 1.8, 3))])


def palm(name="palm", seed=5, h=9.5):
    M = Mesh(seed)
    pts = [Vector((.9 * (t ** 2), .3 * math.sin(t * 2), h * t)) for t in np.linspace(0, 1, 16)]
    M.tube(pts, [.20 - .08 * i / 15 + (.06 if i == 0 else 0) for i in range(16)], "palm_bark", lin("#a89a86"), 10, "shell", False)
    top = pts[-1]
    for k in range(20):
        a = TAU * k / 20 * 1.618 * 2
        up = .85 - 1.35 * (k / 20)
        d = Vector((math.cos(a), math.sin(a), up)).normalized()
        L = M.r.uniform(2.6, 3.3)
        s = d.cross(Z).normalized()
        ox, oy = CELL[2]
        prev = None
        c = lin(M.r.choice(("#ffffff", "#eaf2d8", "#d8e2b8")) if k < 16 else "#c2a45a")
        for i in range(8):
            t = i / 7
            p = top + d * L * t - Z * (1.9 * t * t) * (.6 + .4 * k / 20)
            w = .62
            droop = -Z * .22 * math.sin(math.pi * t)
            row = [p - s * w + droop, p, p + s * w + droop]
            v = oy + .008 + t * .484
            uv = [(ox + .02, v), (ox + .25, v), (ox + .48, v)]
            if prev:
                for j in range(2):
                    M.poly([prev[0][j], prev[0][j + 1], row[j + 1], row[j]], "leaf", (*c[:3], .4 + t), [prev[1][j], prev[1][j + 1], uv[j + 1], uv[j]], "shell", True)
            prev = (row, uv)
    for k in range(8):
        a = TAU * k / 8
        M.lathe(top + Vector((.22 * math.cos(a), .22 * math.sin(a), -.38)), [(0, 0), (.09, .04), (.12, .13), (.09, .22), (0, .26)], "plastic", lin("#7f9a3a" if k % 3 else "#c2a03a"), 8)
    M.export("environments/trees", name, smooth_angle=60, collide=[((0, 0, 1.5), (.4, .4, 3))])


if __name__ == "__main__":
    paint_atlas()
    broadleaf("rain", 3, 11.5, 1.0, .40, 0, 900, ("#ffffff", "#e6f2d0", "#d2e0b0"))
    broadleaf("gulmohar", 9, 7.5, 1.05, .24, 1, 620, ("#ffffff", "#fff0e0", "#e8f0d0"))
    palm()

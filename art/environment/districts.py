"""Landmarks and furniture that give each district its own face. Blender -b --factory-startup -P districts.py -- [name ...]
Same rules as buildings.py: front faces -Y, origin at the centre of the front edge (props: centre of the footprint)."""
import math
import os
import sys

import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import GOODS, TAU, WHITE, X, Y, Z, Mesh, lin, pipe, plant, railing, wall, washing, water_tank, window
from buildings import OUT, holes_row, parapet, plain_side
from props import DK, STEEL, ball, heap, wheel_cart

KIT = "props/street/kit"


def pointed(M, o, u, w, spring, rise, col, trim, d=.5, n=7, mat="plaster_worn"):
    """Fills the top corners of a rectangular opening so it reads as a pointed arch, with a raised moulding."""
    o, u = Vector(o), Vector(u).normalized()
    q = u.cross(Z)
    P = lambda x, z, k=0.0: o + u * x + Z * z + q * k
    arc = [(w / 2 * (1 - math.cos(t * math.pi / 2.0) ** .9), spring + rise * math.sin(t * math.pi / 2) ** .9) for t in np.linspace(0, 1, n)]
    for mirror in (False, True):
        pts = [(w - x, z) if mirror else (x, z) for x, z in arc]
        for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
            top = spring + rise
            f = [P(x0, z0), P(x1, z1), P(x1, top), P(x0, top)]
            M.poly(f[::-1] if mirror else f, mat, col)
            s = [P(x0, z0), P(x0, z0, -d), P(x1, z1, -d), P(x1, z1)]
            M.poly(s[::-1] if mirror else s, mat, col)
            e = 1.10
            cx = w / 2
            out = lambda x, z: (cx + (x - cx) * e, spring + (z - spring) * e)
            (a0, b0), (a1, b1) = out(x0, z0), out(x1, z1)
            m = [P(x0, z0, .05), P(x1, z1, .05), P(a1, b1, .05), P(a0, b0, .05)]
            M.poly(m[::-1] if mirror else m, "plaster", trim)


def college():
    """1930s college in the Bombay Gothic manner: arcades, tiled roof, clock tower. 48 x 14 m."""
    M = Mesh(211)
    w, d, g0, f1 = 48.0, 14.0, 5.6, 5.0
    col, trim, wood = lin("#b79c74"), lin("#efe3c6"), lin("#4a2c1b")
    x0 = -w / 2
    top = g0 + f1
    bays = 14
    bw = w / bays
    for f, (z, h, sp, ri) in enumerate(((0, g0, 2.9, 1.6), (g0, f1, 2.3, 1.4))):
        hs = [{"x": i * bw + .45, "z": .0 if f == 0 else .9, "w": bw - .9, "h": (sp + ri) - (0 if f == 0 else .0), "reveal": .5} for i in range(bays) if i not in (6, 7)]
        wall(M, (x0, 0, z), X, w, h, hs, "plaster_worn", col, .5)
        for a in hs:
            pointed(M, (x0 + a["x"], 0, z + a["z"]), X, a["w"], sp, ri, col, trim)
            if f:
                railing(M, (x0 + a["x"], .15, z + .9), (x0 + a["x"] + a["w"], .15, z + .9), .55, .14, "metal", "#2d2a26")
            for s in (0, a["w"]):  # engaged columns
                M.lathe((x0 + a["x"] + s, -.02, z + a["z"]), [(.17, 0), (.17, .25), (.11, .34), (.11, sp - .3), (.18, sp - .05), (.18, sp + .02), (0, sp + .03)], "plaster", trim, 8, "shell")
        M.box((0, -.10, z + h - .12), (w + .3, .30, .24), "plaster", trim)
        hs2 = [{"x": i * bw + .9, "z": .0 if i % 2 else 1.0, "w": 1.3, "h": 2.7 if i % 2 else 1.7} for i in range(bays)]
        wall(M, (x0, 3.4, z), X, w, h, hs2, "plaster", lin("#e7dcc2"))  # classrooms behind the arcade
        for a in hs2:
            p = Vector((x0 + a["x"], 3.4, z + a["z"]))
            if a["z"] > .5:
                window(M, p, X, a["w"], a["h"], frame="#4a2c1b", chajja=False, wallcol=trim)
            else:
                M.box(p + Vector((.65, .12, 1.35)), (1.3, .06, 2.7), "wood", lin("#2f5d50"))
                M.sign(p + Vector((.35, 0, 2.78)), X, .6, .24, "sign_bits", 11, 4, 4, .03, "detail")
        M.poly([(x0, 0, z + .03), (-x0, 0, z + .03), (-x0, 3.4, z + .03), (x0, 3.4, z + .03)], "tiles", WHITE)
        M.poly([(x0, 3.4, z + h - .02), (-x0, 3.4, z + h - .02), (-x0, 0, z + h - .02), (x0, 0, z + h - .02)], "wood", wood)
        for i in range(0, bays, 2):
            M.box((x0 + (i + .5) * bw, 1.7, z + h - .5), (.5, .12, .07), "lightbox", lin("#ffe3ac"))
    for i in range(6):  # a few students' things on the arcade
        x = x0 + 2 + i * 8.2
        M.box((x, 2.9, .45), (1.8, .42, .05), "wood", wood)
        for s in (-.7, .7):
            M.box((x + s, 2.9, .22), (.06, .38, .42), "wood", wood, "detail")
    for s, u, o in ((1, Y, (-x0, 0, 0)), (-1, -Y, (x0, d, 0))):
        plain_side(M, o, u, d, 1, 0, g0, col, 3, None, 0, False, "plaster_worn", 1.2, "#4a2c1b")
        plain_side(M, o, u, d, 1, g0, f1, col, 3, None, 0, False, "plaster_worn", 1.2, "#4a2c1b")
    plain_side(M, (-x0, d, 0), -X, w, 1, 0, g0, col, 9, None, 0, True, "plaster_worn", 1.4, "#4a2c1b")
    plain_side(M, (-x0, d, 0), -X, w, 1, g0, f1, col, 9, None, .2, False, "plaster_worn", 1.4, "#4a2c1b")
    e, r, tc = .8, 3.4, lin("#b9674a")
    a, b, c, q = (x0 - e, -e, top), (-x0 + e, -e, top), (-x0 + e, d + e, top), (x0 - e, d + e, top)
    r0, r1 = (x0 + 5.5, d / 2, top + r), (-x0 - 5.5, d / 2, top + r)
    for f in ((a, b, r1, r0), (c, q, r0, r1), (b, c, r1), (q, a, r0)):
        M.poly(f, "roof_tiles", tc)
        M.poly([Vector(p) - Z * .12 for p in reversed(f)], "wood", wood)
    for p, s in ((r0, r1), (a, r0), (b, r1), (c, r1), (q, r0)):
        M.tube([p, s], .13, "roof_tiles", tc, 7, "shell")
    for x in (-17, -9.5, 9.5, 17):  # dormers
        M.box((x, 1.9, top + 1.2), (1.7, 2.4, 1.5), "plaster_worn", col)
        M.poly([(x - 1.1, .5, top + 1.9), (x + 1.1, .5, top + 1.9), (x, .5, top + 3.1)], "plaster", trim)
        for s in (-1, 1):
            f = [(x + s * 1.2, .4, top + 1.85), (x + s * 1.2, 3.6, top + 1.85), (x, 4.2, top + 3.2), (x, .4, top + 3.2)]
            M.poly(f if s > 0 else f[::-1], "roof_tiles", tc)
        M.poly([(x - .5, .68, top + .8), (x + .5, .68, top + .8), (x + .5, .68, top + 1.7), (x - .5, .68, top + 1.7)], "glass", (.3, .6, .2, .4), [(0, 0), (1, 0), (1, 1), (0, 1)])
    # clock tower over the porch
    t, th, ty = 7.4, 22.0, -1.6
    for (o, u) in (((-t / 2, ty, 0), X), ((t / 2, ty, 0), Y), ((t / 2, ty + t, 0), -X), ((-t / 2, ty + t, 0), -Y)):
        front = u == X
        hs = ([{"x": 1.7, "z": 0, "w": 4.0, "h": 5.0, "reveal": 1.2}] if front else []) + [{"x": 2.5, "z": 7.0, "w": 2.4, "h": 3.2}, {"x": 1.2, "z": 17.6, "w": 2.0, "h": 3.2, "reveal": .6}, {"x": 4.2, "z": 17.6, "w": 2.0, "h": 3.2, "reveal": .6}]
        wall(M, o, u, t, th, hs, "plaster_worn", col, .4)
        n = Vector(u).cross(Z)
        o = Vector(o)
        if front:
            pointed(M, o + X * 1.7, u, 4.0, 3.2, 1.8, col, trim, 1.2)
        for h in hs[-3:]:
            pointed(M, o + Vector(u) * h["x"] + Z * h["z"], u, h["w"], h["h"] - 1.2, 1.2, col, trim, .4)
        window(M, o + Vector(u) * 2.5 + Z * 7.0, u, 2.4, 3.2, frame="#4a2c1b", chajja=False, wallcol=trim)
        c = o + Vector(u) * t / 2 + Z * 14.0
        ring = lambda rr, k: [c + Vector(u) * rr * math.cos(TAU * i / 30) + Z * rr * math.sin(TAU * i / 30) + n * k for i in range(30)]
        M.poly(ring(1.75, .06), "plaster", trim)
        M.poly(ring(1.5, .09), "lightbox", lin("#f7efd8"))
        m3 = Matrix((Vector(u), -n, Z)).transposed()
        for ang, ln, tk in ((math.pi / 2 - 2.3, 1.15, .07), (math.pi / 2 - 5.0, .78, .11)):
            dv = Vector(u) * math.cos(ang) + Z * math.sin(ang)
            M.tube([c + n * .12, c + n * .12 + dv * ln], tk * .5, "metal", lin("#111111"), 5, "shell")
        for i in range(12):
            an = TAU * i / 12
            M.box(c + n * .11 + Vector(u) * 1.32 * math.cos(an) + Z * 1.32 * math.sin(an), (.09, .03, .09), "metal", lin("#111111"), "detail", m3)
    for z in (5.8, 11.4, 16.8, 21.8):
        M.box((0, ty + t / 2, z), (t + .5, t + .5, .34), "plaster", trim)
    for sx in (-1, 1):
        for sy in (0, 1):
            p = Vector((sx * (t / 2 - .1), ty + sy * t + (.1 if sy == 0 else -.1), th))
            M.lathe(p, [(.55, -22), (.55, 0), (.60, .1), (.45, .3), (.45, 1.6), (.6, 1.7), (.05, 3.6), (0, 3.7)], "plaster", trim, 8, "shell")
    apex = Vector((0, ty + t / 2, th + 8.5))
    base = [Vector((sx * t / 2, ty + t / 2 + sy * t / 2, th)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for i in range(4):
        M.poly([base[i], base[(i + 1) % 4], apex], "roof_tiles", tc)
    M.tube([apex, apex + Z * 2.2], .05, "metal", lin("#333333"), 6, "shell")
    M.sign((-3.1, ty - .05, 5.95), X, 6.2, 1.5, "sign_b", 8, depth=.08)
    for k in range(4):
        M.box((0, ty - .5 - k * .42, .34 - k * .10), (8.5 + k * .8, .46, .68 - k * .2), "concrete", lin("#b9ac93"))
    M.export(OUT, "college", collide=[((0, d / 2 + 1.7, top / 2), (w, d - 3.4, top)), ((0, ty + t / 2 + 1.2, 12), (t, t - 2.4, 24))] +
             [((x0 + i * bw, .25, 2.4), (.8, .5, 4.8)) for i in range(bays + 1) if i != 7] + [((0, ty - 1.0, .12), (9, 2.2, .24))])


def mill():
    """Textile mill: brick weaving shed under a sawtooth north-light roof. 44 x 34 m. Looms stopped in the eighties."""
    M = Mesh(223)
    w, d, h = 44.0, 34.0, 8.0
    x0 = -w / 2
    brick, trim, pale = lin("#9a5238"), lin("#d8c19a"), lin("#c9a27c")
    def side(o, u, L, n, door=False):
        o, u = Vector(o), Vector(u)
        hs = [{"x": L / n * (i + .5) - 1.1, "z": 1.5, "w": 2.2, "h": 4.4, "reveal": .35} for i in range(n)]
        if door:
            hs[n // 2] = {"x": L / 2 - 2.4, "z": 0, "w": 4.8, "h": 5.4, "reveal": .8}
        wall(M, o, u, L, h, hs, "plaster_peel", brick, .35)
        q = u.cross(Z)
        r = Matrix((u, -q, Z)).transposed()
        for i, a in enumerate(hs):
            p = o + u * a["x"] + Z * a["z"]
            pointed(M, p, u, a["w"], a["h"] - .9, .9, brick, trim, .3, 6, "plaster_peel")
            if door and i == n // 2:
                for s in (0, 1):
                    M.box(p + u * (1.2 + s * 2.4) - q * .7 + Z * 2.6, (2.36, .08, 5.2), "wood", lin("#3f5f57"), "shell", r)
                    M.box(p + u * (1.2 + s * 2.4) - q * .64 + Z * 2.6, (2.2, .06, .22), "wood", lin("#4f7268"), "detail", r)
                continue
            M.poly([p - q * .3, p + u * a["w"] - q * .3, p + u * a["w"] - q * .3 + Z * a["h"], p - q * .3 + Z * a["h"]], "glass", (M.r.random(), M.r.random(), M.r.random(), .1), [(0, 0), (1, 0), (1, 1), (0, 1)])
            for k in range(1, 4):
                M.box(p + u * a["w"] * k / 4 - q * .25 + Z * a["h"] / 2, (.05, .05, a["h"]), "metal", lin("#3c4a46"), "shell", r)
            for k in range(1, 6):
                M.box(p + u * a["w"] / 2 - q * .25 + Z * a["h"] * k / 6, (a["w"], .05, .05), "metal", lin("#3c4a46"), "shell", r)
            M.box(p + u * a["w"] / 2 + q * .06 - Z * .1, (a["w"] + .4, .2, .18), "concrete", trim, "shell", r)
        for k in range(n + 1):  # buttress piers
            M.box(o + u * min(max(L / n * k, .35), L - .35) + q * .14 + Z * h / 2, (.7, .34, h), "plaster_peel", brick, "shell", r)
        M.box(o + u * L / 2 + q * .12 + Z * (h - .2), (L, .34, .3), "concrete", trim, "shell", r)
        pipe(M, o, u, 1.0, 0, h, .07, "#6f5a48")
    side((x0, 0, 0), X, w, 9, True)
    side((-x0, 0, 0), Y, d, 7)
    side((-x0, d, 0), -X, w, 9)
    side((x0, d, 0), -Y, d, 7)
    teeth = 8
    tw = w / teeth
    for i in range(teeth):  # glass faces one way, tin slopes the other
        a, b = x0 + i * tw, x0 + (i + 1) * tw
        z1 = h + 3.4
        M.poly([(a, 0, h), (a, 0, z1), (b, 0, h)][::-1], "plaster_peel", brick)
        M.poly([(a, d, h), (a, d, z1), (b, d, h)], "plaster_peel", brick)
        for (y0, y1) in zip(np.linspace(0, d, 12), np.linspace(0, d, 12)[1:]):
            M.poly([(a, y1, h + .3), (a, y0, h + .3), (a, y0, z1), (a, y1, z1)], "glass", (M.r.random(), M.r.random(), M.r.random(), .15), [(0, 0), (1, 0), (1, 1), (0, 1)])
            M.box((a - .03, y1, (h + z1) / 2), (.08, .08, z1 - h), "metal", lin("#4a3a30"), "shell")
        M.grid([[(a + (b + .1 - a) * t, d - d * k / 10, z1 + .06 + (h + .1 - z1) * t) for k in range(11)] for t in (0, .5, 1)], "corrugated_rust", WHITE, smooth=False, flip=True)
        M.tube([(a, -.1, z1 + .05), (a, d + .1, z1 + .05)], .09, "metal", lin("#5a3d2c"), 6, "shell")
    M.sign((-9, -.40, h - 2.0 + .1), X, 18, 1.6, "sign_b", 11, depth=.08)
    M.box((0, -2.2, .12), (7, 4.4, .24), "concrete", lin("#a59a86"))
    for x in (-17, -11, 12, 18):  # bales and bobbins that never shipped
        for k in range(M.r.randint(2, 4)):
            M.box((x + M.r.uniform(-.8, .8), -1.0 - M.r.uniform(0, .5), .35 + .0 * k), (1.2, .8, .7), "cloth", lin(M.r.choice(("#d8cdb4", "#c7b48f", "#b9c2c0"))), "shell", Matrix.Rotation(M.r.uniform(-.2, .2), 3, "Z"))
    for x in (x0 + 6, -x0 - 9):
        M.lathe((x, d * .5, h + 3.0), [(.5, 0), (.5, .7), (.75, .8), (.55, 1.3), (0, 1.45)], "metal", lin("#7c6a58"), 12, "shell")
    M.export(OUT, "mill", collide=[((0, d / 2, h / 2 + 1), (w, d, h + 2))])


def chimney():
    """The mill's smoke stack, 40 m. Origin at the front edge of a 5 m base."""
    M = Mesh(227)
    brick, trim = lin("#8f4a32"), lin("#c9ab80")
    M.box((0, 2.5, 2.2), (4.6, 4.6, 4.4), "plaster_peel", brick)
    M.box((0, 2.5, 4.5), (5.0, 5.0, .3), "concrete", trim)
    M.box((0, .17, 1.3), (1.1, .1, 2.0), "metal", lin("#4b3a30"))
    prof = [(1.95, 4.6), (1.85, 9), (1.72, 16), (1.55, 24), (1.40, 32), (1.32, 37.0), (1.62, 37.6), (1.62, 38.4), (1.40, 38.8), (1.40, 39.6), (1.15, 39.6), (1.1, 38)]
    M.lathe((0, 2.5, 0), prof, "plaster_peel", brick, 20, "shell")
    for z, r in ((9, 1.9), (16, 1.77), (24, 1.60), (32, 1.45)):
        M.lathe((0, 2.5, z), [(r, 0), (r + .08, .05), (r + .08, .4), (r, .45)], "concrete", trim, 20, "shell")
    for i, c in enumerate("NAVJEEVAN"):
        pass
    for z in np.arange(5, 38, .7):
        r = np.interp(z, [p[1] for p in prof[:6]], [p[0] for p in prof[:6]])
        M.box((0, 2.5 - r - .14, z), (.42, .03, .03), "metal", lin("#3a2c24"), "detail")
    for s in (-.2, .2):
        M.tube([(s, 2.5 - 2.05, 4.6), (s, 2.5 - 1.44, 38.4)], .02, "metal", lin("#3a2c24"), 4)
    M.tube([(0, 3.9, 38), (0, 3.9, 42)], .04, "metal", DK, 5, "shell")
    M.export(OUT, "chimney", collide=[((0, 2.5, 2.2), (4.6, 4.6, 4.4))])


def office():
    """Glass office block on old mill land. 26 x 24 m, 16 floors, food court under it."""
    M = Mesh(229)
    w, d, g0, fh, floors = 26.0, 24.0, 7.0, 3.9, 16
    x0 = -w / 2
    steel, pale = lin("#4c5a62"), lin("#cfd6d8")
    top = g0 + floors * fh
    for (o, u, L) in (((x0, 0, 0), X, w), ((-x0, 0, 0), Y, d), ((-x0, d, 0), -X, w), ((x0, d, 0), -Y, d)):
        o, u = Vector(o), Vector(u)
        q = u.cross(Z)
        r = Matrix((u, -q, Z)).transposed()
        n = int(L / 2.0)
        bw = L / n
        for i in range(n):  # lobby glazing set back behind columns
            p = o + u * i * bw - q * 1.6
            M.poly([p, p + u * bw, p + u * bw + Z * g0, p + Z * g0], "glassware" if i % 5 else "glass", lin("#9fc0c8") if i % 5 else (.2, .9, .4, .9), [(0, 0), (1, 0), (1, 1), (0, 1)])
            M.box(p + Z * g0 / 2, (.07, .12, g0), "chrome", steel, "shell", r)
        for k in range(int(L / 6) + 1):
            M.box(o + u * min(max(k * 6.5, .4), L - .4) - q * .4 + Z * g0 / 2, (.8, .8, g0), "marble", pale, "shell", r)
        for f in range(floors):
            z = g0 + f * fh
            for i in range(n):
                p = o + u * i * bw + Z * (z + .9)
                M.poly([p, p + u * bw, p + u * bw + Z * (fh - .9), p + Z * (fh - .9)], "glass", (M.r.random(), M.r.random(), M.r.random(), M.r.random()), [(0, 0), (1, 0), (1, 1), (0, 1)])
            M.box(o + u * L / 2 + Z * (z + .45) + q * .02, (L, .10, .9), "chrome", lin("#5d7c88") if f % 4 else steel, "shell", r)
            M.box(o + u * L / 2 + Z * (z + .95) + q * .22, (L, .42, .06), "metal", pale, "shell", r)
        for i in range(0, n + 1, 1):
            M.box(o + u * i * bw + Z * (g0 + floors * fh / 2) + q * (.16 if i % 3 == 0 else .05), (.07, .30 if i % 3 == 0 else .10, floors * fh), "metal", pale if i % 3 == 0 else steel, "shell", r)
    M.poly([(x0, 0, g0), (x0, d, g0), (-x0, d, g0), (-x0, 0, g0)], "plaster", pale)
    M.poly([(x0, 0, .03), (-x0, 0, .03), (-x0, d, .03), (x0, d, .03)], "tiles", lin("#dfe3e2"))
    M.box((0, d / 2, g0 / 2), (10, 9, g0), "marble", lin("#b7a58a"))
    M.box((0, 4.2, .55), (5, .8, 1.1), "marble", lin("#33434b"))
    for x in (-7, 0, 7):
        M.box((x, 3, g0 - .06), (2.4, .12, .06), "lightbox", WHITE)
    M.box((0, -1.4, 4.4), (11, 3.0, .18), "metal", steel)
    for x in (-5, 5):
        M.tube([(x, -2.6, 0), (x, -2.6, 4.4)], .09, "chrome", STEEL, 8, "shell")
    M.sign((-4.2, -2.95, 4.5), X, 8.4, 1.3, "sign_b", 14, depth=.12)
    parapet(M, [(x0, 0), (-x0, 0), (-x0, d), (x0, d)], top, 1.4, steel, "metal")
    M.poly([(x0, 0, top + .02), (-x0, 0, top + .02), (-x0, d, top + .02), (x0, d, top + .02)], "concrete", lin("#9aa0a0"))
    M.box((2, d * .55, top + 2), (9, 8, 4), "metal", pale)
    for k in range(4):
        M.lathe((-7 + k * 2.4, d * .75, top), [(1.0, 0), (1.0, 1.3), (.9, 1.4), (0, 1.4)], "metal", lin("#8f999b"), 14, "shell")
    M.export(OUT, "office", collide=[((0, d / 2, g0 / 2), (w - 3.2, d - 3.2, g0)), ((0, d / 2, g0 + floors * fh / 2), (w, d, floors * fh))] + [((x, -2.6, 2), (.25, .25, 4)) for x in (-5, 5)])


def koli(seed, name, col, trim, door):
    """Koliwada house: one room over another, painted fresh each year after the rains, sea gear everywhere. 7 x 7.5 m."""
    M = Mesh(seed)
    w, d, g0, f1 = 7.0, 7.5, 2.9, 2.8
    col, trim, dc = lin(col), lin(trim), lin(door)
    x0, yb = -w / 2, 1.5  # verandah depth
    top = g0 + f1
    hs = [{"x": 1.0, "z": .1, "w": 1.0, "h": 2.1}, {"x": 3.0, "z": .95, "w": 1.1, "h": 1.1}, {"x": 5.2, "z": .95, "w": 1.0, "h": 1.1}]
    wall(M, (x0, yb, 0), X, w, g0, hs, "plaster", col)
    for a in hs:
        p = Vector((x0 + a["x"], yb, a["z"]))
        if a["h"] > 2:
            M.box(p + Vector((.5, .12, 1.05)), (1.0, .05, 2.1), "wood", dc)
            for zz in (.55, 1.5):
                M.box(p + Vector((.5, .08, zz)), (.7, .03, .7), "wood", trim, "detail")
        else:
            window(M, p, X, a["w"], a["h"], frame="#f2ead6", grille="#3f5f6a", chajja=False, wallcol=trim)
    M.box((0, yb - .04, .25), (w, .06, .5), "plaster", trim)
    hs = [{"x": .9, "z": .8, "w": 1.1, "h": 1.2}, {"x": 2.9, "z": .05, "w": .95, "h": 2.05}, {"x": 5.0, "z": .8, "w": 1.1, "h": 1.2}]
    wall(M, (x0, yb - .0, g0), X, w, f1, hs, "plaster", trim if seed % 2 else col)
    for a in hs:
        p = Vector((x0 + a["x"], yb, g0 + a["z"]))
        if a["h"] > 1.5:
            M.box(p + Vector((.47, .12, 1.0)), (.95, .05, 2.05), "wood", dc)
        else:
            window(M, p, X, a["w"], a["h"], frame="#f2ead6", grille=None, wallcol=trim)
    for o, u, L in (((-x0, yb, 0), Y, d - yb), ((-x0, d, 0), -X, w), ((x0, d, 0), -Y, d - yb)):
        for z, h in ((0, g0), (g0, f1)):
            n = 2
            h2 = holes_row(L, n, .9, 1.0, 1.0, 1.0)
            wall(M, Vector(o) + Z * z, u, L, h, h2, "plaster", col)
            for a in h2:
                window(M, Vector(o) + Vector(u) * a["x"] + Z * (z + a["z"]), u, a["w"], a["h"], frame="#f2ead6", grille="#5a6a66" if M.r.random() < .5 else None, chajja=False, wallcol=trim)
    M.box((0, yb / 2, .07), (w, yb, .14), "concrete", lin("#b9ac98"))  # otla, the raised step everyone sits on
    M.box((0, yb / 2 + .05, g0 - .05), (w + .2, yb + .1, .14), "concrete", trim)
    for x in (x0 + .12, 0, -x0 - .12):
        M.tube([(x, .1, .1), (x, .1, g0)], .06, "wood", dc, 7, "shell")
    railing(M, (x0 + .1, .08, g0 + .03), (-x0 - .1, .08, g0 + .03), .9, .16, "wood", door, thick=.03)
    for s, f in ((-1, (d + .4)), (1, 0)):
        pass
    rows = [[(x0 - .35 + (w + .7) * i / 10, y, top + z) for i in range(11)] for y, z in ((-.45, .05), (d * .5, 1.35), (d + .35, .15))]
    rust = "corrugated_rust" if seed % 3 == 0 else "corrugated"
    M.grid(rows, "roof_tiles" if seed % 3 == 1 else rust, lin("#c97a58") if seed % 3 == 1 else (WHITE if rust != "corrugated" else lin("#8fb3bd")), smooth=False)
    M.grid([[Vector(p) - Z * .06 for p in r] for r in rows], "wood", lin("#4a3524"), smooth=False, flip=True)
    for x in (x0, -x0):
        g = [(x, yb, top - .02), (x, d, top - .02), (x, d, top + .13), (x, d * .5, top + 1.32), (x, yb, top + .42)]
        M.poly(g if x > 0 else g[::-1], "plaster", col)
    M.poly([(x0, yb, top - .02), (-x0, yb, top - .02), (-x0, yb, top + .42), (x0, yb, top + .42)], "plaster", col)
    washing(M, (x0 + .2, .05, g0 + 2.1), X, w - .4)
    if M.r.random() < .7:
        water_tank(M, (1.6, d + .0 - 1.4, top + .5))
    for k in range(3):  # pots, floats, a folded net
        ball(M, (x0 + .6 + k * .34, .5, .34), .16, ("#e8641b", "#f2c230", "#e8e2d2")[k], "plastic", layer="detail")
    M.box((1.6, .55, .26), (1.3, .6, .26), "cloth", lin("#2f7f86"), "detail")
    for k in range(2):
        plant(M, (2.6 + k * .4, .35, .14), 1.2)
    M.lathe((-.4, .55, .14), [(0, 0), (.2, 0), (.24, .34), (.25, .36), (0, .34)], "plastic", lin(M.r.choice(("#2b62a8", "#c8432f", "#2f8f5a"))), 12)
    M.export(OUT, name, collide=[((0, (yb + d) / 2, top / 2), (w, d - yb, top)), ((0, yb / 2, .07), (w, yb, .14))])


def stand():
    """Plank stand for the kabaddi crowd, with a printed backdrop. 14 x 4.2 m."""
    M = Mesh(233)
    w = 14.0
    for k in range(5):
        y, z = .4 + k * .75, .35 + k * .40
        M.box((0, y, z), (w, .42, .06), "wood", lin("#8a6238"))
        M.box((0, y + .38, z - .30), (w, .30, .05), "wood", lin("#6f4d2b"))
        for x in np.linspace(-w / 2 + .2, w / 2 - .2, 8):
            M.tube([(x, y, 0), (x, y, z)], .035, "metal", lin("#7d8688"), 6, "shell", False)
    for x in np.linspace(-w / 2 + .2, w / 2 - .2, 5):
        M.tube([(x, 4.1, 0), (x, 4.1, 5.0)], .05, "wood", lin("#a78850"), 6, "shell")
        M.tube([(x, 4.1, .4), (x, .4, .3)], .03, "metal", lin("#7d8688"), 5)
    cs = ("#f26a1b", "#f5f0dc", "#2e9e5b")
    M.grid([[(-w / 2 + w * i / 28, 4.05 + .05 * math.sin(i * 1.9), 2.6 + z) for i in range(29)] for z in (0, 1.2, 2.3)], "cloth", lambda i, j: lin(cs[(i // 2) % 3]), smooth=True)
    M.sign((-4.5, 3.96, 3.2), X, 9.0, 1.5, "sign_b", 15, depth=.03)
    M.export(OUT, "stand", collide=[((0, .4 + k * .75, (.35 + k * .4) / 2), (w, .75, .35 + k * .4)) for k in range(5)] + [((0, 4.1, 2), (w, .1, 4))])


# ------------------------------------------------------------------ props


def boat():
    """Koli fishing boat drawn up on the sand, 9 m. Bow towards -Y."""
    M = Mesh(241)
    L, stations = 9.0, 15
    hull, stripe, inner = lin("#1f6f9a"), lin("#f2b01e"), lin("#7a5636")
    rings = []
    for i in range(stations):
        t = i / (stations - 1)
        y = -L / 2 + L * t
        beam = 1.25 * (math.sin(math.pi * min(1, t * .80 + .06)) ** .65)
        sheer = 1.25 + .95 * (1 - t) ** 2.6 + .30 * t ** 3
        keel = .10 + .85 * max(0, 1 - t * 3.2) ** 2 + .10 * t
        sec = []
        for k in range(9):
            a = math.pi * k / 8
            s = math.cos(a)
            c = math.sin(a)
            sec.append(Vector((beam * abs(s) ** .75 * (1 if s >= 0 else -1), y, sheer - (sheer - keel) * c ** .8)))
        rings.append(sec)
    paint = lambda i, j: stripe if i in (0, 7) else (lin("#e9e2d0") if i in (1, 6) else hull)
    M.grid(rings, "wood", paint)
    M.grid([[p.lerp(Vector((0, p.y, p.z + .06)), .07) for p in r] for r in rings], "wood", inner, flip=True)
    for s in (0, 8):
        M.tube([r[s] for r in rings], .055, "wood", lin("#c8201c"), 6, "shell")
    M.poly(rings[-1], "wood", stripe)
    M.poly(rings[-1][::-1], "wood", inner)
    for y in (-2.2, -.6, 1.0, 2.6):
        M.box((0, y, 1.02), (2.1, .28, .06), "wood", lin("#9a7446"))
    M.box((0, 2.9, 1.65), (1.3, 1.5, 1.2), "wood", lin("#e9e2d0"))
    M.box((0, 2.9, 2.30), (1.6, 1.9, .10), "wood", lin("#c8201c"))
    for s in (-1, 1):
        M.poly([(s * .66, 2.5, 1.6), (s * .66, 3.3, 1.6), (s * .66, 3.3, 2.1), (s * .66, 2.5, 2.1)][::s], "glassware", lin("#9fb8bd"))
    M.tube([(0, -1.4, .9), (0, -1.4, 4.8)], .05, "wood", lin("#a78850"), 7, "shell")
    M.tube([(0, -1.4, 4.6), (0, -4.3, 2.3)], .01, "rubber", DK, 4)
    M.tube([(0, -1.4, 4.6), (0, 3.6, 2.4)], .01, "rubber", DK, 4)
    for k in range(9):
        p = Vector((0, -1.4, 4.6)).lerp(Vector((0, -4.3, 2.3)), (k + .5) / 9)
        for f in (1, -1):
            q = [p - Y * .12, p + Y * .12, p - Z * .3]
            M.poly(q if f > 0 else q[::-1], "cloth", lin(("#f26a1b", "#f7c52b", "#2e9e5b", "#d8345f")[k % 4]), layer="detail")
    heap(M, (0, .2, 1.05), .5, .3, .13, ("#2f7f86", "#2b9aa0", "#1f5f66"), 2)
    for s in (-1, 1):
        ball(M, (s * 1.28, 1.6, 1.05), .16, "#e8641b")
        M.tube([(s * .9, -1, .55), (s * 1.5, -1, .0)], .06, "wood", lin("#6b4b2f"), 6, "shell")
        M.tube([(s * .9, 2, .50), (s * 1.5, 2, .0)], .06, "wood", lin("#6b4b2f"), 6, "shell")
    M.export(KIT, "boat", collide=[((0, 0, .9), (2.2, 8.4, 1.8))])


def fish_rack():
    """Bamboo frame of bombil drying in the sun. 5 x 1.2 m, long side along X."""
    M = Mesh(243)
    bam = lin("#b89a5a")
    for x in (-2.4, 0, 2.4):
        for s in (-1, 1):
            M.tube([(x, s * .75, 0), (x, -s * .05, 2.35)], .035, "wood", bam, 6, "shell")
    for z, y in ((2.25, 0), (1.65, .24), (1.65, -.24), (1.1, .46), (1.1, -.46)):
        M.tube([(-2.6, y, z), (2.6, y, z)], .028, "wood", bam, 6, "shell")
        for k in range(46):
            x = -2.45 + k * .107
            l = M.r.uniform(.24, .34)
            c = lin(M.r.choice(("#d9c7a8", "#c9b08a", "#e2d6bd")))
            t = M.r.uniform(-.04, .04)
            for f in (1, -1):
                q = [(x - .022, y, z - .02), (x + .022, y, z - .02), (x + .03 + t, y, z - l * .5), (x + t * 1.6, y, z - l), (x - .03 + t, y, z - l * .5)]
                M.poly(q if f > 0 else q[::-1], "leaf_flat", c, [(0, 0)] * 5, "detail")
    M.lathe((1.6, 1.1, 0), [(0, 0), (.32, 0), (.40, .26), (.38, .27), (0, .20)], "wood", lin("#a9834b"), 14)
    M.export(KIT, "fish_rack", collide=[((0, 0, .9), (4.9, 1.0, 1.8))])


def net_heap():
    M = Mesh(247)
    for c, (px, py, r, h) in zip(("#1f7f86", "#2b9aa0", "#c96a2a"), ((0, 0, 1.0, .65), (1.1, .4, .75, .5), (-.9, .6, .6, .38))):
        rings = []
        for k in range(6):
            t = k / 5
            rings.append([Vector((px + r * (1 - t ** 1.6) * math.cos(a) * (1 + .12 * math.sin(a * 5 + k)), py + r * (1 - t ** 1.6) * math.sin(a) * (1 + .12 * math.cos(a * 4 + k)), h * t * (1 + .1 * math.sin(a * 3)))) for a in np.linspace(0, TAU, 19)])
        M.grid(rings, "cloth", lambda i, j: lin(c) if (i + j) % 2 else tuple(v * .72 for v in lin(c)[:3]) + (1,))
    for k in range(14):
        a = k * 2.4
        ball(M, (math.cos(a) * .85, math.sin(a) * .8, .14 + .22 * (k % 3)), .075, ("#e8641b", "#f2f0e6")[k % 2])
    M.export(KIT, "net_heap")


def tetrapods():
    """A clump of concrete tetrapods breaking the swell."""
    M = Mesh(251)
    for k in range(6):
        c = Vector((M.r.uniform(-2.2, 2.2), M.r.uniform(-4.6, 4.6), M.r.uniform(.1, .9)))
        q = Matrix.Rotation(M.r.uniform(0, TAU), 3, "Z") @ Matrix.Rotation(M.r.uniform(0, 2), 3, "X")
        g = lin(M.r.choice(("#8f8d84", "#7f8078", "#9b978b")))
        for v in ((0, 0, 1), (.943, 0, -.333), (-.471, .816, -.333), (-.471, -.816, -.333)):
            u = q @ Vector(v)
            M.tube([c, c + u * .55, c + u * 1.35], [.52, .46, .32], "concrete", g, 9, "shell")
    M.export(KIT, "tetrapods", collide=[((0, 0, .6), (4.6, 9.5, 2.0))])


def bandstand():
    """Cast-iron bandstand, the middle of the garden. 7 m across."""
    M = Mesh(257)
    n, r = 8, 3.3
    iron, tc = lin("#1f5f4f"), lin("#b9674a")
    P = lambda k, rr, z: Vector((rr * math.cos(TAU * (k + .5) / n), rr * math.sin(TAU * (k + .5) / n), z))
    M.prism([tuple(P(k, r + .5, 0)[:2]) for k in range(n)], 0, .62, "marble", lin("#cfc5ae"), top="tiles")
    M.prism([tuple(P(k, r + .95, 0)[:2]) for k in range(n)], 0, .30, "marble", lin("#cfc5ae"))
    for k in range(n):
        a = P(k, r, .62)
        M.lathe(a, [(.16, 0), (.16, .2), (.07, .34), (.06, 2.3), (.13, 2.45), (.13, 2.6), (0, 2.6)], "metal", iron, 10, "shell")
        b = P(k + 1, r, .62)
        if k not in (1, 5):
            railing(M, a, b, .85, .16, "metal", "#1f5f4f")
        for s, (p, q) in ((1, (a, b)), (-1, (b, a))):
            m = p.lerp(q, .22)
            M.tube([p + Z * 1.9, p.lerp(q, .05) + Z * 2.25, m + Z * 2.5], .03, "metal", iron, 5)
        for i in range(12):
            t = (i + .5) / 12
            M.box(a.lerp(b, t) + Z * 2.42, (.05, .05, .22), "metal", iron, "detail")
        e0, e1 = P(k, r + .9, 3.15), P(k + 1, r + .9, 3.15)
        m0, m1 = P(k, r * .42, 4.45), P(k + 1, r * .42, 4.45)
        M.poly([e0, e1, m1, m0], "roof_tiles", tc)
        M.poly([m0, m1, Vector((0, 0, 5.6))], "roof_tiles", tc)
        M.poly([e1, e0, m0, m1], "wood", lin("#e9e0c8"))
        M.tube([e0, m0, Vector((0, 0, 5.6))], .06, "roof_tiles", tc, 6, "shell")
        M.tube([e0, e1], .05, "metal", iron, 6, "shell")
    M.lathe((0, 0, 5.5), [(.16, 0), (.2, .1), (.06, .3), (.12, .5), (.03, .8), (0, 1.1)], "brass", lin("#c99a3a"), 10, "shell")
    M.box((0, 0, 4.2), (.5, .5, .08), "lightbox", lin("#ffe3ac"))
    M.export(KIT, "bandstand", collide=[((0, 0, .31), (7.0, 7.0, .62))] + [(tuple(P(k, r, 1.9)), (.25, .25, 2.6)) for k in range(n)])


def canopy():
    """Bolts of cloth strung over a bazaar lane. 20 m along X, 5 m across, 4 m up."""
    M = Mesh(263)
    cols = ("#c8201c", "#f2b01e", "#1c7c3c", "#1d5fa8", "#8c2a7a", "#e0701c", "#f4f1e6", "#0f6b5c", "#d8345f")
    x, k = -10.0, 0
    while x < 9.4:
        bw = M.r.uniform(1.3, 2.4)
        z0, sag = M.r.uniform(3.9, 4.5), M.r.uniform(.35, .8)
        rows = [[(x + bw * i / 5 + .08 * math.sin(t * 9 + i), -2.6 + 5.2 * t, z0 - sag * math.sin(math.pi * t) + .05 * math.sin(i * 2.1 + t * 5)) for i in range(6)] for t in np.linspace(0, 1, 9)]
        M.grid(rows, "cloth", lin(cols[(k * 4) % 9]), smooth=True)
        if k % 3 == 1:  # one length hangs down for touching
            y = M.r.choice((-2.3, 2.3))
            M.grid([[(x + .9 * i / 6, y + .05 * math.sin(i * 1.8 + t), z0 - .2 - 2.1 * t) for i in range(7)] for t in (0, .4, .8, 1)], "cloth", lin(cols[(k * 4 + 2) % 9]), layer="shell")
        x += bw + M.r.uniform(.15, .7)
        k += 1
    for y in (-2.6, 2.6):
        M.tube([(-10, y, 4.4), (0, y, 4.2), (10, y, 4.4)], .015, "rubber", DK, 4, "shell")
    for x in range(-8, 10, 4):
        M.tube([(x, 0, 4.3), (x, 0, 3.15)], .006, "rubber", DK, 3)
        ball(M, (x, 0, 3.02), .09, "#ffdf9e", "lightbox", layer="shell")
    M.export(KIT, "canopy")


def bhel_cart():
    M = Mesh(269)
    wheel_cart(M, 1.8, 1.0, .82, "#0b6e8f")
    M.box((-.35, .1, 1.18), (.95, .62, .62), "glassware", lin("#cfe3e3"))
    for s in (-1, 1):
        for q in (-1, 1):
            M.box((-.35 + s * .47, .1 + q * .30, 1.18), (.03, .03, .64), "chrome", STEEL)
    heap(M, (-.35, .1, .88), .40, .24, .045, ("#e6c98a", "#d9b56a", "#f0dca8"), 4)
    for k, c in enumerate(("#7a2a12", "#2e7d32", "#b9471c")):
        M.lathe((.35 + k * .2, -.2, .86), [(0, 0), (.07, 0), (.08, .16), (.06, .18), (0, .18)], "chrome", STEEL, 10)
        M.lathe((.35 + k * .2, -.2, 1.02), [(.055, 0), (0, .003)], "plastic", lin(c), 10)
    heap(M, (.5, .2, .86), .3, .14, .055, ("#c8432f", "#b5301f", "#d9603a"), 2)
    for x in (-.85, .85):
        for y in (-.46, .46):
            M.tube([(x, y, .86), (x, y, 2.2)], .018, "metal", DK, 6, "shell")
    rows = [[(-1.15 + 2.3 * i / 10, y, 2.2 + z - .03 * abs(math.sin(i * 1.7))) for i in range(11)] for y, z in ((-.95, -.12), (-.3, .18), (.5, .10))]
    M.grid(rows, "cloth", lambda i, j: lin("#0b6e8f") if i % 2 else lin("#fff7df"))
    M.sign((-.92, -.54, 1.52 - .92 + .02), X, 1.84, .26, "sign_b", 10, depth=.02)
    M.sign((-.9, -.98, 2.0), X, 1.8, .32, "sign_b", 10, depth=.02)
    M.tube([(0, 0, 2.3), (0, 0, 1.95)], .006, "rubber", DK, 3)
    ball(M, (0, 0, 1.9), .06, "#ffdf9e", "lightbox", layer="shell")
    M.export(KIT, "bhel_cart", collide=[((0, 0, .5), (1.9, 1.1, 1.0))], empties={"Vendor": (0, .85, 0), "Customer": (0, -1.1, 0)})


def booth():
    """Bus controller's kiosk: a window, a bench, a light that is always on."""
    M = Mesh(271)
    red, cream = lin("#b7232a"), lin("#efe6cf")
    w, d, h = 1.9, 1.6, 2.5
    hs = [{"x": .25, "z": 1.0, "w": 1.4, "h": .95, "reveal": .08}]
    for o, u, L, hh in (((-w / 2, -d / 2, .1), X, w, hs), ((w / 2, -d / 2, .1), Y, d, [{"x": .3, "z": 1.0, "w": 1.0, "h": .95, "reveal": .08}]), ((w / 2, d / 2, .1), -X, w, []), ((-w / 2, d / 2, .1), -Y, d, [{"x": .3, "z": 1.0, "w": 1.0, "h": .95, "reveal": .08}])):
        wall(M, o, u, L, h, hh, "metal", red)
        q = Vector(u).cross(Z)
        for a in hh:
            p = Vector(o) + Vector(u) * a["x"] + Z * a["z"] - q * .06
            M.poly([p, p + Vector(u) * a["w"], p + Vector(u) * a["w"] + Z * a["h"], p + Z * a["h"]], "glassware", lin("#cfe3e3"))
        M.box(Vector(o) + Vector(u) * L / 2 + q * .012 + Z * .85, (L, .03, .10) if abs(u.x) > .5 else (.03, L, .10), "paint", cream)
    M.box((0, 0, .05), (w + .3, d + .3, .10), "concrete", lin("#b9ac98"))
    M.box((0, -.12, h + .16), (w + .6, d + .8, .10), "metal", cream)
    M.sign((-w / 2 - .2, -d / 2 - .50, h + .2), X, w + .4, .52, "sign_b", 9, depth=.06)
    M.box((0, -d / 2 - .14, 1.06), (1.5, .30, .04), "wood", lin("#7b5532"))
    M.box((0, 0, h - .02), (1.0, .14, .05), "lightbox", WHITE)
    M.box((0, .45, .95), (1.4, .45, .04), "wood", lin("#7b5532"))
    M.box((1.75, -.45, .45), (1.3, .34, .05), "wood", lin("#7b5532"))
    for x in (1.25, 2.25):
        M.box((x, -.45, .22), (.06, .30, .42), "metal", DK)
    M.tube([(-w / 2 - .25, -d / 2, 0), (-w / 2 - .25, -d / 2, 3.1)], .03, "metal", red, 7, "shell")
    M.sign((-w / 2 - .55, -d / 2 - .03, 2.55), X, .6, .45, "sign_bits", 4, 4, 4, .02)
    M.export(KIT, "booth", collide=[((0, 0, 1.3), (w, d, 2.6)), ((1.75, -.45, .25), (1.3, .34, .5))], empties={"Vendor": (0, .1, .1)})


def gate():
    """College gateway: stone piers, iron leaves folded back, a name across the top. 15 m wide."""
    M = Mesh(277)
    st, trim = lin("#b79c74"), lin("#efe3c6")
    for x in (-7.2, -3.2, 3.2, 7.2):
        big = abs(x) < 4
        hh = 4.6 if big else 2.8
        M.box((x, 0, hh / 2), (1.0, 1.0, hh), "plaster_worn", st)
        M.box((x, 0, hh + .1), (1.3, 1.3, .25), "plaster", trim)
        M.lathe((x, 0, hh + .2), [(.30, 0), (.42, .2), (.42, .4), (.1, .75), (0, .8)], "plaster", trim, 12, "shell")
    M.box((0, 0, 4.35), (5.4, .5, .5), "plaster_worn", st)
    M.sign((-3.0, -.32, 4.7), X, 6.0, 1.5, "sign_b", 8, depth=.1)
    for s in (-1, 1):
        railing(M, (s * 6.7, 0, 0), (s * 3.7, 0, 0), 2.1, .13, "metal", "#26241f", thick=.028)
        railing(M, (s * 2.65, 0, .05), (s * 2.65, 2.4, .05), 2.6, .13, "metal", "#26241f", thick=.03)
    M.export(KIT, "gate", collide=[((x, 0, 1.6), (1.0, 1.0, 3.2)) for x in (-7.2, -3.2, 3.2, 7.2)] + [((s * 5.2, 0, 1), (3.0, .15, 2)) for s in (-1, 1)])


ALL = dict(college=college, mill=mill, chimney=chimney, office=office, koli0=lambda: koli(303, "koli0", "#e8a33d", "#2b7f8c", "#1f4f7a"), koli1=lambda: koli(304, "koli1", "#4fa3b5", "#f2e2bd", "#a8322a"),
           koli2=lambda: koli(305, "koli2", "#d9607a", "#f4d35e", "#2f6f4a"), stand=stand, boat=boat, fish_rack=fish_rack, net_heap=net_heap, tetrapods=tetrapods, bandstand=bandstand, canopy=canopy, bhel_cart=bhel_cart, booth=booth, gate=gate)
if __name__ == "__main__":
    import traceback
    want = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for k in want or ALL:
        try:
            ALL[k]()
        except Exception:
            print("FAILED", k)
            traceback.print_exc()

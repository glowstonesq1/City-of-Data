"""Mumbai buildings. Blender -b --factory-startup -P buildings.py -- [name ...]
Front faces -Y (Godot +Z). Origin: centre of the front edge at pavement level; the building extends to +Y."""
import math
import os
import sys

import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import (TAU, WHITE, X, Y, Z, Mesh, aircon, dish, lin, pipe, plant, railing, shop, wall, washing, water_tank, window)

OUT = "environments/buildings"


def holes_row(w, n, ww, hh, sill, margin=.9):
    gap = (w - 2 * margin - n * ww) / max(1, n - 1) if n > 1 else 0
    x0 = margin if n > 1 else (w - ww) / 2
    return [{"x": x0 + i * (ww + gap), "z": sill, "w": ww, "h": hh} for i in range(n)]


def plain_side(M, o, u, w, floors, z0, fh, col, n=2, grille="#5a6a66", ac=.35, pipes=True, mat="plaster", ww=1.1, frame="#e8e2d2"):
    for f in range(floors):
        hs = holes_row(w, n, ww, 1.25, .95, 1.3)
        p = Vector(o) + Z * (z0 + f * fh)
        wall(M, p, u, w, fh, hs, mat, col)
        for h in hs:
            window(M, p + Vector(u) * h["x"] + Z * h["z"], u, h["w"], h["h"], frame=frame, grille=grille if M.r.random() < .75 else None, wallcol=col)
            if M.r.random() < ac:
                aircon(M, p + Vector(u) * (h["x"] + h["w"] + .65) + Z * .75, u)
    if pipes:
        for x in (.35, w - .4, w / 2):
            pipe(M, o, u, x, 0, z0 + floors * fh - .2, .055 if x != w / 2 else .04, M.r.choice(("#8f8a80", "#6f7a6f", "#b5ada0")))


def parapet(M, outline, z, h, col, mat="plaster"):
    """Low wall round a roof outline (counter-clockwise), with a coping."""
    n = len(outline)
    for i in range(n):
        a, b = Vector((*outline[i], z)), Vector((*outline[(i + 1) % n], z))
        d = b - a
        u = d.normalized()
        from mathutils import Matrix
        q = Matrix((u, u.cross(Z) * -1, Z)).transposed()
        M.box(a + d / 2 + Z * h / 2 - u.cross(Z) * .06, (d.length, .12, h), mat, col, "shell", q)
        M.box(a + d / 2 + Z * (h + .03) - u.cross(Z) * .06, (d.length + .1, .22, .07), "concrete", col, "shell", q)


def roof_clutter(M, w, d, z, tanks=2, seed=0):
    for i in range(tanks):
        water_tank(M, (M.r.uniform(-w * .3, w * .3), d * M.r.uniform(.35, .8), z), "sintex" if M.r.random() < .75 else "rcc")
    M.box((w * .22, d * .55, z + 1.3), (3.0, 3.4, 2.6), "plaster", lin("#d8d2c4"))
    M.box((w * .22, d * .55, z + 2.68), (3.4, 3.8, .16), "concrete", lin("#c9c3b5"))
    M.box((w * .22, d * .55 - 1.72, z + 1.05), (.9, .06, 2.0), "wood", lin("#3f6f7a"))
    for i in range(M.r.randint(2, 5)):
        dish(M, (M.r.uniform(-w * .45, w * .45), M.r.uniform(.6, d * .3), z + .9))
    for x in (-w * .4, -w * .05):
        M.tube([(x, d * .7, z), (x, d * .7, z + 2.0)], .025, "metal", lin("#777777"), 5)
    washing(M, (-w * .4, d * .7, z + 1.95), X, w * .35)


def chawl():
    """G+3 chawl: open timber galleries, posts, tiled roof. 24 x 10 m."""
    M = Mesh(11)
    w, d, floors, fh = 24.0, 10.0, 3, 3.1
    g0, gal, bays = 3.6, 1.6, 8
    col, trim = lin("#d8b98a"), lin("#4f6f5a")
    x0 = -w / 2
    bw = w / bays
    kinds = ["general", "closed", "salon", "general", "cafe", "closed", "cloth", "general"]
    signs = [2, 14, 3, 12, 6, 11, 9, 18]
    for i in range(bays):
        k = kinds[i]
        shop(M, (x0 + i * bw, gal - .0, 0), X, bw, g0, signs[i], "closed" if k == "closed" else "open", None, k if k != "closed" else "general")
    top = g0 + floors * fh
    for s, u, o in ((-1, -Y, (x0, d, 0)), (1, Y, (-x0, gal, 0))):
        plain_side(M, o, u, d - gal, 1, 0, g0, col, 1, ac=0, pipes=False)
        plain_side(M, o, u, d - gal, floors, g0, fh, col, 2, ac=.2)
    plain_side(M, (-x0, d, 0), -X, w, 1, 0, g0, col, 4, ac=0, pipes=False)
    plain_side(M, (-x0, d, 0), -X, w, floors, g0, fh, col, 8, ac=.25)
    for f in range(floors + 1):
        z = g0 + f * fh
        if f < floors:
            M.box((0, gal / 2, z - .07), (w + .2, gal + .1, .16), "concrete", lin("#b9ab90"))
            M.box((0, -.02, z - .16), (w + .24, .08, .30), "wood", trim)
            for i in range(bays * 2 + 1):  # joist ends
                M.box((x0 + i * bw / 2, .12, z - .22), (.09, .34, .14), "wood", lin("#5b4028"), "detail")
            hs = []
            for i in range(bays):
                hs += [{"x": i * bw + .35, "z": .02, "w": .9, "h": 2.1, "kind": "door"}, {"x": i * bw + 1.65, "z": .95, "w": .95, "h": 1.15, "kind": "win"}]
            tint = lin(M.r.choice(("#cfe0d2", "#e9d9a6", "#c7d6e0")))
            wall(M, (x0, gal, z), X, w, fh, hs, "plaster", tint)
            for h in hs:
                p = Vector((x0 + h["x"], gal, z + h["z"]))
                if h["kind"] == "win":
                    window(M, p, X, h["w"], h["h"], frame="#4d7c74", grille="#4d5f58", chajja=False, wallcol=tint)
                else:
                    c = lin(M.r.choice(("#3d7a78", "#7a3b2a", "#4a6a3a", "#2f5f8a")))
                    if M.r.random() < .4:  # open door with a curtain
                        M.box(p + Vector((.45, .9, 1.05)), (.9, .05, 2.1), "plaster", lin("#3a352e"))
                        rows = [[p + Vector((.02 + .86 * k / 8, .10 + .035 * math.sin(k * 2.2), 2.0 - t * 1.75)) for k in range(9)] for t in (0, .5, 1)]
                        M.grid(rows, "cloth", lin(M.r.choice(("#c25b3a", "#3a6ea5", "#d9a441", "#8b3a62"))), layer="detail", flip=True)
                    else:
                        M.box(p + Vector((.45, .13, 1.05)), (.9, .05, 2.1), "wood", c)
                        for zz in (.5, 1.5):
                            M.box(p + Vector((.45, .10, zz)), (.62, .03, .7), "wood", c, "detail")
                    M.sign(p + Vector((.25, 0, 2.16)), X, .4, .16, "sign_bits", M.r.randrange(8, 12), 4, 4, .03, "detail")
            for i in range(bays):  # everyday life on the gallery
                a, b = (x0 + i * bw + .06, .05, z), (x0 + (i + 1) * bw - .06, .05, z)
                railing(M, a, b, .98, .115, "wood", "#4f6f5a", thick=.035, top=.07)
                if M.r.random() < .62:
                    washing(M, (x0 + i * bw + .1, .02, z + (1.95 if M.r.random() < .5 else 1.0)), X, bw - .2)
                if M.r.random() < .5:
                    plant(M, (x0 + i * bw + .5, .30, z + .02), 1.1)
                if M.r.random() < .45:
                    M.lathe((x0 + i * bw + 2.3, gal - .35, z + .02), [(0, 0), (.16, 0), (.19, .30), (.20, .32), (0, .30)], "plastic", lin(M.r.choice(("#2b62a8", "#c8432f", "#2f8f5a"))), 12)
        for i in range(bays + 1):
            h0 = 0 if f == 0 else g0 + (f - 1) * fh
            h1 = z
            x = x0 + min(max(i * bw, .10), w - .10)
            M.box((x, .10, (h0 + h1) / 2), (.16, .16, h1 - h0), "wood", trim)
            if f:
                for s in (-1, 1):  # brackets
                    if 0 < i < bays or (i == 0 and s > 0) or (i == bays and s < 0):
                        M.poly([(x, .10, h1 - .75), (x + s * .55, .10, h1 - .22), (x + s * .40, .10, h1 - .22), (x, .10, h1 - .58)], "wood", trim, layer="detail")
                        M.poly([(x, .11, h1 - .58), (x + s * .40, .11, h1 - .22), (x + s * .55, .11, h1 - .22), (x, .11, h1 - .75)], "wood", trim, layer="detail")
    # Mangalore-tile hipped roof
    e, r = .7, 2.5
    a, b, c_, d_ = (x0 - e, -e, top), (-x0 + e, -e, top), (-x0 + e, d + e, top), (x0 - e, d + e, top)
    r0, r1 = (x0 + 4.2, d / 2, top + r), (-x0 - 4.2, d / 2, top + r)
    tc = lin("#d08a66")
    for q in ((a, b, r1, r0), (c_, d_, r0, r1), (b, c_, r1), (d_, a, r0)):
        M.poly(q, "roof_tiles", tc)
        M.poly([Vector(p) - Z * .10 for p in reversed(q)], "wood", lin("#4a3524"))
    M.tube([r0, r1], .13, "roof_tiles", tc, 8, "shell")
    for p, q in ((a, r0), (b, r1), (c_, r1), (d_, r0)):
        M.tube([p, q], .11, "roof_tiles", tc, 7, "shell")
    for p, q in ((a, b), (b, c_), (c_, d_), (d_, a)):
        M.tube([Vector(p) - Z * .04, Vector(q) - Z * .04], .08, "metal", lin("#6a6f6a"), 6, "shell")
    # outside stair at the right-hand end
    sx = -x0 + .2
    for f in range(floors):
        z = (0 if f == 0 else g0 + (f - 1) * fh)
        rise = g0 if f == 0 else fh
        n = 14
        for k in range(n):
            t = k if f % 2 == 0 else n - 1 - k
            M.box((sx + .55, gal + .6 + t * .27, z + rise * (k + .5) / n), (1.1, .30, .06), "wood", lin("#6b4b2f"), "shell")
        y0, y1 = gal + .5, gal + .6 + n * .27
        p, q = (y0, y1) if f % 2 == 0 else (y1, y0)
        for x in (sx + .02, sx + 1.08):
            M.tube([(x, p, z + .05), (x, q, z + rise + .05)], .05, "wood", trim, 5, "shell")
            M.tube([(x, p, z + .95), (x, q, z + rise + .95)], .03, "wood", trim, 5, "shell")
        M.box((sx + .3, (y1 if f % 2 == 0 else y0), z + rise), (1.7, 1.0, .10), "wood", lin("#6b4b2f"))
    for x in (sx + .05, sx + 1.05):
        for y in (gal + .4, gal + .6 + 14 * .27):
            M.box((x, y, top / 2), (.12, .12, top), "wood", trim)
    M.export(OUT, "chawl", collide=[((0, (gal + d) / 2 + 1.4, top / 2), (w, d - gal - 2.8, top)), ((0, gal + 2.85, top / 2 + 1.9), (w, .3, top - 3.6))] +
             [((x0 + i * bw, gal + 1.4, 1.8), (.3, 2.8, 3.6)) for i in range(bays + 1)] +
             [((x0 + (i + .5) * bw, gal + .1, 1.8), (bw, .25, 3.6)) for i, k in enumerate(kinds) if k == "closed"] + [((sx + .55, gal + 2.5, 2), (1.2, 4.6, 4))])


def deco():
    """Art-deco Dadar/Matunga apartment: rounded balconies, speed lines, eyebrow shades. 18 x 14 m, G+4."""
    M = Mesh(23)
    w, d, floors, g0, fh = 18.0, 14.0, 4, 3.9, 3.2
    col, trim = lin("#ecd9ae"), lin("#b5533c")
    x0 = -w / 2
    for i, (k, s) in enumerate((("medical", 7), ("books", 5), ("closed", 19))):
        shop(M, (x0 + i * 4.2 + (4.6 if i == 2 else 0) + .3, 0, 0), X, 4.1, g0, s, "closed" if k == "closed" else "open", "#b5533c" if k == "books" else None, k if k != "closed" else "general")
    # entrance lobby between the shops
    ex = x0 + 8.75
    wall(M, (ex, 0, 0), X, 4.45, g0, [{"x": 1.2, "z": .0, "w": 2.0, "h": 2.7, "reveal": .5}], "plaster", col)
    M.box((ex + 2.2, .5, 1.35), (2.0, .06, 2.7), "wood", lin("#5a3a22"))
    for x in (.35, .95, 1.55):
        M.box((ex + 1.4 + x, .45, 1.45), (.40, .04, 1.9), "glass", (.4, .5, .6, .2))
    M.box((ex + 2.2, -.45, 2.95), (3.0, 1.3, .14), "concrete", trim)
    wall(M, (x0, 0, 0), X, .3, g0, [], "plaster", col)
    wall(M, (x0 + 17.4, 0, 0), X, .6, g0, [], "plaster", col)
    top = g0 + floors * fh
    plain_side(M, (-x0, 0, 0), Y, d, 1, 0, g0, col, 3, ac=0, pipes=False)
    plain_side(M, (-x0, 0, 0), Y, d, floors, g0, fh, col, 4, ac=.4)
    plain_side(M, (x0, d, 0), -Y, d, 1, 0, g0, col, 3, ac=0, pipes=False)
    plain_side(M, (x0, d, 0), -Y, d, floors, g0, fh, col, 4, ac=.4)
    plain_side(M, (-x0, d, 0), -X, w, 1, 0, g0, col, 4, ac=0, pipes=False)
    plain_side(M, (-x0, d, 0), -X, w, floors, g0, fh, col, 5, ac=.5)
    cx = ex + 2.2
    for f in range(floors):
        z = g0 + f * fh
        hs = [{"x": a, "z": s, "w": ww, "h": h} for a, s, ww, h in ((1.0, .05, 1.6, 2.2), (3.2, .9, 1.6, 1.35), (5.9, .9, 1.4, 1.35), (cx - x0 - .55, .5, 1.1, 2.0),
                                                                  (12.0 - .4, .9, 1.4, 1.35), (13.6, .9, 1.4, 1.35), (15.6, .05, 1.5, 2.2))]
        wall(M, (x0, 0, z), X, w, fh, hs, "plaster", col)
        for i, h in enumerate(hs):
            bal = i in (0, 6)
            window(M, (x0 + h["x"], 0, z + h["z"]), X, h["w"], h["h"], frame="#7a4a2c", grille="#6b7a74" if 0 < i < 6 and i != 3 and M.r.random() < .6 else None, chajja=not bal and i != 3, wallcol=trim)
        # wrap-round balconies with curved corners
        for s in (-1, 1):
            cxb = s * (w / 2 - 2.6)
            pts = []
            R = 1.25
            xa, xb = cxb - 2.6, cxb + 2.6
            if s > 0:
                xa, xb = w / 2 - 3.4, w / 2 + .55
            else:
                xa, xb = -w / 2 - .55, -w / 2 + 5.4
            outline = [(xb, .02), (xa, .02)]
            for c0, a0 in (((xa + R, -1.35 + R), math.pi), ((xb - R, -1.35 + R), 1.5 * math.pi)):
                outline += [(c0[0] + R * math.cos(a0 + t * math.pi / 2), c0[1] + R * math.sin(a0 + t * math.pi / 2)) for t in np.linspace(0, 1, 8)]
            M.prism(outline[::1], z - .12, z + .02, "concrete", trim, layer="shell")
            rim = [Vector((*p, 0)) for p in outline[2:]]
            rim = [Vector((xa, .02, 0))] + rim + [Vector((xb, .02, 0))]
            for z0, z1, off, c in ((.02, .70, 0, col), (.22, .28, .03, trim), (.42, .48, .03, trim)):
                def shift(i):
                    a, b = rim[max(i - 1, 0)], rim[min(i + 1, len(rim) - 1)]
                    t = (b - a).normalized()
                    return rim[i] + t.cross(Z) * off
                P = [shift(i) for i in range(len(rim))]
                M.grid([[p + Z * (z + z0) for p in P], [p + Z * (z + z1) for p in P]], "plaster", c, smooth=True)
                if off == 0:
                    I = [p - (rim[min(i + 1, len(rim) - 1)] - rim[max(i - 1, 0)]).normalized().cross(Z) * .12 for i, p in enumerate(rim)]
                    M.grid([[p + Z * (z + z0) for p in I], [p + Z * (z + z1) for p in I]], "plaster", c, smooth=True, flip=True)
                    M.grid([[p + Z * (z + z1) for p in P], [p + Z * (z + z1) for p in I]], "concrete", trim, smooth=False)
            for zz in (.82, .96):
                M.tube([p + Z * (z + zz) for p in rim], .022, "metal", lin("#4f6a62"), 5, "shell")
            for i in range(0, len(rim), 2):
                M.tube([rim[i] + Z * (z + .70), rim[i] + Z * (z + .96)], .016, "metal", lin("#4f6a62"), 5)
            if M.r.random() < .7:
                washing(M, (xa + .8, -.5, z + 2.3), X, 2.6)
            for _ in range(M.r.randint(1, 3)):
                plant(M, (M.r.uniform(xa + .6, xb - .6), -1.05, z + .03), 1.2)
        M.box((0, -.05, z - .06), (w + .1, .14, .10), "concrete", trim)
    # central fin with the building name
    M.box((cx, -.28, g0 + floors * fh / 2 + .9), (1.9, .5, floors * fh + 1.8), "plaster", trim, skip="")
    for k in range(3):
        M.box((cx - .55 + k * .55, -.56, g0 + floors * fh / 2 + 1.1), (.14, .10, floors * fh + 2.6), "plaster", col)
    parapet(M, [(x0, 0), (-x0, 0), (-x0, d), (x0, d)], top, 1.0, col)
    M.poly([(x0, 0, top + .02), (-x0, 0, top + .02), (-x0, d, top + .02), (x0, d, top + .02)], "concrete", lin("#a7a195"))
    roof_clutter(M, w, d, top, 2)
    M.export(OUT, "deco", collide=[((0, d / 2 + 1.4, top / 2), (w, d - 2.8, top)), ((0, 1.5, top / 2 + 1.5), (w, 3, top - 3)), ((ex + 2.2, 1.5, 2), (4.4, 3, 4)),
                                   ((x0 + 15.4, .3, 2), (4.1, .6, 4))] + [((x0 + .3 + i * 4.2, 1.5, 2), (.3, 3, 4)) for i in range(3)])


def society():
    """1980s co-operative housing society: G+7, box grilles, stains, a hundred air conditioners. 20 x 15 m."""
    M = Mesh(37)
    w, d, floors, fh = 20.0, 15.0, 7, 2.95
    g0 = 3.5
    col, band = lin("#cfc3ae"), lin("#8fa6a0")
    x0 = -w / 2
    top = g0 + floors * fh
    # stilt parking: columns, slab
    for x in np.linspace(x0 + .3, -x0 - .3, 6):
        for y in (.3, 5, 10, d - .3):
            M.box((x, y, g0 / 2), (.42, .42, g0), "concrete", lin("#bdb5a4"))
    M.poly([(x0, 0, g0 - .02), (x0, d, g0 - .02), (-x0, d, g0 - .02), (-x0, 0, g0 - .02)], "concrete", lin("#a9a294"))
    M.box((0, d / 2, g0 / 2), (5, 4, g0), "plaster", lin("#d9d2c2"))
    M.poly([(x0, 0, .02), (-x0, 0, .02), (-x0, d, .02), (x0, d, .02)], "tiles", lin("#b5afa4"))
    for f in range(floors):
        z = g0 + f * fh
        hs = [{"x": a, "z": s, "w": ww, "h": h} for a, s, ww, h in ((.8, .85, 1.9, 1.35), (3.6, 1.2, .7, .8), (5.2, .85, 1.9, 1.35), (9.2, .6, 1.6, 1.6),
                                                                  (12.9, .85, 1.9, 1.35), (15.7, 1.2, .7, .8), (17.3, .85, 1.9, 1.35))]
        wall(M, (x0, 0, z), X, w, fh, hs, "plaster", col)
        for i, h in enumerate(hs):
            p = Vector((x0 + h["x"], 0, z + h["z"]))
            if i == 3:  # stair jali
                for a in range(7):
                    M.box(p + Vector((.8, .09, .12 + a * .23)), (1.6, .10, .05), "concrete", band, "detail")
                for a in range(6):
                    M.box(p + Vector((.15 + a * .26, .09, .8)), (.05, .10, 1.6), "concrete", band, "detail")
                M.poly([p + Vector((0, .18, 0)), p + Vector((1.6, .18, 0)), p + Vector((1.6, .18, 1.6)), p + Vector((0, .18, 1.6))], "plaster", lin("#2b2a27"))
                continue
            window(M, p, X, h["w"], h["h"], grille=M.r.choice(("#7a8a86", "#5f6a5a", "#8a5a3a")) if i not in (1, 5) else None, wallcol=band)
            if i not in (1, 5) and M.r.random() < .62:
                aircon(M, p + Vector((h["w"] / 2 + M.r.uniform(-.3, .3), 0, -.48)), X)
            if i not in (1, 5) and M.r.random() < .4:
                washing(M, p + Vector((0, -.46, h["h"] - .05)), X, h["w"])
        M.box((0, -.04, z - .07), (w + .08, .12, .16), "concrete", band)
    for x in (3.3, 4.75, 8.6, 11.4, 15.4, 16.9):
        pipe(M, (x0, 0, 0), X, x, g0 - .5, top, .06, M.r.choice(("#9a9488", "#7d867c")))
    plain_side(M, (-x0, 0, 0), Y, d, floors, g0, fh, col, 4, ac=.5)
    plain_side(M, (x0, d, 0), -Y, d, floors, g0, fh, col, 4, ac=.5)
    plain_side(M, (-x0, d, 0), -X, w, floors, g0, fh, col, 6, ac=.5)
    parapet(M, [(x0, 0), (-x0, 0), (-x0, d), (x0, d)], top, 1.0, band)
    M.poly([(x0, 0, top + .02), (-x0, 0, top + .02), (-x0, d, top + .02), (x0, d, top + .02)], "concrete", lin("#a7a195"))
    roof_clutter(M, w, d, top, 3)
    M.export(OUT, "society", collide=[((0, d / 2, g0 + floors * fh / 2), (w, d, floors * fh)), ((0, d / 2, g0 / 2), (5, 4, g0))] +
             [((x, y, g0 / 2), (.42, .42, g0)) for x in np.linspace(x0 + .3, -x0 - .3, 6) for y in (.3, d - .3)])


def tower():
    """New-money residential tower growing out of a mill compound: podium + 20 floors. 22 x 20 m."""
    M = Mesh(41)
    w, d, fh, g0, floors = 22.0, 20.0, 3.3, 9.0, 20
    x0 = -w / 2
    col, dark = lin("#e6e4de"), lin("#7c8890")
    M.box((0, d / 2, g0 / 2), (w + 4, d + 2, g0), "plaster", lin("#cbc6bb"))
    for f in range(3):
        for x in np.linspace(-w / 2, w / 2, 12):
            M.box((x, -1.05, 1.6 + f * 2.7), (.12, .25, 2.0), "metal", dark, "detail")
        M.box((0, -1.02, 1.6 + f * 2.7), (w + 2, .10, 1.7), "plaster", lin("#2c2f31"))
    top = g0 + floors * fh
    for (o, u, L) in (((x0, 0, 0), X, w), ((-x0, 0, 0), Y, d), ((-x0, d, 0), -X, w), ((x0, d, 0), -Y, d)):
        o = Vector(o)
        n = int(L / 3.6)
        for f in range(floors):
            z = g0 + f * fh
            hs = [{"x": (L / n) * i + .45, "z": .35, "w": L / n - .9, "h": 2.35} for i in range(n)]
            wall(M, o + Z * z, u, L, fh, hs, "plaster", col if f % 5 else dark, .25)
            q = u.cross(Z)
            for i, h in enumerate(hs):
                p = o + Z * (z + .35) + u * h["x"]
                M.poly([p - q * .22, p + u * h["w"] - q * .22, p + u * h["w"] - q * .22 + Z * 2.35, p - q * .22 + Z * 2.35], "glass",
                       (M.r.random(), M.r.random(), M.r.random(), M.r.random()), [(0, 0), (1, 0), (1, 1), (0, 1)])
                if i % 2 == 0:  # balcony
                    c = p + u * h["w"] / 2 + q * .62 - Z * .30
                    from mathutils import Matrix
                    r = Matrix((u, -q, Z)).transposed()
                    M.box(c, (h["w"] + .5, 1.3, .16), "concrete", col, "shell", r)
                    M.box(c + q * .62 + Z * .62, (h["w"] + .5, .03, 1.0), "glassware", lin("#9fb8bd"), "shell", r)
                    M.box(c + q * .62 + Z * 1.14, (h["w"] + .5, .06, .05), "metal", dark, "detail", r)
                else:
                    M.box(p + u * h["w"] / 2 - q * .18 + Z * 1.1, (.06, .05, 2.3), "metal", dark, "detail")
    M.box((0, d / 2, top + 1.6), (w * .5, d * .5, 3.2), "plaster", dark)
    M.box((0, d / 2, top + .1), (w + .3, d + .3, .25), "concrete", col)
    parapet(M, [(x0, 0), (-x0, 0), (-x0, d), (x0, d)], top + .2, 1.1, col)
    M.tube([(3, d / 2, top + 3), (3, d / 2, top + 11)], .07, "metal", lin("#c8321f"), 6, "shell")
    M.export(OUT, "tower", collide=[((0, d / 2, g0 / 2), (w + 4, d + 2, g0)), ((0, d / 2, top / 2), (w, d, top))])


def irani():
    """Chamfered corner building with the Irani café on the corner. 16 x 16 m, G+3. Corner points to -X,-Y."""
    M = Mesh(53)
    w, g0, fh, floors, c = 16.0, 4.2, 3.4, 3, 3.6
    col, trim = lin("#b9c9c0"), lin("#efe6cf")
    x0 = -w / 2
    s2 = math.sqrt(2)
    diag = Vector((1, -1, 0)).normalized()
    shop(M, (x0, c, 0), diag, c * s2, g0, 6, "open", None, "cafe", 3.2)
    for i, (k, s) in enumerate((("cloth", 9), ("general", 18), ("general", 21))):
        shop(M, (x0 + c + i * (w - c) / 3, 0, 0), X, (w - c) / 3, g0, s, "open" if i != 1 else "open", "#1f5f5a" if i == 1 else None, k)
    for i, (k, s) in enumerate((("closed", 22), ("salon", 17), ("medical", 7))):
        shop(M, (x0, w - i * (w - c) / 3, 0), -Y, (w - c) / 3, g0, s, "closed" if k == "closed" else "open", "tin" if i == 1 else None, k if k != "closed" else "general")
    top = g0 + floors * fh
    plain_side(M, (-x0, 0, 0), Y, w, 1, 0, g0, col, 3, ac=0, pipes=False)
    plain_side(M, (-x0, 0, 0), Y, w, floors, g0, fh, col, 4, ac=.3, frame="#4a3524")
    plain_side(M, (-x0, w, 0), -X, w, 1, 0, g0, col, 3, ac=0, pipes=False)
    plain_side(M, (-x0, w, 0), -X, w, floors, g0, fh, col, 4, ac=.4, frame="#4a3524")
    for f in range(floors):
        z = g0 + f * fh
        for o, u, L, n in (((x0, c, z), diag, c * s2, 1), ((x0 + c, 0, z), X, w - c, 4), ((x0, w, z), -Y, w - c, 4)):
            o = Vector(o)
            hs = [{"x": L / n * (i + .5) - .6, "z": .25, "w": 1.2, "h": 2.1} for i in range(n)]
            wall(M, o, u, L, fh, hs, "plaster", col, .28)
            q = u.cross(Z)
            for h in hs:
                p = o + u * h["x"] + Z * h["z"]
                window(M, p, u, h["w"], h["h"], frame="#4a3524", chajja=False, reveal=.28, wallcol=trim)
                from mathutils import Matrix
                r = Matrix((u, -q, Z)).transposed()
                for s in (-1, 1):  # louvred shutters folded back
                    M.box(p + u * (.6 + s * .92) + q * .05 + Z * 1.05, (.56, .05, 2.1), "wood", lin("#2f6a66"), "shell", r)
                    for k in range(9):
                        M.box(p + u * (.6 + s * .92) + q * .09 + Z * (.18 + k * .22), (.46, .03, .05), "wood", lin("#3d807b"), "detail", r)
                M.box(p + u * .6 + q * .06 + Z * 2.22, (1.6, .14, .16), "plaster", trim, "shell", r)
                a = p + q * .62 - u * .25 - Z * .2
                railing(M, a, a + u * 1.7, .9, .11, "metal", "#2b2b2b")
                M.box(p + u * .6 + q * .32 - Z * .26, (1.8, .66, .12), "concrete", trim, "shell", r)
                for s in (-.7, .7):
                    M.box(p + u * (.6 + s) + q * .22 - Z * .45, (.12, .40, .28), "concrete", trim, "detail", r)
            M.box(o + u * L / 2 + q * .06, (L + .1, .16, .22), "plaster", trim, "shell", Matrix((u, -q, Z)).transposed())
    out = [(x0, c), (x0 + c, 0), (-x0, 0), (-x0, w), (x0, w)]
    parapet(M, out, top, 1.1, trim)
    M.poly([(*p, top + .02) for p in out], "concrete", lin("#a7a195"))
    m = Vector((x0 + c / 2, c / 2, top + 1.1))  # date gable on the corner
    M.box(m + Vector((.1, .1, .5)), (2.2, .3, 1.4), "plaster", trim, "shell", Matrix.Rotation(-math.pi / 4, 3, "Z"))
    roof_clutter(M, w * .8, w, top, 2)
    M.export(OUT, "irani", collide=[((1.4, w / 2 + 1.5, top / 2), (w - 2.8, w - 3, top)), ((0, w / 2 + .8, top / 2 + 1.6), (w, w - 1.6, top - 3.4))])


def shoprow():
    """Low market row: five pucca stalls, tin roof, awnings. 20 x 5 m."""
    M = Mesh(67)
    w, h = 20.0, 3.5
    x0 = -w / 2
    for i, (k, s, a) in enumerate((("general", 16, "#2e7d32"), ("closed", 20, None), ("general", 0, "#c8201c"), ("general", 15, "tin"), ("cloth", 10, "#0f2e6b"))):
        shop(M, (x0 + i * 4, 0, 0), X, 4, h, s, "closed" if k == "closed" else "open", a, k if k != "closed" else "general")
    c = lin("#c9bb9f")
    wall(M, (-x0, 0, 0), Y, 5, h, [], "plaster_worn", c)
    wall(M, (-x0, 5, 0), -X, w, h, [], "plaster_worn", c)
    wall(M, (x0, 5, 0), -Y, 5, h, [], "plaster_worn", c)
    rows = [[(x0 - .3 + (w + .6) * i / 12, y, h + .05 + (5.3 - y) * -.02 + (y + .4) * .10) for i in range(13)] for y in (-.4, 2, 5.3)]
    M.grid(rows, "corrugated_rust", smooth=False)
    M.grid([[Vector(p) - Z * .05 for p in r] for r in rows], "corrugated_rust", smooth=False, flip=True)
    for _ in range(7):
        M.lathe((M.r.uniform(x0, -x0), M.r.uniform(1, 4), h + .45), [(.1, 0), (.29, 0), (.31, .08), (.29, .17), (.1, .17)], "plastic", lin("#1b1b1c"), 14)
    for _ in range(3):
        M.box((M.r.uniform(x0 + 2, -x0 - 2), 3, h + .62), (1.6, 1.4, .02), "cloth", lin("#2b62a8"), "detail")
    M.export(OUT, "shoprow", collide=[((0, 4.0, h / 2), (w, 2.2, h))] + [((x0 + i * 4, 1.4, h / 2), (.4, 2.8, h)) for i in range(6)] + [((x0 + 6, .2, h / 2), (4, .4, h))])


def walkup():
    """Narrow mixed-use walk-up that fills the gaps. 9 x 11 m, G+4, peeling paint."""
    M = Mesh(71)
    w, d, g0, fh, floors = 9.0, 11.0, 3.6, 3.0, 4
    x0 = -w / 2
    col, trim = lin("#9fb7c4"), lin("#e6dcc4")
    shop(M, (x0, 0, 0), X, 4.5, g0, 8, "open", "#d77a0b", "cafe")
    shop(M, (x0 + 4.5, 0, 0), X, 4.5, g0, 12, "open", None, "books")
    for f in range(floors):
        z = g0 + f * fh
        hs = [{"x": .9, "z": .05, "w": 2.6, "h": 2.2}, {"x": 4.6, "z": .9, "w": 1.2, "h": 1.3}, {"x": 6.7, "z": .9, "w": 1.5, "h": 1.3}]
        wall(M, (x0, 0, z), X, w, fh, hs, "plaster_peel", col)
        for i, h in enumerate(hs):
            window(M, (x0 + h["x"], 0, z + h["z"]), X, h["w"], h["h"], grille="#6f5a4a" if i else None, chajja=bool(i), wallcol=trim)
        M.box((x0 + 2.2, -.5, z - .05), (3.4, 1.1, .12), "concrete", trim)
        railing(M, (x0 + .5, -1.02, z), (x0 + 3.9, -1.02, z), .95, .12, "metal", "#5f3b2a", solid=.35)
        M.box((x0 + 2.2, -1.02, z + .18), (3.4, .07, .36), "plaster", trim)
        for x in (.5, 3.9):
            railing(M, (x0 + x, -.02, z), (x0 + x, -1.02, z), .95, .12, "metal", "#5f3b2a")
        if M.r.random() < .8:
            washing(M, (x0 + .6, -.7, z + 2.2), X, 3.2)
        aircon(M, (x0 + 7.4, 0, z + .45), X)
        plant(M, (x0 + 1.0, -.85, z + .02), 1.2)
    top = g0 + floors * fh
    for x in (4.2, 6.3, 8.7):
        pipe(M, (x0, 0, 0), X, x, g0, top, .055)
    for o, u, L, n in (((-x0, 0, 0), Y, d, 2), ((-x0, d, 0), -X, w, 2), ((x0, d, 0), -Y, d, 2)):
        plain_side(M, o, u, L, 1, 0, g0, col, n, ac=0, pipes=False, mat="plaster_peel")
        plain_side(M, o, u, L, floors, g0, fh, col, n, ac=.4, mat="plaster_peel")
    parapet(M, [(x0, 0), (-x0, 0), (-x0, d), (x0, d)], top, .9, trim)
    M.poly([(x0, 0, top + .02), (-x0, 0, top + .02), (-x0, d, top + .02), (x0, d, top + .02)], "concrete", lin("#a7a195"))
    water_tank(M, (-1.5, 6, top))
    water_tank(M, (.4, 7, top))
    dish(M, (2.5, 1, top + .9))
    # rooftop hoarding
    M.sign((x0 + .4, 1.2, top + 2.2), X, 8.0, 4.0, "hoarding", 0, 2, 2, .15)
    for x in np.linspace(x0 + .8, -x0 - .8, 5):
        M.tube([(x, 1.35, top), (x, 1.35, top + 6.2)], .05, "metal", lin("#5a5a58"), 5, "shell")
        M.tube([(x, 3.4, top), (x, 1.4, top + 5)], .04, "metal", lin("#5a5a58"), 5)
    M.export(OUT, "walkup", collide=[((0, d / 2 + 1.4, top / 2), (w, d - 2.8, top)), ((0, 1.5, top / 2 + 1.5), (w, 3, top - 3.2))] + [((x, 1.5, 1.8), (.3, 3, 3.6)) for x in (x0, 0, -x0)])


def station():
    """Suburban station frontage: ticket hall, clock, long tin canopy. 34 x 9 m."""
    M = Mesh(83)
    w, d, h = 34.0, 9.0, 5.2
    x0 = -w / 2
    col, trim = lin("#e3c98e"), lin("#7a2f24")
    hs = [{"x": 1.2 + i * 4.1, "z": .0, "w": 2.6, "h": 3.2} for i in range(8)]
    wall(M, (x0, 0, 0), X, w, h, hs, "plaster", col, .45)
    wall(M, (-x0, d, 0), -X, w, h, hs, "plaster", col, .45)
    wall(M, (-x0, 0, 0), Y, d, h, holes_row(d, 2, 1.4, 1.6, 1.2), "plaster", col)
    wall(M, (x0, d, 0), -Y, d, h, holes_row(d, 2, 1.4, 1.6, 1.2), "plaster", col)
    for i, a in enumerate(hs):  # arched heads
        for y, sgn in ((-.03, 1), (d + .03, -1)):
            cx = x0 + a["x"] + 1.3
            arc = [(cx + 1.3 * math.cos(t), 3.2 + .75 * math.sin(t)) for t in np.linspace(0, math.pi, 13)]
            for (xa, za), (xb, zb) in zip(arc, arc[1:]):
                q = [(xa, y, za), (xb, y, zb), (cx + (xb - cx) * 1.16, y, 3.2 + (zb - 3.2) * 1.3), (cx + (xa - cx) * 1.16, y, 3.2 + (za - 3.2) * 1.3)]
                M.poly(q if sgn < 0 else q[::-1], "plaster", trim)
    M.poly([(x0, 0, .03), (-x0, 0, .03), (-x0, d, .03), (x0, d, .03)], "tiles", WHITE)
    M.box((0, d / 2, h + .12), (w + 1, d + 1, .24), "concrete", lin("#c9bb9f"))
    for y in (-.06, d + .06):
        M.box((0, y, .35), (w, .10, .7), "plaster", trim, skip="") if False else None
    M.box((0, 1.2, h + 1.5), (6.5, 2.2, 2.8), "plaster", col)
    M.box((0, 1.2, h + 2.98), (7.1, 2.8, .2), "concrete", trim)
    ring = lambda r, y: [(r * math.cos(TAU * k / 28), y, h + 1.75 + r * math.sin(TAU * k / 28)) for k in range(28)]
    M.poly(ring(.95, .06), "plaster", trim)
    M.poly(ring(.82, .04), "lightbox", lin("#f7f1de"))
    for a, l, t in ((math.pi / 2 - .9, .62, .05), (math.pi / 2 + 1.2, .42, .07)):
        M.box((math.cos(a) * l / 2, .02, h + 1.75 + math.sin(a) * l / 2), (l, .02, t), "metal", lin("#111111"), "shell",
              __import__("mathutils").Matrix.Rotation(-a, 3, "Y"))
    M.sign((-11.5, -.06, 4.25), X, 7, .85, "sign_bits", 12, 4, 4, .1)
    M.sign((4.5, -.06, 4.25), X, 7, .85, "sign_bits", 13, 4, 4, .1)
    # canopy over the forecourt
    rows = [[(x0 + (w) * i / 34, y, 3.75 - (y + .1) * -.10) for i in range(35)] for y in (-3.6, -1.8, -.1)]
    M.grid(rows, "corrugated", lin("#b9c2c0"), smooth=False)
    M.grid([[Vector(p) - Z * .04 for p in r] for r in rows], "corrugated", lin("#9aa3a1"), smooth=False, flip=True)
    for x in np.linspace(x0 + .5, -x0 - .5, 9):
        M.tube([(x, -3.4, 0), (x, -3.4, 3.4)], .07, "metal", trim, 8, "shell")
        M.tube([(x, -3.4, 2.7), (x, -2.4, 3.48)], .035, "metal", trim, 5)
    # ticket counters and a queue rail
    for i in range(5):
        x = -7 + i * 3.5
        M.box((x, d - 1.2, 1.2), (3.2, .25, 2.4), "wood", lin("#6b4226"))
        M.box((x, d - 1.36, 1.35), (1.1, .06, .75), "glassware", lin("#9db5ba"))
        M.box((x, d - 1.5, .98), (1.4, .35, .05), "marble", lin("#cfcabd"))
        M.box((x, d - 1.38, 2.05), (1.6, .05, .28), "lightbox", lin("#ffe9b0"))
        M.tube([(x - .8, d - 2.2, 0), (x - .8, d - 2.2, .95), (x - .8, d - 4.2, .95), (x - .8, d - 4.2, 0)], .025, "metal", lin("#c9c9c4"), 6)
    for x in np.linspace(-13, 13, 6):
        M.box((x, d / 2, h - .06), (1.3, .12, .07), "lightbox", lin("#ffffff"))
    M.export(OUT, "station", collide=[((x0 + (a + b) / 2, y, 1.7), (b - a, .5, 3.4)) for y in (.22, d - .22) for a, b in
                                      zip([0] + [k["x"] + 2.6 for k in hs], [k["x"] for k in hs] + [w])] +
             [((x0 + .2, d / 2, h / 2), (.4, d, h)), ((-x0 - .2, d / 2, h / 2), (.4, d, h)), ((0, d - 1.2, 1.2), (17.5, .4, 2.4)), ((0, d / 2, h + .2), (w + 1, d + 1, .4))])


def temple():
    """Neighbourhood Ganesh mandir: mandap, stepped shikhara, saffron flag. 7 x 9 m."""
    M = Mesh(97)
    col, red, gold = lin("#f0dcc0"), lin("#b8402a"), lin("#e0a52e")
    M.box((0, 4.5, .25), (7.4, 9.4, .5), "marble", lin("#d9d2c4"))
    M.box((0, -.35, .12), (3, .5, .24), "marble", lin("#d9d2c4"))
    for x in (-3, -1.1, 1.1, 3):
        for y in (.4, 3.2):
            M.lathe((x, y, .5), [(.28, 0), (.28, .2), (.17, .3), (.17, 2.2), (.21, 2.25), (.30, 2.5), (.30, 2.6), (0, 2.6)], "plaster", red if abs(x) < 2 else col, 12, "shell")
    M.box((0, 1.8, 3.22), (7.2, 3.8, .24), "concrete", col)
    for k in range(3):
        M.box((0, 1.8, 3.45 + k * .22), (6.6 - k * 1.0, 3.3 - k * .6, .22), "plaster", red if k % 2 else gold)
    wall(M, (-2.6, 3.9, .5), X, 5.2, 3.2, [{"x": 1.7, "z": 0, "w": 1.8, "h": 2.2, "reveal": 1.6}], "plaster", col)
    for o, u, L in (((2.6, 3.9, .5), Y, 4.8), ((2.6, 8.7, .5), -X, 5.2), ((-2.6, 8.7, .5), -Y, 4.8)):
        wall(M, o, u, L, 3.2, [], "plaster", col)
    base, z, n = 2.6, 3.7, 12  # shikhara: curved, ribbed tiers
    prev = None
    for k in range(n + 1):
        t = k / n
        r = base * (1 - t ** 1.7 * .78)
        ring = []
        for a in range(32):
            an = TAU * a / 32
            sq = 1 / max(abs(math.cos(an)), abs(math.sin(an)))
            rr = r * (sq * .9 + .1) * (1 + .05 * (a % 4 == 0))
            ring.append(Vector((rr * math.cos(an), 6.3 + rr * math.sin(an), z + t * 6.2)))
        if prev:
            M.grid([prev + [prev[0]], ring + [ring[0]]], "plaster", red if k % 3 == 0 else col, smooth=False)
        prev = ring
    M.poly(prev, "plaster", red)
    M.lathe((0, 6.3, z + 6.2), [(.62, 0), (.85, .18), (.62, .36), (.25, .42), (.42, .62), (.42, .85), (.12, 1.1), (0, 1.35)], "gold", gold, 16, "shell")
    M.tube([(0, 6.3, z + 7.4), (0, 6.3, z + 9.6)], .03, "metal", gold, 6, "shell")
    rows = [[(.03 + .22 * i, 6.3 + .05 * math.sin(i * 1.3), z + 9.5 - j * .28 * (1 - i / 6) - i * .06) for i in range(7)] for j in range(4)]
    for fl in (False, True):
        M.grid(rows, "cloth", lin("#f26a1b"), flip=fl, layer="shell")
    # the idol, kept simple and respectful: seated form under a lamp, garlanded
    M.box((0, 5.5, .9), (1.4, .8, .8), "marble", lin("#e9e2d2"))
    for at, prof in (((0, 5.5, 1.3), [(0, 0), (.40, 0), (.44, .18), (.34, .42), (.24, .55), (0, .58)]), ((0, 5.46, 1.80), [(0, 0), (.20, .05), (.25, .20), (.20, .36), (.12, .44), (.05, .60), (0, .62)])):
        M.lathe(at, prof, "gold", lin("#e08a3a"), 16, "shell")
    M.tube([(0, 5.22, 2.0), (.03, 5.12, 1.80), (.10, 5.10, 1.62), (.16, 5.14, 1.55)], [.07, .06, .045, .03], "gold", lin("#e08a3a"), 8, "shell")
    for s in (-1, 1):
        ring = [(s * (.26 + .13 * math.cos(TAU * k / 10)), 5.5, 2.02 + .17 * math.sin(TAU * k / 10)) for k in range(10)]
        M.poly(ring if s < 0 else ring, "gold", lin("#e08a3a"))
        M.poly(ring[::-1], "gold", lin("#e08a3a"))
    for k in range(26):  # marigold torans between the pillars
        for x0, x1 in ((-3, -1.1), (-1.1, 1.1), (1.1, 3)):
            t = k / 25
            M.lathe((x0 + (x1 - x0) * t, .38, 2.95 - .35 * math.sin(math.pi * t)), [(0, 0), (.055, .03), (.055, .07), (0, .10)], "cloth", lin("#f2a018" if k % 2 else "#e2571c"), 6)
    M.tube([(0, 2.2, 3.1), (0, 2.2, 2.45)], .012, "metal", gold, 5)
    M.lathe((0, 2.2, 2.2), [(.17, 0), (.15, .10), (.08, .22), (.03, .27), (0, .27)], "gold", gold, 14)
    M.box((0, 4.6, 3.0), (.7, .1, .08), "lightbox", lin("#ffd9a0"))
    M.export(OUT, "temple", collide=[((0, 4.5, .25), (7.4, 9.4, .5)), ((0, 7.2, 3), (5.2, 3.2, 6)), ((-1.8, 5, 2), (1.7, 2.4, 4)), ((1.8, 5, 2), (1.7, 2.4, 4))] +
             [((x, y, 1.7), (.4, .4, 2.6)) for x in (-3, -1.1, 1.1, 3) for y in (.4, 3.2)])


ALL = dict(chawl=chawl, deco=deco, society=society, tower=tower, irani=irani, shoprow=shoprow, walkup=walkup, station=station, temple=temple)
if __name__ == "__main__":
    want = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    import traceback
    for k in want or ALL:
        try:
            ALL[k]()
        except Exception:
            print("FAILED", k)
            traceback.print_exc()

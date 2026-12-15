"""Street furniture, stalls, sports gear and hand props. Front faces -Y."""
import math
import os
import sys

import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import GOODS, TAU, WHITE, X, Y, Z, Mesh, lin, plant, railing

OUT = "props/street/kit"
STEEL, DK, BRASS = lin("#b9bcbf"), lin("#1c1c1e"), lin("#c99a3a")


def canopy(M, x0, x1, y0, y1, zf, zb, c1, c2="#f1ead8", scallop=True, n=12):
    rows = [[(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * t, zf + (zb - zf) * t - .05 * math.sin(math.pi * t) - .02 * abs(math.sin(i * 1.7))) for i in range(n + 1)] for t in (0, .33, .66, 1)]
    cf = lambda i, j: lin(c1) if i % 2 else lin(c2)
    M.grid(rows, "cloth", cf)
    if scallop:
        for i in range(n):
            a, b = Vector(rows[0][i]), Vector(rows[0][i + 1])
            m = a.lerp(b, .5) - Z * .20
            M.poly([a, b, b - Z * .13, m, a - Z * .13][::-1], "cloth", cf(i, 0), layer="detail")


def wheel_cart(M, w=1.7, d=1.0, h=.82, wood="#6d7f4a"):
    """Haathgaadi: plank bed on four spoked wheels."""
    for k in range(7):
        M.box((0, -d / 2 + d * (k + .5) / 7, h), (w, d / 7 - .012, .04), "wood", lin(wood))
    for y in (-d / 2, d / 2):
        M.box((0, y, h + .05), (w + .04, .04, .14), "wood", lin(wood))
    for x in (-w / 2, w / 2):
        M.box((x, 0, h + .05), (.04, d, .14), "wood", lin(wood))
    for x in (-w * .36, w * .36):
        M.box((x, 0, h - .10), (.07, d, .12), "wood", lin("#4b3524"))
        for y in (-d / 2 + .02, d / 2 - .02):
            c = Vector((x, y, .30))
            M.tube([(x, y, h - .1), c], .022, "metal", DK, 5)
            ring = [c + Vector((.29 * math.cos(a), 0, .29 * math.sin(a))) for a in np.linspace(0, TAU, 21)]
            M.tube(ring, .020, "rubber", DK, 6, "shell", False)
            for k in range(8):
                a = TAU * k / 8
                M.tube([c, c + Vector((.28 * math.cos(a), 0, .28 * math.sin(a)))], .007, "metal", STEEL, 4, cap=False)


def ball(M, at, r, col, mat="plastic", squash=1.0, seg=7, layer="detail"):
    p = [(r * math.sin(t), -r * squash * math.cos(t)) for t in np.linspace(0, math.pi, 5)]
    M.lathe(at, [(max(a, 0), z) for a, z in p], mat, lin(col), seg, layer)


def heap(M, at, rx, ry, r, cols, layers=3, squash=1.0, leaf=False):
    at = Vector(at)
    for k in range(layers):
        f = 1 - k / layers
        nx, ny = max(1, int(rx * 2 * f / (r * 1.95))), max(1, int(ry * 2 * f / (r * 1.95)))
        for i in range(nx):
            for j in range(ny):
                ball(M, at + Vector(((i - (nx - 1) / 2) * r * 1.95, (j - (ny - 1) / 2) * r * 1.95, r + k * r * 1.45)) + Vector((M.r.uniform(-.1, .1) * r, M.r.uniform(-.1, .1) * r, 0)), r * M.r.uniform(.92, 1.06), M.r.choice(cols), squash=squash)


def umbrella(M, at, r=1.5, h=2.3, c=("#c8201c", "#f2b01e")):
    at = Vector(at)
    M.tube([at, at + Z * (h + .25)], .022, "metal", STEEL, 6, "shell")
    n = 8
    for k in range(n):
        a, b = TAU * k / n, TAU * (k + 1) / n
        rim = lambda t, rr, z: at + Vector((rr * math.cos(t), rr * math.sin(t), z))
        m = (a + b) / 2
        for f in (0, 1):
            for q in ([rim(a, r * .5, h + .10), rim(a, r, h - .22), rim(m, r * .95, h - .25), rim(m, r * .48, h + .08)], [rim(m, r * .48, h + .08), rim(m, r * .95, h - .25), rim(b, r, h - .22), rim(b, r * .5, h + .10)],
                      [at + Z * (h + .24), rim(a, r * .5, h + .10), rim(m, r * .48, h + .08)], [at + Z * (h + .24), rim(m, r * .48, h + .08), rim(b, r * .5, h + .10)]):
                if f == 0:
                    M.poly(q, "cloth", lin(c[k % 2]), smooth=True)
        M.tube([at + Z * (h + .22), rim(a, r, h - .23)], .006, "metal", STEEL, 3)


def chai_stall():
    M = Mesh(2)
    c = lin("#2f7f86")
    M.box((0, 0, .46), (1.9, .75, .88), "metal", c)
    M.box((0, 0, .92), (2.05, .9, .04), "marble", lin("#c7c9c8"))
    M.sign((-.85, -.385, .28), X, 1.7, .42, "sign_a", 1, depth=.02)
    for x in (-.98, .98):
        for y in (-.42, .42):
            M.tube([(x, y, 0), (x, y, 2.25 if y < 0 else 2.45)], .022, "metal", DK, 6, "shell")
    canopy(M, -1.15, 1.15, -1.05, .55, 2.12, 2.48, "#1d5c3a")
    M.sign((-.95, -.47, 1.98), X, 1.9, .30, "sign_bits", 7, 4, 4, .03)
    # kerosene stove, steel pan of chai, kettle, strainer
    M.lathe((-.5, .05, .94), [(.17, 0), (.17, .10), (.12, .14), (.14, .17)], "metal", lin("#a05a2c"), 12)
    M.lathe((-.5, .05, 1.11), [(0, 0), (.19, 0), (.22, .04), (.22, .20), (.235, .205)], "chrome", STEEL, 18)
    M.lathe((-.5, .05, 1.27), [(.21, 0), (0, .001)], "plastic", lin("#a9683a"), 18)
    M.tube([(-.28, .05, 1.28), (-.02, .0, 1.33)], .012, "wood", lin("#5a3a22"), 6)
    M.lathe((.02, .12, .94), [(0, 0), (.13, 0), (.15, .06), (.12, .17), (.05, .21), (.05, .23), (0, .25)], "chrome", lin("#d0d2d3"), 16)
    M.tube([(.13, .12, 1.02), (.24, .12, 1.10), (.27, .12, 1.17)], [.028, .02, .014], "chrome", STEEL, 7)
    M.tube([(-.08, .12, 1.12), (-.02, .12, 1.26), (.08, .12, 1.26), (.13, .12, 1.12)], .009, "metal", DK, 5)
    for i in range(6):  # cutting glasses in a wire carrier
        x, y = .42 + (i % 3) * .085, -.12 + (i // 3) * .09
        M.lathe((x, y, .945), [(0, 0), (.023, 0), (.032, .085)], "glassware", lin("#cfdcdc"), 9)
        M.lathe((x, y, .95), [(0, 0), (.022, 0), (.027, .045), (0, .046)], "plastic", lin("#a05c30"), 9)
    for i in range(4):
        x = .42 + i * .15
        M.lathe((x, .28, .94), [(0, 0), (.06, 0), (.062, .18), (.045, .20), (.048, .24), (0, .245)], "glassware", lin("#d8e4e2"), 10)
        M.lathe((x, .28, .945), [(0, 0), (.055, 0), (.055, .14), (0, .145)], "plastic", lin(("#c98b45", "#d9b77a", "#7a3f22", "#e0c060")[i]), 10)
    for s in (-1, 1):
        M.box((s * .85, -.15, 1.06), (.22, .26, .24), "metal", lin("#b8392c"))
    for x in (-1.7, 1.65):
        M.box((x, -.6, .42), (.9, .26, .05), "wood", lin("#7b5532"))
        for dx in (-.38, .38):
            M.box((x + dx, -.6, .2), (.05, .22, .40), "wood", lin("#5b3c22"))
    M.box((0, .1, 2.12), (.05, .05, .02), "metal", DK)
    M.tube([(0, .0, 2.40), (0, .0, 2.18)], .006, "rubber", DK, 4)
    ball(M, (0, 0, 2.13), .045, "#ffe2a0", "lightbox")
    M.export(OUT, "chai_stall", collide=[((0, 0, .5), (2.0, .85, 1.0)), ((-1.7, -.6, .22), (.9, .3, .45)), ((1.65, -.6, .22), (.9, .3, .45))], empties={"Vendor": (0, .85, 0), "Customer": (0, -1.2, 0)})


def vadapav_stall():
    M = Mesh(8)
    M.box((0, 0, .45), (2.1, .8, .90), "metal", lin("#b3221b"))
    M.box((0, 0, .92), (2.2, .95, .05), "marble", lin("#cfd1d0"))
    M.sign((-.95, -.41, .18), X, 1.9, .55, "sign_a", 0, depth=.02)
    for x in (-1.04, 1.04):
        for y in (-.43, .43):
            M.tube([(x, y, 0), (x, y, 2.3 if y < 0 else 2.5)], .024, "metal", DK, 6, "shell")
    canopy(M, -1.25, 1.25, -1.15, .6, 2.15, 2.52, "#c8201c", "#ffc928")
    M.sign((-1.0, -.48, 2.02), X, 2.0, .32, "sign_bits", 6, 4, 4, .03)
    # kadhai of oil with vadas bobbing
    M.lathe((-.62, .08, .94), [(.18, 0), (.18, .12)], "metal", lin("#4b4b4d"), 14)
    M.lathe((-.62, .08, 1.04), [(0, 0), (.14, .015), (.24, .08), (.28, .15), (.30, .155)], "metal", lin("#2a2a2b"), 20)
    M.lathe((-.62, .08, 1.15), [(.255, 0), (0, .001)], "glassware", lin("#b5761d"), 20)
    for k in range(7):
        a = TAU * k / 7
        ball(M, (-.62 + .14 * math.cos(a), .08 + .14 * math.sin(a), 1.155), .042, "#c8791f", "cloth")
    heap(M, (.05, -.05, .95), .24, .18, .045, ("#cc7f22", "#b86c1a", "#d89030"), 3)
    for i in range(5):  # ladi pav
        for j in range(3):
            M.box((.52 + i * .10, -.12 + j * .10, .985), (.095, .095, .07), "cloth", lin("#c9873a"), "detail")
            M.box((.52 + i * .10, -.12 + j * .10, 1.022), (.085, .085, .012), "cloth", lin("#a35f22"), "detail")
    for i, c in enumerate(("#5c8f2f", "#a3261a", "#c98b45")):
        M.lathe((.55 + i * .17, .24, .94), [(0, 0), (.07, 0), (.075, .13), (.08, .135)], "chrome", STEEL, 12)
        M.lathe((.55 + i * .17, .24, 1.05), [(.068, 0), (0, .004)], "cloth", lin(c), 12)
    for i in range(9):
        M.tube([(-.15 + i * .035, .30, .95), (-.14 + i * .035, .22, .965)], .008, "cloth", lin("#3f7a2a"), 5)
    M.box((.95, .05, 1.15), (.16, .22, .40), "cloth", lin("#d8cfae"))
    M.tube([(0, 0, 2.42), (0, 0, 2.2)], .006, "rubber", DK, 4)
    ball(M, (0, 0, 2.15), .045, "#ffe2a0", "lightbox")
    M.lathe((1.45, -.3, 0), [(0, 0), (.20, 0), (.23, .55), (.24, .56)], "plastic", lin("#2b62a8"), 14)
    M.export(OUT, "vadapav_stall", collide=[((0, 0, .5), (2.2, .9, 1.0))], empties={"Vendor": (0, .9, 0), "Customer": (0, -1.25, 0)})


def fruit_cart():
    M = Mesh(12)
    wheel_cart(M)
    kinds = [((-.55, -.24), .05, ("#d8231f", "#b81b1b", "#e04a2a"), .95), ((-.15, -.24), .046, ("#f28a1c", "#e87b10", "#f59a30"), .95), ((.27, -.24), .052, ("#7fae2e", "#93bd3a"), .95),
             ((.63, -.24), .058, ("#a3162a", "#b5203a"), .95), ((-.48, .2), .07, ("#f2c21e", "#e9b312"), 1.25), ((.12, .2), .042, ("#b5cc3a", "#a3bf2c"), .95)]
    for (x, y), r, cols, sq in kinds:
        heap(M, (x, y, .85), .17, .20, r, cols, 3, sq)
    for k in range(3):  # bananas hung from the pole
        for i in range(7):
            a = -1 + i * .33
            c = Vector((.45 + k * .22, .30, 1.65))
            M.tube([c + Vector((.02 * a, 0, .12)), c + Vector((.07 * a, -.03, .03)), c + Vector((.075 * a, -.05, -.08)), c + Vector((.05 * a, -.03, -.16))], [.010, .020, .019, .008], "plastic", lin("#e9c11f"), 5)
    M.tube([(.35, .30, .85), (.35, .30, 1.82), (1.0, .30, 1.82), (1.0, .30, .85)], .016, "wood", lin("#6b4b2f"), 5, "shell")
    M.box((.62, .30, .90), (.30, .20, .10), "metal", lin("#2f6a66"))
    M.lathe((.55, .22, .98), [(0, 0), (.11, .01), (.13, .04)], "chrome", STEEL, 12)
    umbrella(M, (-.1, .42, .6), 1.35, 1.75, ("#1f7a4a", "#f2e6c4"))
    M.export(OUT, "fruit_cart", collide=[((0, 0, .5), (1.8, 1.1, 1.0))], empties={"Vendor": (0, .95, 0), "Customer": (0, -1.1, 0)})


def veg_cart():
    M = Mesh(14)
    wheel_cart(M, wood="#3f6f7a")
    heap(M, (-.60, -.22, .85), .20, .22, .042, ("#d4281e", "#c21f18"), 3)
    heap(M, (-.18, -.22, .85), .18, .22, .046, ("#c9a46a", "#b8935a"), 3, .85)
    heap(M, (.24, -.22, .85), .18, .22, .044, ("#a8325e", "#96284f"), 3, .9)
    for i in range(16):
        x = .50 + (i % 8) * .042
        M.tube([(x, -.40, .87 + (i // 8) * .05), (x + .01, -.10, .88 + (i // 8) * .05)], [.012, .022], "plastic", lin("#e8641a"), 6)
    for i in range(14):
        M.tube([(-.72 + i * .035, .06, .87), (-.71 + i * .035, .36, .89)], .014, "plastic", lin("#3f7f2a"), 5)
    for i in range(7):
        p = Vector((-.12 + (i % 4) * .15, .14 + (i // 4) * .16, .95))
        ball(M, p, .085, "#dfe3c4", "cloth", .8, 9)
        for k in range(6):
            a = TAU * k / 6
            d = Vector((math.cos(a), math.sin(a), 0))
            M.poly([p + d * .05 - Z * .06, p + d * .12 + d.cross(Z) * .05, p + d * .14 + Z * .06, p + d * .12 - d.cross(Z) * .05], "leaf_flat", lin("#5f9a3a"), [(0, 0)] * 4, "detail")
    for i in range(30):
        p = Vector((.52 + M.r.uniform(0, .28), .05 + M.r.uniform(0, .32), .86))
        M.poly([p, p + Vector((.03, 0, .14)), p + Vector((.0, .02, .20)), p + Vector((-.03, 0, .14))], "leaf_flat", lin(M.r.choice(("#2f7a2a", "#3f8f35", "#59a042"))), [(0, 0)] * 4, "detail")
    umbrella(M, (.1, .42, .6), 1.35, 1.72, ("#2b62a8", "#f2e6c4"))
    M.export(OUT, "veg_cart", collide=[((0, 0, .5), (1.8, 1.1, 1.0))], empties={"Vendor": (0, .95, 0), "Customer": (0, -1.1, 0)})


def cloth_cart():
    M = Mesh(16)
    wheel_cart(M, wood="#8a3a2a")
    for i in range(9):
        for k in range(M.r.randint(3, 7)):
            M.box((-.70 + i * .175, -.2, .87 + k * .035), (.16, .34, .032), "cloth", lin(M.r.choice(GOODS)), "detail")
    M.tube([(-.82, .25, .82), (-.82, .25, 1.95), (.82, .25, 1.95), (.82, .25, .82)], .016, "metal", STEEL, 6, "shell")
    for i in range(9):
        x = -.70 + i * .175
        M.grid([[(x + (k - 2) * .035, .25 + .03 * math.sin(k * 2 + i), 1.93 - t * .85) for k in range(5)] for t in (0, .5, 1)], "cloth", lin(GOODS[(i * 3) % len(GOODS)]), layer="detail", flip=True)
    M.export(OUT, "cloth_cart", collide=[((0, 0, .6), (1.8, 1.1, 1.2))], empties={"Vendor": (0, .95, 0), "Customer": (0, -1.1, 0)})


def flower_stall():
    M = Mesh(18)
    M.box((0, 0, .35), (1.8, .7, .70), "wood", lin("#3f6f5a"))
    M.box((0, -.05, .74), (1.95, .9, .05), "cloth", lin("#2f7a3a"))
    for i, c in enumerate(("#f2a018", "#e2571c", "#c81e4a", "#f5f0dc", "#f2c21e")):
        heap(M, (-.72 + i * .36, -.15, .76), .15, .20, .028, (c,), 3, .8)
    M.tube([(-.9, .3, .7), (-.9, .3, 2.1), (.9, .3, 2.1), (.9, .3, .7)], .02, "wood", lin("#5b3c22"), 6, "shell")
    for i in range(11):
        x = -.80 + i * .16
        c = ("#f2a018", "#e2571c", "#f5f0dc")[i % 3]
        for k in range(12):
            ball(M, (x + .03 * math.sin(k * .6), .27, 2.02 - k * .072), .030, c, "cloth", .85, 6)
    umbrella(M, (0, .35, .4), 1.35, 2.0, ("#b8256a", "#f5e9c8"))
    M.export(OUT, "flower_stall", collide=[((0, 0, .5), (1.95, .9, 1.0))], empties={"Vendor": (0, .85, 0), "Customer": (0, -1.1, 0)})


def bus_shelter():
    M = Mesh(21)
    c = lin("#b7232a")
    for x in (-2.0, 0, 2.0):
        M.tube([(x, .55, 0), (x, .55, 2.5)], .045, "chrome", STEEL, 8, "shell")
        M.tube([(x, .55, 2.35), (x, -.75, 2.62)], .03, "chrome", STEEL, 6, "shell")
    M.grid([[(-2.4 + 4.8 * i / 8, y, 2.52 + (.6 - y) * .10 + .10 * math.sin((y + .9) * 1.6)) for i in range(9)] for y in (-.95, -.4, .2, .75)], "paint", c)
    M.grid([[(-2.4 + 4.8 * i / 8, y, 2.49 + (.6 - y) * .10 + .10 * math.sin((y + .9) * 1.6)) for i in range(9)] for y in (-.95, -.4, .2, .75)], "paint", lin("#e8e2d2"), flip=True)
    M.sign((-2.0, .50, .75), X, 1.9, 1.35, "hoarding", 2, 2, 2, .04)
    M.poly([(.1, .56, .7), (1.95, .56, .7), (1.95, .56, 2.2), (.1, .56, 2.2)], "glassware", lin("#9fb8bd"))
    for k in range(3):
        M.box((.9, .14 + k * .11, .46), (2.0, .09, .025), "chrome", STEEL)
    for x in (.1, 1.7):
        M.box((x, .25, .22), (.05, .3, .44), "metal", DK)
    M.sign((-2.35, -.98, 2.60), X, 4.7, .30, "sign_bits", 4, 4, 4, .05)
    M.tube([(2.7, -.6, 0), (2.7, -.6, 2.6)], .035, "metal", lin("#c8201c"), 8, "shell")
    M.sign((2.42, -.64, 2.05), X, .56, .42, "sign_bits", 5, 4, 4, .02)
    M.export(OUT, "bus_shelter", collide=[((-1.05, .55, 1.4), (2.0, .12, 1.6)), ((1.0, .56, 1.3), (1.9, .1, 1.8)), ((.9, .25, .25), (2, .35, .5))] + [((x, .55, 1.2), (.1, .1, 2.4)) for x in (-2, 0, 2)], empties={"Seat0": (.4, .18, .47), "Seat1": (1.4, .18, .47)})


def signal():
    """Traffic signal on a striped pole; the lamps are separate meshes so the game can light them."""
    M = Mesh(25)
    M.lathe((0, 0, 0), [(.16, 0), (.16, .10), (.08, .14)], "concrete", lin("#a9a397"), 14, "shell")
    for k in range(6):
        M.tube([(0, 0, .1 + k * .45), (0, 0, .1 + (k + 1) * .45)], .055, "metal", lin("#e3b21c" if k % 2 else "#1b1b1b"), 10, "shell")
    M.tube([(0, 0, 2.8), (0, 0, 4.1)], .05, "metal", lin("#3b3d3e"), 10, "shell")
    M.box((0, -.02, 3.45), (.36, .22, 1.06), "plastic", DK)
    M.box((0, .095, 3.45), (.52, .02, 1.22), "plastic", DK)
    for i, (n, c) in enumerate((("lamp_red", "#ff2a1a"), ("lamp_amber", "#ffae1a"), ("lamp_green", "#2aff7a"))):
        z = 3.78 - i * .33
        for k in range(14):
            a, b = TAU * k / 14, TAU * (k + 1) / 14
            P = lambda t, r, y: (r * math.cos(t), y, z + r * math.sin(t))
            M.poly([P(a, .115, -.14), P(b, .115, -.14), P(b, .07, -.165), P(a, .07, -.165)], n, WHITE, layer=n, smooth=True)
            M.poly([P(a, .07, -.165), P(b, .07, -.165), (0, -.172, z)], n, WHITE, layer=n, smooth=True)
            if math.sin(a) > -.2:
                M.poly([P(a, .13, -.13), P(b, .13, -.13), P(b, .13, -.30), P(a, .13, -.30)], "plastic", DK)
                M.poly([P(b, .13, -.13), P(a, .13, -.13), P(a, .13, -.30), P(b, .13, -.30)], "plastic", DK)
    M.box((0, -.09, 2.45), (.26, .10, .34), "plastic", lin("#2b2d2e"))
    M.sign((-.28, -.06, 2.72), X, .56, .2, "sign_bits", 8, 4, 4, .02, "detail")
    M.export(OUT, "signal", collide=[((0, 0, 1.6), (.24, .24, 3.2))])


def katta():
    """The bench where the evening happens."""
    M = Mesh(27)
    for x in (-.85, .85):
        M.box((x, 0, .20), (.22, .46, .40), "concrete", lin("#c4bba8"))
    M.box((0, 0, .435), (2.1, .52, .07), "marble", lin("#d4cdbd"))
    M.box((0, .24, .72), (2.1, .07, .42), "marble", lin("#d4cdbd"), rot=Matrix.Rotation(-.18, 3, "X"))
    M.sign((-.5, .16, .62), X, 1.0, .22, "sign_bits", 9, 4, 4, .02, "detail", False) if False else None
    M.export(OUT, "katta", collide=[((0, .05, .3), (2.1, .56, .6))], empties={"Seat0": (-.6, -.04, .47), "Seat1": (.05, -.04, .47), "Seat2": (.68, -.04, .47)})


def bin_set():
    M = Mesh(29)
    for x, c in ((-.42, "#2e7d46"), (.42, "#2b5fa8")):
        M.lathe((x, 0, .12), [(0, 0), (.22, 0), (.29, .72), (.31, .74), (.31, .78), (.20, .90), (0, .93)], "plastic", lin(c), 16, "shell")
        M.box((x, -.27, .78), (.26, .08, .16), "plastic", DK)
        for s in (-.2, .2):
            M.tube([(x + s, .1, .10), (x + s, .16, .10)], .10, "rubber", DK, 10)
    for k in range(5):
        M.box((M.r.uniform(-.8, .8), M.r.uniform(-.5, -.3), .02), (M.r.uniform(.06, .16), M.r.uniform(.05, .12), .02), "cloth", lin(M.r.choice(GOODS)), "detail", rot=Matrix.Rotation(M.r.uniform(0, 3), 3, "Z"))
    M.export(OUT, "bin_set", collide=[((0, 0, .5), (1.4, .55, 1.0))])


def barricade():
    M = Mesh(33)
    for z in (.45, .80, 1.12):
        for k in range(8):
            M.box((-.875 + k * .25, 0, z), (.25, .03, .20), "metal", lin("#e3b21c" if (k + int(z * 10)) % 2 else "#1b1b1b"))
    for x in (-.95, .95):
        M.tube([(x, -.28, 0), (x, 0, 1.28), (x, .28, 0)], .022, "metal", lin("#e3b21c"), 6, "shell")
    M.sign((-.45, -.03, .66), X, .9, .34, "sign_bits", 15, 4, 4, .015)
    M.export(OUT, "barricade", collide=[((0, 0, .65), (2.0, .5, 1.3))])


def tulsi():
    M = Mesh(35)
    c = lin("#c65a32")
    M.box((0, 0, .18), (1.3, 1.3, .36), "plaster", lin("#e6d3a8"))
    M.box((0, 0, .75), (.62, .62, .80), "plaster", c)
    for z in (.38, 1.14):
        M.box((0, 0, z), (.78, .78, .10), "plaster", lin("#efe2bd"))
    M.box((0, 0, 1.28), (.60, .60, .20), "plaster", c)
    M.box((0, -.315, .72), (.2, .02, .26), "plaster", lin("#3a1f16"))
    M.lathe((0, -.36, .62), [(0, 0), (.05, 0), (.06, .03)], "gold", BRASS, 8)
    ball(M, (0, -.36, .67), .012, "#ffb84a", "lightbox")
    for k in range(60):
        a, r = M.r.uniform(0, TAU), M.r.uniform(.03, .34)
        p = Vector((r * math.cos(a), r * math.sin(a), 1.40 + M.r.uniform(.1, .65) * (1 - r)))
        d = Vector((math.cos(a), math.sin(a), .5)).normalized() * .09
        s = d.cross(Z).normalized() * .035
        M.poly([p, p + d * .5 + s, p + d, p + d * .5 - s], "leaf_flat", lin(M.r.choice(("#3f7a35", "#4f8a3a", "#6b5a7a"))), [(0, 0)] * 4, "detail")
    for k in range(5):
        a = TAU * k / 5
        M.tube([(0, 0, 1.36), (.12 * math.cos(a), .12 * math.sin(a), 1.9)], .008, "wood", lin("#5b4a2a"), 4)
    M.export(OUT, "tulsi", collide=[((0, 0, .7), (1.2, 1.2, 1.4))])


def handpump():
    M = Mesh(37)
    M.box((0, -.2, .06), (1.6, 1.8, .12), "concrete", lin("#a9a294"))
    M.lathe((0, 0, .12), [(.13, 0), (.13, .03), (.065, .05), (.065, .75), (.09, .77), (.09, 1.0), (.05, 1.05), (0, 1.06)], "metal", lin("#2f6f9a"), 14, "shell")
    M.tube([(0, -.06, .80), (0, -.30, .80), (0, -.34, .70)], .03, "metal", lin("#2f6f9a"), 8, "shell")
    M.tube([(0, .05, 1.08), (0, .55, 1.22), (0, .9, .95)], .016, "metal", lin("#8f9694"), 6, "shell")
    M.lathe((0, -.34, .12), [(0, 0), (.14, 0), (.18, .28), (.19, .29)], "plastic", lin("#d8432f"), 14)
    M.lathe((.45, -.3, .12), [(0, 0), (.12, .02), (.20, .12), (.18, .25), (.09, .33), (.12, .37)], "gold", BRASS, 16)
    M.export(OUT, "handpump", collide=[((0, 0, .6), (.3, .3, 1.2))])


def utility():
    M = Mesh(39)
    M.box((0, 0, .10), (1.5, .6, .20), "concrete", lin("#a9a397"))
    M.box((0, 0, .85), (1.35, .48, 1.30), "metal", lin("#8a9a8c"))
    M.box((0, 0, 1.53), (1.45, .58, .06), "metal", lin("#7a8a7c"))
    for s in (-1, 1):
        M.box((s * .33, -.245, .85), (.62, .02, 1.16), "metal", lin("#94a496"))
        for k in range(6):
            M.box((s * .33, -.262, 1.15 + k * .04), (.36, .015, .016), "metal", lin("#4a544c"), "detail")
    M.sign((-.45, -.262, .55), X, .40, .24, "sign_bits", 10, 4, 4, .006, "detail", False)
    M.sign((.12, -.262, .48), X, .42, .26, "sign_bits", 11, 4, 4, .006, "detail", False)
    M.export(OUT, "utility", collide=[((0, 0, .8), (1.45, .55, 1.6))])


def postbox():
    M = Mesh(43)
    c = lin("#c01f1a")
    M.lathe((0, 0, 0), [(.26, 0), (.26, .12), (.22, .14), (.22, 1.12), (.27, 1.15), (.27, 1.20), (.20, 1.34), (.07, 1.40), (0, 1.41)], "paint", c, 20, "shell")
    M.box((0, -.215, .98), (.24, .05, .035), "plastic", DK)
    M.box((0, -.222, .72), (.16, .012, .20), "paint", lin("#efe6cf"))
    M.export(OUT, "postbox", collide=[((0, 0, .7), (.5, .5, 1.4))])


def goalpost():
    M = Mesh(45)
    w, h = 5.0, 2.1
    M.tube([(-w / 2, 0, 0), (-w / 2, 0, h), (w / 2, 0, h), (w / 2, 0, 0)], .05, "metal", lin("#f0efe8"), 10, "shell")
    for s in (-1, 1):
        M.tube([(s * w / 2, 0, h), (s * w / 2, 1.0, h * .9), (s * w / 2, 1.5, 0)], .025, "metal", lin("#d8d6cc"), 6)
    for i in range(26):
        x = -w / 2 + w * i / 25
        M.tube([(x, 0, h), (x, 1.0, h * .88), (x, 1.5, 0)], .005, "cloth", lin("#e8e6dc"), 3, cap=False)
    for t in np.linspace(0, 1, 10):
        p = Vector((0, 1.0 * min(1, t * 2), h - .12 * h * min(1, t * 2))) if t < .5 else Vector((0, 1.0 + (t - .5), h * .88 * (1 - (t - .5) * 2)))
        M.tube([p - X * w / 2, p + X * w / 2], .005, "cloth", lin("#e8e6dc"), 3, cap=False)
    M.export(OUT, "goalpost", collide=[((-w / 2, 0, h / 2), (.12, .12, h)), ((w / 2, 0, h / 2), (.12, .12, h)), ((0, 0, h), (w, .12, .12)), ((0, 1.4, h / 2), (w, .1, h))])


def kabaddi_court():
    M = Mesh(49)
    w, l = 10.0, 13.0
    M.box((0, 0, .03), (l, w, .05), "cloth", lin("#2d6fb0"))
    M.box((0, 0, .032), (l - .2, w - 2.0, .05), "cloth", lin("#d8662a"))
    for x, t in ((0, .08), (-3.75, .05), (3.75, .05), (-4.75, .05), (4.75, .05), (-l / 2 + .1, .06), (l / 2 - .1, .06)):  # mid, baulk, bonus and end lines
        M.box((x, 0, .06), (t, w - 2.0, .006), "plastic", WHITE)
    for y in (-w / 2 + 1.0, w / 2 - 1.0):
        M.box((0, y, .06), (l - .2, .05, .006), "plastic", WHITE)
    for s in (-1, 1):
        for k in range(4):
            M.tube([(s * l / 2, -w / 2 + k * w / 3, 0), (s * l / 2, -w / 2 + k * w / 3, 2.6)], .035, "wood", lin("#8a6a3a"), 6)
        M.tube([(s * l / 2, -w / 2, 2.5), (s * l / 2, w / 2, 2.5)], .008, "rubber", DK, 4)
        for k in range(24):
            p = Vector((s * l / 2, -w / 2 + (k + .5) * w / 24, 2.5))
            for q in ([p - Y * .14, p + Y * .14, p - Z * .32], [p + Y * .14, p - Y * .14, p - Z * .32]):
                M.poly(q, "cloth", lin(("#f26a1b", "#f5f0dc", "#2e9e5b")[k % 3]), layer="detail")
    M.export(OUT, "kabaddi_court")


def cricket_pitch():
    M = Mesh(51)
    n = 14
    for i in range(n):
        y0, y1 = -11 + 22 * i / n, -11 + 22 * (i + 1) / n
        M.poly([(-1.6, y0, .012), (1.6, y0, .012), (1.6, y1, .012), (-1.6, y1, .012)], "ground_pitch")
    for s in (-1, 1):
        y = s * 10.06
        for a, b in (((-1.32, y), (1.32, y)), ((-1.32, y - s * 1.22), (1.32, y - s * 1.22))):
            M.box(((a[0] + b[0]) / 2, a[1], .016), (b[0] - a[0], .05, .004), "concrete", WHITE)
        for x in (-1.32, 1.32):
            M.box((x, y - s * .6, .016), (.05, 2.4, .004), "concrete", WHITE)
    M.export(OUT, "cricket_pitch")


def stumps():
    M = Mesh(52)
    for x in (-.09, 0, .09):
        M.tube([(x, 0, 0), (x, 0, .71)], .018, "wood", lin("#d8b06a"), 8, "shell")
    for x in (-.048, .048):
        M.tube([(x - .045, 0, .722), (x + .045, 0, .722)], .009, "wood", lin("#c79a50"), 6, "shell")
    M.export(OUT, "stumps")


def bat():
    """Grip at the origin, blade towards -Z; face to -Y."""
    M = Mesh(53)
    prof = [(-.30, .018, .016), (-.34, .054, .022), (-.50, .054, .030), (-.70, .054, .034), (-.82, .054, .026), (-.855, .046, .016)]
    rows = []
    for z, hw, t in prof:
        rows.append([(-hw, -.014, z), (hw, -.014, z), (hw, .004, z), (0, t, z), (-hw, .004, z), (-hw, -.014, z)])
    M.grid(rows, "wood", lin("#d9b77a"), smooth=False, flip=True)
    M.poly([r for r in rows[-1][:-1]][::-1], "wood", lin("#cfa96a"))
    M.tube([(0, 0, .10), (0, 0, -.18)], .017, "rubber", lin("#b81b1b"), 8, "shell")
    M.tube([(0, 0, -.17), (0, 0, -.32)], .015, "wood", lin("#d9b77a"), 8, "shell")
    M.sign((-.045, -.013, -.60), X, .09, .16, "sign_a", 10, depth=.003, frame=False)
    M.export(OUT, "bat")


def ball_tennis():
    M = Mesh(54)
    p = [(.033 * math.sin(t), -.033 * math.cos(t)) for t in np.linspace(0, math.pi, 10)]
    M.lathe((0, 0, 0), [(max(0, a), z) for a, z in p], "cloth", lin("#b4161b"), 16, "shell")
    M.tube([(.0335 * math.cos(a), .0335 * math.sin(a), 0) for a in np.linspace(0, TAU, 21)], .0016, "cloth", lin("#f2ece0"), 4, "detail", False)
    M.export(OUT, "ball")


def football():
    M = Mesh(55)
    for i in range(12):
        for j in range(8):
            t0, t1, a0, a1 = math.pi * j / 8, math.pi * (j + 1) / 8, TAU * i / 12, TAU * (i + 1) / 12
            P = lambda t, a: (.11 * math.sin(t) * math.cos(a), .11 * math.sin(t) * math.sin(a), -.11 * math.cos(t))
            q = [P(t0, a0), P(t0, a1), P(t1, a1), P(t1, a0)]
            q = q[1:] if j == 0 else (q[:3] if j == 7 else q)
            M.poly(q, "plastic", lin("#1b1b1d" if (i + j) % 3 == 0 else "#f0efe8"), layer="shell", smooth=True)
    M.export(OUT, "football")


def tiffin():
    M = Mesh(57)
    for k in range(4):
        M.lathe((0, 0, k * .062), [(0, 0), (.064, 0), (.068, .004), (.068, .052), (.071, .056), (.071, .062)], "chrome", lin("#d0d2d3"), 18, "shell")
    M.lathe((0, 0, .248), [(.071, 0), (.066, .016), (.02, .024), (.012, .036), (0, .038)], "chrome", lin("#d0d2d3"), 18, "shell")
    M.tube([(-.077, 0, .0), (-.077, 0, .30), (-.05, 0, .33), (.05, 0, .33), (.077, 0, .30), (.077, 0, 0)], .005, "chrome", STEEL, 6, "shell")
    M.box((0, -.0705, .15), (.05, .004, .05), "cloth", lin("#f2b01e"))
    M.export(OUT, "tiffin")


def dabba_tray():
    """The long wooden crate of forty dabbas."""
    M = Mesh(58)
    w, l = .62, 2.0
    M.box((0, 0, .02), (l, w, .035), "wood", lin("#8a6236"))
    for y in (-w / 2, w / 2):
        M.box((0, y, .12), (l, .03, .20), "wood", lin("#9a7040"))
    for x in (-l / 2, l / 2):
        M.box((x, 0, .12), (.03, w, .20), "wood", lin("#9a7040"))
    for i in range(10):
        for j in range(3):
            c = lin(M.r.choice(("#c9ccce", "#d8d9da", "#2b62a8", "#b8352a", "#3d7f56", "#d9a441")))
            p = (-l / 2 + .12 + i * .195, -.19 + j * .19, .04)
            M.lathe(p, [(0, 0), (.080, 0), (.084, .24), (.080, .26), (.02, .275), (0, .29)], "cloth" if c[0] < .6 else "chrome", c, 12, "shell")
            M.tube([(p[0] - .05, p[1], p[2] + .27), (p[0], p[1], p[2] + .32), (p[0] + .05, p[1], p[2] + .27)], .004, "metal", STEEL, 4)
    M.export(OUT, "dabba_tray")


def small():
    M = Mesh(60)
    M.lathe((0, 0, 0), [(0, 0), (.022, 0), (.032, .085)], "glassware", lin("#cfdcdc"), 12, "shell")
    M.lathe((0, 0, .004), [(0, 0), (.022, 0), (.029, .060), (0, .061)], "plastic", lin("#a05c30"), 12, "shell")
    M.export(OUT, "chai_glass")
    M = Mesh(61)
    M.box((0, 0, 0), (.072, .009, .150), "plastic", DK)
    M.poly([(-.033, -.005, -.070), (.033, -.005, -.070), (.033, -.005, .070), (-.033, -.005, .070)], "lightbox", lin("#8fc7ff"))
    M.export(OUT, "phone")
    M = Mesh(62)
    M.lathe((0, 0, 0), [(0, 0), (.045, .004), (.050, .022), (.044, .030)], "cloth", lin("#c9873a"), 14, "shell")
    M.lathe((0, 0, .026), [(0, 0), (.045, .004), (.043, .016), (0, .022)], "cloth", lin("#cc7f22"), 14, "shell")
    M.lathe((0, 0, .044), [(0, 0), (.046, 0), (.050, .012), (.036, .032), (0, .038)], "cloth", lin("#a9662a"), 14, "shell")
    M.export(OUT, "vadapav")
    M = Mesh(63)
    umbrella(M, (0, 0, -.72), .62, .78, ("#17171a", "#202024"))
    M.tube([(0, 0, -.72), (0, .04, -.78), (0, .07, -.73)], .010, "wood", lin("#5a3a22"), 6, "shell")
    M.export(OUT, "umbrella")


def footpath_clutter():
    """Newspaper spread, shoe-shine box, potted plants: filler that tells a story."""
    M = Mesh(64)
    for i in range(5):
        for j in range(3):
            M.box((-.8 + i * .4, -.2 + j * .34, .02 + M.r.uniform(0, .05)), (.34, .28, .03), "cloth", lin(M.r.choice(("#e9e4d4", "#dcd6c4", "#f0d9d2", "#d4dfe6"))), "detail")
            M.sign((-.95 + i * .4, -.32 + j * .34, .075), X, .28, .012, "hoarding", (i + j) % 4, 2, 2, .0, "detail", False) if False else None
    M.box((1.5, .1, .16), (.42, .30, .32), "wood", lin("#5b3c22"))
    M.box((1.5, .0, .36), (.26, .10, .06), "wood", lin("#6b4b2f"))
    for k in range(3):
        M.lathe((1.36 + k * .12, .16, .32), [(0, 0), (.03, 0), (.03, .04), (0, .042)], "metal", lin(("#1b1b1d", "#6b3a1c", "#a3261a")[k]), 8)
    for k in range(3):
        plant(M, (-1.6 + k * .32, .2, 0), 1.6)
    M.export(OUT, "clutter")


if __name__ == "__main__":
    for f in (chai_stall, vadapav_stall, fruit_cart, veg_cart, cloth_cart, flower_stall, bus_shelter, signal, katta, bin_set, barricade, tulsi, handpump, utility, postbox, goalpost, kabaddi_court,
              cricket_pitch, stumps, bat, ball_tennis, football, tiffin, dabba_tray, small, footpath_clutter):
        f()

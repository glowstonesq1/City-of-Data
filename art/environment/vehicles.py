"""Mumbai traffic. Nose points to Blender -Y (Godot +Z). Wheels and steering are separate objects with their own pivots."""
import math
import os
import sys

import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import TAU, WHITE, X, Y, Z, Mesh, lin

BLACK, RUB, STEEL, GLASS = lin("#141416"), lin("#17171a"), lin("#b9bcbf"), lin("#1c2a2e")


def smooth(t):
    t = min(1, max(0, t))
    return t * t * (3 - 2 * t)


def interp(y, table):
    ys = [a[0] for a in table]
    if y <= ys[0]:
        return table[0][1:]
    for a, b in zip(table, table[1:]):
        if y <= b[0]:
            t = smooth((y - a[0]) / (b[0] - a[0])) * .5 + (y - a[0]) / (b[0] - a[0]) * .5
            return [p + (q - p) * t for p, q in zip(a[1:], b[1:])]
    return table[-1][1:]


def wheel(M, layer, c, r, w, hub="#b9bcbf", spokes=0, cap=True):
    """Tyre with shoulder and tread blocks, rim, hub; axle along X."""
    c = Vector(c)
    q = Matrix.Rotation(math.pi / 2, 3, "Y")
    seg = 22
    prof = [(r * .62, -w * .42, "rubber", RUB), (r * .80, -w * .50, "rubber", RUB), (r * .95, -w * .46, "rubber", RUB), (r, -w * .32, "rubber", RUB), (r, w * .32, "rubber", RUB),
            (r * .95, w * .46, "rubber", RUB), (r * .80, w * .50, "rubber", RUB), (r * .62, w * .42, "rubber", RUB)]
    P = lambda rr, t, x: c + Vector((x, rr * math.cos(t), rr * math.sin(t)))
    for (r0, x0, m, col), (r1, x1, _, _) in zip(prof, prof[1:]):
        for k in range(seg):
            a, b = TAU * k / seg, TAU * (k + 1) / seg
            M.poly([P(r0, b, x0), P(r0, a, x0), P(r1, a, x1), P(r1, b, x1)][::-1], m, col, layer=layer, smooth=True)
    hc = lin(hub)
    if spokes:
        for k in range(seg):
            a, b = TAU * k / seg, TAU * (k + 1) / seg
            M.poly([P(r * .62, b, -w * .42), P(r * .62, a, -w * .42), P(r * .58, a, 0), P(r * .58, b, 0)], "chrome", hc, layer=layer)
            M.poly([P(r * .58, b, 0), P(r * .58, a, 0), P(r * .62, a, w * .42), P(r * .62, b, w * .42)], "chrome", hc, layer=layer)
        for k in range(spokes):
            a = TAU * k / spokes
            s = 1 if k % 2 else -1
            M.tube([P(.03, a + .5 * s, s * w * .3), P(r * .60, a, 0)], .0035, "chrome", hc, 3, layer, False)
        M.tube([P(0, 0, -w * .5), P(0, 0, w * .5)], .035, "chrome", hc, 8, layer)
        return
    for s in (-1, 1):
        rings = [(r * .62, w * .42), (r * .56, w * .30), (r * .40, w * .26), (r * .34, w * .34), (r * .14, w * .36), (0, w * .38)]
        for (r0, x0), (r1, x1) in zip(rings, rings[1:]):
            for k in range(seg):
                a, b = TAU * k / seg, TAU * (k + 1) / seg
                q = [P(r0, a, s * x0), P(r0, b, s * x0), P(r1, b, s * x1), P(r1, a, s * x1)]
                if r1 == 0:
                    q = q[:3]
                M.poly(q if s > 0 else q[::-1], "chrome" if cap else "paint", hc, layer=layer, smooth=True)
        for k in range(5):  # wheel nuts / vents
            a = TAU * k / 5
            M.box(P(r * .24, a, s * w * .365), (.012, .022, .022), "metal", BLACK, layer)


def lamp(M, at, r, col="#fff6dd", mat="lightbox", d=.05, dirn=-1, layer="shell"):
    at = Vector(at)
    n = 14
    ring = lambda rr, y: [at + Vector((rr * math.cos(TAU * k / n) * -dirn, y, rr * math.sin(TAU * k / n))) for k in range(n)]
    a, b, c = ring(r * 1.12, 0), ring(r, dirn * d), ring(r * .6, dirn * d * 1.35)
    for p, q, m, cc in ((a, b, "chrome", STEEL), (b, c, mat, lin(col))):
        for k in range(n):
            M.poly([p[k], p[(k + 1) % n], q[(k + 1) % n], q[k]], m, cc, layer=layer, smooth=True)
    M.poly(c, mat, lin(col), layer=layer)


def car(name, spec):
    """Lofted saloon/hatch. Tables run nose (-L/2) to tail."""
    M = Mesh(len(name) * 7)
    L, paint, roofc = spec["L"], lin(spec["paint"]), lin(spec.get("roof", spec["paint"]))
    axles, r = spec["axles"], spec["wheel"]
    sill = .24
    n = 78
    ys = [-L / 2 + L * i / n for i in range(n + 1)]
    A = spec["arch"] if "arch" in spec else r + .055
    sec = []
    for y in ys:
        belt, roof, wl, wb, wr = interp(y, spec["body"])
        bot = sill + .05 * (abs(y) > L / 2 - .25)
        arch = bot
        for a in axles:
            d = abs(y - a)
            if d < A:
                arch = max(arch, r + math.sqrt(A * A - d * d) - .02)
        sec.append((y, arch, belt, roof, wl, wb, wr))
    g0, g1 = spec["glass"]  # side glass extent
    pillars = spec["pillars"]
    for s in (1, -1):
        rows = []
        for y, arch, belt, roof, wl, wb, wr in sec:
            mid = arch + (belt - arch) * .55
            bulge = .03
            rows.append([(s * (wl - .02), y, arch), (s * wl, y, min(arch + .06, belt - .02)), (s * (wl + bulge), y, max(mid, arch + .08)), (s * (wb + .012), y, belt - .05), (s * wb, y, belt), (s * wr, y, roof)])
        for j in range(n):
            a, b = rows[j], rows[j + 1]
            yc = (ys[j] + ys[j + 1]) / 2
            for k in range(5):
                q = [a[k], a[k + 1], b[k + 1], b[k]]
                if k == 4:
                    if sec[j][3] - sec[j][2] < .04:
                        continue
                    isg = g0 < yc < g1 and not any(abs(yc - p) < .045 for p in pillars)
                    m, c = ("glassware", lin("#2e4147")) if isg else ("paint", roofc if spec.get("two_tone") else paint)
                else:
                    m, c = "paint", paint
                M.poly(q if s < 0 else q[::-1], m, c, smooth=True)
        # arch liners
        for a in axles:
            for k in range(10):
                t0, t1 = math.pi * k / 10, math.pi * (k + 1) / 10
                w = interp(a, spec["body"])[2]
                P = lambda t, x: (s * x, a + A * math.cos(t), r + A * math.sin(t) - .02)
                q = [P(t0, w - .02), P(t1, w - .02), P(t1, w - .30), P(t0, w - .30)]
                M.poly(q if s > 0 else q[::-1], "rubber", BLACK)
                M.poly(q if s < 0 else q[::-1], "rubber", BLACK)
    # bonnet, screens, roof, boot: the top skin
    fw, rw = spec["screens"]  # (front start, front end), (rear start, rear end)
    cols = 8
    for j in range(n):
        y0, y1 = ys[j], ys[j + 1]
        yc = (y0 + y1) / 2
        pts = []
        for y, arch, belt, roof, wl, wb, wr in (sec[j], sec[j + 1]):
            high = roof - belt >= .04
            h, w = (roof, wr) if high else (max(belt, roof), wb)
            pts.append([(w * (2 * i / cols - 1), y, h + .035 * (1 - (2 * i / cols - 1) ** 2)) for i in range(cols + 1)])
        g = fw[0] < yc < fw[1] or rw[0] < yc < rw[1]
        roofz = fw[1] <= yc <= rw[0]
        for i in range(cols):
            edge = g and (i == 0 or i == cols - 1)
            m, c = ("glassware", lin("#2e4147")) if g and not edge else ("paint", roofc if (roofz or spec.get("two_tone") and edge) else paint)
            M.poly([pts[0][i], pts[0][i + 1], pts[1][i + 1], pts[1][i]], m, c, smooth=True)
    # nose and tail caps
    for end, sg in ((0, 1), (-1, -1)):
        y, arch, belt, roof, wl, wb, wr = sec[end]
        q = [(-wl, y, arch), (wl, y, arch), (wb, y, belt), (-wb, y, belt)]
        M.poly(q if sg > 0 else q[::-1], "paint", paint)
    f, t = -L / 2, L / 2
    hw = interp(f, spec["body"])[2]
    for y, sg in ((f, -1), (t, 1)):  # bumpers
        pts = [(x, y + sg * (.07 - .10 * (abs(x) / hw) ** 3), .40) for x in np.linspace(-hw - .05, hw + .05, 11)]
        pts = [(-hw - .05, y - sg * .28, .40)] + pts + [(hw + .05, y - sg * .28, .40)]
        M.tube(pts, spec.get("bumper_r", .065), spec.get("bumper", "chrome"), lin(spec.get("bumper_col", "#c9ccce")), 8, "shell")
        M.sign((-.26 if sg < 0 else .26, y + sg * .10, .44), X if sg < 0 else -X, .52, .13, "sign_bits", spec["plate"], 4, 4, .02, "detail")
    gz = spec["grille_z"]
    M.box((0, f - .012, gz), (hw * spec.get("grille_w", 1.0), .03, .16), "plastic", BLACK)
    for k in range(5):
        M.box((0, f - .035, gz - .064 + k * .032), (hw * spec.get("grille_w", 1.0), .012, .010), "chrome", STEEL, "detail")
    for s in (-1, 1):
        lamp(M, (s * hw * .76, f - .005, gz + .005), spec.get("lamp", .085))
        M.box((s * hw * .80, t + .012, gz), (.24, .04, .13), "lightbox", lin("#8f1410"))
        M.box((s * hw * .80, t + .014, gz + .085), (.24, .04, .04), "lightbox", lin("#b8641a"), "detail")
        wb = interp(-.2, spec["body"])[3]
        M.box((s * (wb + .12), fw[1] - .18, spec["body"][3][1] + .07), (.16, .07, .11), "plastic", BLACK)  # mirrors
        M.tube([(s * (wb + .02), fw[1] - .18, spec["body"][3][1] + .02), (s * (wb + .08), fw[1] - .18, spec["body"][3][1] + .05)], .014, "plastic", BLACK, 5)
        for d in spec["doors"]:
            belt, _, wl, wb2, _ = interp(d, spec["body"])
            M.box((s * (wl + .022), d, (sill + belt) / 2 + .03), (.016, .012, belt - sill - .12), "plastic", lin("#0c0c0d"), "detail")
            M.box((s * (wl + .036), d + .16, belt - .12), (.02, .15, .028), "chrome", STEEL, "detail")
        M.box((s * (interp(0, spec["body"])[2] + .022), 0, sill + .16), (.012, L * .50, .03), "plastic", BLACK, "detail")
    # cabin: floor, seats, dash, wheel, driver silhouettes are separate actors
    M.box((0, .1, .34), (hw * 1.75, L * .62, .08), "plastic", lin("#2a2825"))
    for s in (-.36, .36):
        M.box((s, fw[1] + .55, .52), (.48, .50, .16), "cloth", lin(spec.get("seat", "#5a4a3c")))
        M.box((s, fw[1] + .82, .82), (.48, .14, .58), "cloth", lin(spec.get("seat", "#5a4a3c")), rot=Matrix.Rotation(-.18, 3, "X"))
    M.box((0, fw[1] + 1.45, .52), (1.15, .50, .16), "cloth", lin(spec.get("seat", "#5a4a3c")))
    M.box((0, fw[1] + 1.72, .82), (1.15, .14, .58), "cloth", lin(spec.get("seat", "#5a4a3c")), rot=Matrix.Rotation(-.18, 3, "X"))
    M.box((0, fw[0] + .48, .80), (hw * 1.7, .32, .16), "plastic", BLACK)
    M.tube([(.36 + .16 * math.cos(a), fw[0] + .72 + .05 * math.sin(a), .88 + .15 * math.sin(a)) for a in np.linspace(0, TAU, 15)], .013, "plastic", BLACK, 5)
    for k in range(9):  # dashboard marigolds
        M.lathe((-.35 + k * .085, fw[0] + .40, .885), [(0, 0), (.026, .012), (0, .03)], "cloth", lin("#f2a018" if k % 2 else "#e2571c"), 6)
    if spec.get("taxi"):
        yc = (fw[1] + rw[0]) / 2
        zr = interp(yc, spec["body"])[1]
        M.box((0, yc - .35, zr + .12), (.34, .14, .13), "lightbox", lin("#f4e08a"))
        for y in (yc - .1, yc + .5):
            M.tube([(-.55, y, zr + .02), (-.55, y, zr + .14), (.55, y, zr + .14), (.55, y, zr + .02)], .014, "chrome", STEEL, 5)
        for x in (-.55, -.18, .18, .55):
            M.tube([(x, yc - .1, zr + .14), (x, yc + .5, zr + .14)], .012, "chrome", STEEL, 5)
        M.box((hw + .05, fw[0] + .25, 1.02), (.10, .12, .16), "plastic", lin("#8f1410"), "detail")  # meter
    piv = {}
    tw = spec.get("tyre_w", .17)
    track = interp(0, spec["body"])[2] - .13
    for i, a in enumerate(axles):
        for s, tag in ((1, "l"), (-1, "r")):
            k = f"wheel_{'fr'[i]}{tag}"
            wheel(M, k, (s * track, a, r), r, tw, spec.get("hub", "#b9bcbf"))
            piv[k] = (s * track, a, r)
    h = max(b[2] for b in spec["body"])
    M.export("vehicles", name, smooth_angle=38, pivots=piv, collide=[((0, 0, h * .35), (hw * 2 + .06, L, h * .62)), ((0, .25, h * .8), (hw * 1.5, L * .48, h * .4))], empties={"Driver": (.36, fw[1] + .62, .60)})


# y, belt z, roof z, half width low, half width belt, half width roof
PADMINI = dict(L=3.95, paint="#17171a", roof="#f0b90f", two_tone=True, wheel=.29, axles=(-1.22, 1.14), glass=(-.62, 1.02), pillars=(-.60, .22, 1.0), doors=(-.52, .26, 1.0), screens=((-.86, -.42), (.98, 1.40)),
               body=[(-1.975, .74, .74, .68, .64, .6), (-1.80, .83, .83, .72, .70, .6), (-.90, .90, .90, .74, .72, .60), (-.86, .91, .93, .74, .72, .62), (-.42, .93, 1.36, .74, .72, .56), (.2, .93, 1.40, .74, .72, .56),
                     (.98, .93, 1.36, .74, .72, .55), (1.40, .92, .95, .73, .71, .60), (1.46, .91, .91, .73, .71, .60), (1.85, .86, .86, .71, .69, .60), (1.975, .78, .78, .68, .65, .60)],
               grille_z=.66, plate=0, taxi=True, lamp=.10, seat="#8c2a2a", hub="#d5d7d8")
HATCH = dict(L=3.60, paint="#b8bcc0", wheel=.28, axles=(-1.16, 1.18), glass=(-.66, 1.30), pillars=(-.62, .28, 1.02), doors=(-.50, .30, 1.10), screens=((-1.02, -.44), (1.40, 1.72)), bumper="plastic", bumper_col="#a9adb1", bumper_r=.10,
             body=[(-1.80, .70, .70, .70, .62, .6), (-1.62, .84, .84, .74, .72, .6), (-1.08, .95, .95, .76, .74, .62), (-1.02, .96, .98, .76, .74, .64), (-.44, .98, 1.46, .76, .74, .60), (.3, .99, 1.50, .76, .74, .60),
                   (1.40, 1.00, 1.43, .75, .73, .57), (1.72, .99, 1.05, .73, .70, .60), (1.76, .98, .98, .72, .69, .60), (1.80, .90, .90, .70, .66, .60)], grille_z=.64, grille_w=.8, plate=2, lamp=.095, seat="#3a3c40")
SEDAN = dict(L=4.25, paint="#7a1f22", wheel=.30, axles=(-1.34, 1.24), glass=(-.66, 1.10), pillars=(-.62, .30, 1.08), doors=(-.50, .34, 1.10), screens=((-1.0, -.42), (1.06, 1.60)), bumper="plastic", bumper_col="#6d1b1e", bumper_r=.10,
             body=[(-2.125, .68, .68, .74, .66, .6), (-1.92, .82, .82, .79, .76, .6), (-1.06, .93, .93, .81, .78, .62), (-1.0, .94, .96, .81, .78, .64), (-.42, .96, 1.40, .81, .78, .62), (.2, .97, 1.44, .81, .78, .62),
                   (1.06, .97, 1.38, .80, .77, .60), (1.60, .97, 1.00, .79, .76, .64), (1.66, .97, .97, .79, .76, .64), (2.0, .95, .95, .78, .74, .62), (2.125, .82, .82, .74, .68, .60)], grille_z=.62, plate=3, lamp=.10, seat="#c9b68f")


def auto():
    """Bajaj-style three-wheeler: black tub, yellow canopy, the sound of Mumbai."""
    M = Mesh(3)
    blk, yel, grn = lin("#16181a"), lin("#f2b90c"), lin("#1d1f21")
    # tub: side profile lofted across the width. stations along y: (y, half width, floor z, side top z)
    st = [(-1.28, .16, .42, .86), (-1.20, .27, .36, 1.00), (-1.05, .38, .31, 1.06), (-.85, .48, .28, 1.07), (-.62, .58, .27, .66), (-.50, .61, .27, .42), (-.10, .63, .27, .40), (.02, .64, .27, .42), (.14, .65, .27, .78), (.50, .655, .27, .86),
          (.95, .655, .30, .94), (1.22, .64, .38, .98), (1.34, .58, .48, .96)]
    ys = np.linspace(-1.28, 1.34, 64)
    sec = [(y, *interp(y, st)) for y in ys]
    for s in (1, -1):
        rows = []
        for y, w, f, t in sec:
            b = f
            if y > .42:  # rear wheel arch
                d = abs(y - .82)
                if d < .30:
                    b = max(f, .21 + math.sqrt(.09 - d * d))
            b = min(b, t - .03)
            rows.append([(s * (w - .05), y, b), (s * w, y, b + (t - b) * .25), (s * (w + .015), y, b + (t - b) * .65), (s * (w - .01), y, t)])
        for a, b in zip(rows, rows[1:]):
            for k in range(3):
                q = [a[k], a[k + 1], b[k + 1], b[k]]
                M.poly(q if s < 0 else q[::-1], "paint", blk, smooth=True)
                M.poly(q if s > 0 else q[::-1], "paint", grn, smooth=True)
        M.tube([(s * (w - .01), y, t + .012) for y, w, f, t in sec[::2]], .016, "chrome", STEEL, 5, "shell")
        M.box((s * .665, .60, .70), (.010, 1.1, .05), "paint", yel, "detail")
    for a, b in zip(sec, sec[1:]):
        M.poly([(-a[1] + .05, a[0], a[2] + .02), (a[1] - .05, a[0], a[2] + .02), (b[1] - .05, b[0], b[2] + .02), (-b[1] + .05, b[0], b[2] + .02)], "rubber", lin("#2b2a28"))
    # nose cap and apron
    y0, w0, f0, t0 = sec[0]
    M.poly([(-w0, y0, f0), (w0, y0, f0), (w0, y0, t0), (-w0, y0, t0)], "paint", blk)
    cow = [(y, w, t) for y, w, f, t in sec if y < -.80]
    for a, b in zip(cow, cow[1:]):
        M.poly([(-a[1], a[0], a[2]), (a[1], a[0], a[2]), (b[1], b[0], b[2] + .02), (-b[1], b[0], b[2] + .02)], "paint", blk, smooth=True)
    M.box((0, -.80, .86), (.92, .05, .46), "paint", grn)
    M.box((0, -.77, 1.02), (.52, .06, .14), "plastic", lin("#2c2c2e"))
    M.poly([(.0 + .06 * math.cos(TAU * k / 14), -.735, 1.03 + .06 * math.sin(TAU * k / 14)) for k in range(14)][::-1], "lightbox", lin("#dfe8d8"), layer="detail")
    lamp(M, (0, -1.285, .72), .085)
    for s in (-1, 1):
        lamp(M, (s * .26, -1.215, .84), .032, "#e87a1a", d=.03, layer="detail")
    # front mudguard
    for k in range(9):
        a0, a1 = math.pi * (.12 + .76 * k / 9), math.pi * (.12 + .76 * (k + 1) / 9)
        P = lambda a, x: (x, -1.02 + .27 * math.cos(a) * -1, .21 + .27 * math.sin(a))
        M.poly([P(a0, -.09), P(a0, .09), P(a1, .09), P(a1, -.09)], "paint", yel, smooth=True)
        M.poly([P(a1, -.09), P(a1, .09), P(a0, .09), P(a0, -.09)], "paint", yel, smooth=True)
    # screen frame and glass
    A, B = Vector((0, -.88, 1.08)), Vector((0, -.56, 1.70))
    for s in (-1, 1):
        M.tube([A + X * s * .46, B + X * s * .50], .022, "paint", blk, 6, "shell")
        M.tube([(s * .50, -.56, 1.70), (s * .62, .10, 1.74), (s * .62, 1.18, 1.62)], .020, "paint", blk, 6, "shell")
        M.tube([(s * .63, .12, .80), (s * .62, .10, 1.74)], .018, "chrome", STEEL, 6, "shell")
        M.tube([(s * .64, 1.16, .96), (s * .62, 1.18, 1.62)], .018, "paint", blk, 6, "shell")
    M.tube([B - X * .5, B + X * .5], .022, "paint", blk, 6, "shell")
    M.poly([A - X * .45, A + X * .45, B + X * .48, B - X * .48], "glassware", lin("#7fa0a6"))
    M.tube([A + X * .05 + Vector((0, -.03, .02)), A + X * -.2 + Vector((0, .13, .34))], .007, "plastic", BLACK, 4)
    M.sign(B + Vector((-.36, -.075, -.16)), X, .72, .15, "sign_bits", 8, 4, 4, .02)
    # canopy: ribbed rexine over hoops
    hoops = [(-.62, .50, 1.70, .09), (-.30, .59, 1.75, .12), (.10, .64, 1.77, .14), (.50, .655, 1.77, .14), (.90, .655, 1.73, .14), (1.20, .65, 1.62, .13), (1.33, .62, 1.40, .08), (1.37, .60, 1.00, .02)]
    rows = []
    for y in np.linspace(-.62, 1.37, 30):
        w, z, c = interp(y, hoops)
        sag = .012 * math.cos(y * 18)
        row = []
        for i in range(17):
            t = i / 16 * 2 - 1
            row.append(Vector((w * math.copysign(min(1, abs(t) ** .8 * 1.04), t), y, z + c * (1 - abs(t) ** 3.2) - (.16 * max(0, abs(t) - .86) / .14) + sag)))
        rows.append(row)
    M.grid(rows, "cloth", yel, flip=False)
    M.grid([[p - Z * .018 for p in r] for r in rows], "cloth", lin("#8a6a1a"), flip=True)
    for s in (-1, 1):  # side fringe and rolled rain curtain
        M.tube([(s * .655, -.35, 1.60), (s * .668, .4, 1.63), (s * .665, 1.1, 1.52)], .035, "cloth", blk, 7, "shell")
        for k in range(22):
            M.box((s * .665, -.32 + k * .065, 1.545), (.004, .045, .07), "cloth", lin("#c8201c" if k % 2 else "#f5e9c8"), "detail")
    M.poly([(-.34, 1.375, 1.12), (-.34, 1.36, 1.36), (.34, 1.36, 1.36), (.34, 1.375, 1.12)], "glassware", lin("#4a5a5c"))
    # tail
    y1, w1, f1, t1 = sec[-1]
    M.poly([(w1, y1, f1), (-w1, y1, f1), (-w1, y1, t1), (w1, y1, t1)], "paint", blk)
    M.box((0, y1 + .012, .80), (.92, .02, .20), "paint", yel)
    M.sign((.46, y1 + .02, .71), -X, .92, .20, "sign_bits", 8, 4, 4, .012)
    M.sign((.24, y1 + .015, .52), -X, .48, .13, "sign_bits", 1, 4, 4, .015)
    for s in (-1, 1):
        M.box((s * .50, y1 + .02, .62), (.11, .04, .15), "lightbox", lin("#8f1410"))
    M.tube([(-.60, y1 + .06, .40), (.60, y1 + .06, .40)], .028, "chrome", STEEL, 7, "shell")
    for k in range(7):
        M.box((-.2 + k * .066, y1 + .008, .57 + .04), (.02, .02, .02), "plastic", BLACK, "detail")
    # seats
    red = lin("#7c1d1a")
    M.box((0, -.18, .66), (.52, .34, .12), "cloth", red)
    M.box((0, -.18, .46), (.44, .26, .34), "metal", lin("#2a2b2c"))
    M.box((0, .05, .98), (.50, .06, .26), "cloth", red)
    M.box((0, .74, .62), (1.14, .52, .16), "cloth", red)
    M.box((0, .72, .42), (1.10, .46, .28), "metal", lin("#2a2b2c"))
    M.box((0, 1.06, .98), (1.14, .12, .62), "cloth", red, rot=Matrix.Rotation(-.12, 3, "X"))
    for k in range(-4, 5):
        M.box((k * .125, .985, .98), (.010, .02, .58), "cloth", lin("#5a1412"), "detail")
    M.box((.40, -.70, 1.20), (.11, .12, .19), "metal", lin("#b03a1c"))  # fare meter
    M.box((.40, -.63, 1.22), (.07, .01, .05), "lightbox", lin("#ff5a3c"), "detail")
    # steering group (handlebar turns with the front wheel)
    c = Vector((0, -.70, 1.06))
    M.tube([(0, -.98, .40), c], .024, "metal", lin("#3a3b3c"), 7, "steer")
    M.tube([c + Vector((-.36, .10, .06)), c + Vector((-.20, .02, .05)), c + Vector((.20, .02, .05)), c + Vector((.36, .10, .06))], .014, "chrome", STEEL, 7, "steer")
    for s in (-1, 1):
        M.tube([c + Vector((s * .25, .045, .055)), c + Vector((s * .37, .105, .06))], .021, "rubber", BLACK, 7, "steer")
    for s in (-1, 1):  # mirrors
        M.tube([(s * .50, -.74, 1.30), (s * .68, -.84, 1.36)], .008, "chrome", STEEL, 4)
        M.box((s * .72, -.85, 1.38), (.12, .02, .09), "chrome", STEEL)
    for k in range(7):
        M.lathe((-.20 + k * .066, -.60, 1.62 - .05 * math.sin(math.pi * k / 6)), [(0, 0), (.024, .012), (0, .028)], "cloth", lin("#f2a018" if k % 2 else "#e2571c"), 6)
    wheel(M, "wheel_f", (0, -1.02, .21), .21, .10, "#c9ccce")
    for s, t in ((1, "l"), (-1, "r")):
        wheel(M, f"wheel_r{t}", (s * .56, .82, .21), .21, .11, "#c9ccce")
    M.export("vehicles", "auto", smooth_angle=38, pivots={"wheel_f": (0, -1.02, .21), "wheel_rl": (.56, .82, .21), "wheel_rr": (-.56, .82, .21), "steer": (0, -.98, .40)},
             collide=[((0, .1, .65), (1.32, 2.5, .8)), ((0, .4, 1.4), (1.25, 1.9, .8))], empties={"Driver": (0, -.16, .72), "Passenger": (.28, .70, .70)})


def bus():
    """Red single-decker city bus, fictional livery."""
    M = Mesh(19)
    red, cream = lin("#c01f1a"), lin("#efe3c6")
    L, w, h0, h1 = 10.4, 1.25, .42, 3.05
    axles, r = (-3.1, 2.5), .48
    n = 104
    ys = [-L / 2 + L * i / n for i in range(n + 1)]
    belt, top = 1.42, 2.42
    def arch(y):
        z = h0
        for a in axles:
            d = abs(y - a)
            if d < .60:
                z = max(z, r + math.sqrt(.36 - d * d) - .05)
        return z
    doors = [(-4.55, -3.75), (3.55, 4.45)]
    wins = [(-3.55 + k * 1.02, -3.55 + k * 1.02 + .92) for k in range(7)] + [(4.55 - .0, 5.0)]
    for s in (1, -1):
        for y0, y1 in zip(ys, ys[1:]):
            yc = (y0 + y1) / 2
            e = lambda y: w - .10 * smooth((abs(y) - (L / 2 - .35)) / .35)
            Q = lambda za, zb, oa=0, ob=0: [(s * (e(y0) - oa), y0, za), (s * (e(y0) - ob), y0, zb), (s * (e(y1) - ob), y1, zb), (s * (e(y1) - oa), y1, za)]
            put = lambda q, m, c: M.poly(q if s < 0 else q[::-1], m, c, smooth=True)
            door = s > 0 and any(a < yc < b for a, b in doors)  # left-hand side, kerb side in India
            a0, a1 = arch(y0), arch(y1)
            if door:
                put(Q(h0, .50), "paint", red)
            else:
                q = [(s * e(y0), y0, a0), (s * e(y0), y0, 1.12), (s * e(y1), y1, 1.12), (s * e(y1), y1, a1)]
                put(q, "paint", red)
                put(Q(1.12, 1.24), "paint", cream)
                put(Q(1.24, belt), "paint", red)
            glass = any(a < yc < b for a, b in wins)
            if not door:
                put(Q(belt, top), *(("glassware", lin("#33474c")) if glass else ("paint", red)))
            put(Q(top, 2.72), "paint", cream)
            put(Q(2.72, h1, 0, .22), "paint", red)
    for y0, y1 in zip(ys, ys[1:]):
        rows = [[((w - .22) * (2 * i / 8 - 1), y, h1 + .05 * (1 - (2 * i / 8 - 1) ** 2)) for i in range(9)] for y in (y0, y1)]
        M.grid(rows, "paint", lin("#c9c3b4"))
    yf, yb = -L / 2, L / 2
    ew = w - .10
    M.poly([(-ew, yf, h0), (ew, yf, h0), (ew, yf, 1.30), (-ew, yf, 1.30)], "paint", red)
    M.poly([(-ew, yf, 1.30), (ew, yf, 1.30), (ew, yf + .06, 2.45), (-ew, yf + .06, 2.45)], "glassware", lin("#3a5056"))
    M.box((0, yf + .0, 1.88), (.05, .05, 1.15), "paint", red)
    M.poly([(-ew, yf + .06, 2.45), (ew, yf + .06, 2.45), (ew - .2, yf + .10, h1), (-ew + .2, yf + .10, h1)], "paint", cream)
    M.sign((-.85, yf + .07, 2.52), X, 1.7, .36, "sign_bits", 4, 4, 4, .05)
    M.poly([(ew, yb, h0), (-ew, yb, h0), (-ew, yb, 1.5), (ew, yb, 1.5)], "paint", red)
    M.poly([(ew, yb, 1.5), (-ew, yb, 1.5), (-ew, yb, 2.35), (ew, yb, 2.35)], "glassware", lin("#33474c"))
    M.poly([(ew, yb, 2.35), (-ew, yb, 2.35), (-ew + .2, yb, h1), (ew - .2, yb, h1)], "paint", red)
    M.sign((.6, yb + .0, 2.46), -X, 1.2, .30, "sign_bits", 4, 4, 4, .04)
    for y, sg in ((yf, -1), (yb, 1)):
        M.box((0, y + sg * .08, .56), (2.36, .18, .22), "plastic", lin("#2b2b2d"))
        M.sign((-.3 if sg < 0 else .3, y + sg * .17, .50), X if sg < 0 else -X, .6, .15, "sign_bits", 2, 4, 4, .02, "detail")
    for s in (-1, 1):
        lamp(M, (s * .88, yf - .005, .90), .12)
        M.box((s * .95, yb + .01, 1.05), (.18, .05, .40), "lightbox", lin("#8f1410"))
        M.tube([(s * 1.16, yf + .1, 2.3), (s * 1.42, yf - .15, 2.25), (s * 1.42, yf - .15, 1.95)], .016, "metal", BLACK, 5, "shell")
        M.box((s * 1.42, yf - .15, 1.86), (.20, .05, .34), "plastic", BLACK)
        for z in (1.72, 1.98):  # window bars
            M.tube([(s * 1.262, -3.5, z), (s * 1.262, 3.4, z)], .010, "chrome", STEEL, 4)
    M.box((0, 0, .62), (2.4, L - .3, .06), "rubber", lin("#4a4a48"))
    for y in np.arange(-2.9, 4.0, .82):
        for s in (-1, 1):
            if s > 0 and 3.3 < y < 4.6:
                continue
            M.box((s * .78, y, 1.02), (.82, .40, .08), "plastic", lin("#1d4f9a"), "detail")
            M.box((s * .78, y + .20, 1.32), (.82, .06, .62), "plastic", lin("#1d4f9a"), "detail")
            M.box((s * .78, y, .82), (.6, .3, .36), "metal", lin("#555555"), "detail", skip="zZ")
        M.tube([(-.30, y, .62), (-.30, y, 2.6)], .016, "chrome", lin("#f2b01e"), 5)
    for s in (-.3, .3):
        M.tube([(s, -3.5, 2.45), (s, 4.4, 2.45)], .016, "chrome", STEEL, 5)
    for y in (-2, 1, 3.6):
        M.box((0, y, 2.92), (.25, 1.1, .04), "lightbox", lin("#eef4ff"))
    piv = {}
    for i, a in enumerate(axles):
        for s, t in ((1, "l"), (-1, "r")):
            k = f"wheel_{'fr'[i]}{t}"
            piv[k] = (s * 1.02, a, r)
            wheel(M, k, piv[k], r, .30 if i else .26, "#b01c18", cap=False)
    M.export("vehicles", "bus", smooth_angle=35, pivots=piv, collide=[((0, 0, 1.75), (2.5, L, 2.6))], empties={"Driver": (-.62, -4.45, 1.12)})


def two_wheeler(name, scooter, col):
    M = Mesh(31)
    c, dk = lin(col), lin("#1b1c1e")
    r = .225 if scooter else .30
    f, b = (-.64, .62) if scooter else (-.68, .66)
    if scooter:
        # apron, floorboard, bulbous tail as lofted skins
        ap = [(-.50, .36, .17), (-.44, .52, .19), (-.40, .70, .21), (-.43, .86, .20), (-.47, .96, .14)]
        rows = [[(hw * math.sin(t * math.pi / 2), y + .10 * (1 - math.cos(t * math.pi / 2)) * 1.0, z) for t in np.linspace(-1, 1, 11)] for y, z, hw in ap]
        M.grid(rows, "paint", c)
        M.grid([[(x, y + .025, z) for x, y, z in q] for q in rows], "paint", dk, flip=True)
        M.box((0, -.16, .30), (.30, .52, .07), "plastic", dk)
        M.box((0, -.16, .255), (.34, .56, .04), "paint", c)
        body = [(.06, .10, .30, .56), (.14, .15, .27, .66), (.34, .19, .28, .72), (.60, .20, .34, .74), (.84, .16, .46, .74), (.98, .07, .58, .72)]
        rows = []
        for y in np.linspace(.06, .98, 15):
            hw, z0, z1 = interp(y, body)
            rows.append([(hw * math.cos(a) * (1 if math.sin(a) > 0 else 1.08), y, (z0 + z1) / 2 + (z1 - z0) / 2 * math.sin(a)) for a in np.linspace(0, TAU, 17)])
        M.grid(rows, "paint", c, flip=True)
        M.poly(rows[0], "paint", c)
        M.poly(rows[-1][::-1], "paint", c)
        seat = (.04, .86, .78, .15)
    else:
        tank = [(-.36, .05, .62, .74), (-.26, .12, .62, .84), (-.05, .15, .62, .88), (.14, .10, .62, .80), (.20, .06, .62, .74)]
        rows = []
        for y in np.linspace(-.36, .20, 12):
            hw, z0, z1 = interp(y, tank)
            rows.append([(hw * math.cos(a), y, (z0 + z1) / 2 + (z1 - z0) / 2 * math.sin(a)) for a in np.linspace(0, TAU, 17)])
        M.grid(rows, "paint", c, flip=True)
        M.box((0, -.02, .40), (.22, .34, .30), "metal", lin("#8c8f91"))
        for k in range(6):
            M.box((0, -.10, .47 + k * .025), (.26, .22, .009), "metal", lin("#a5a8aa"), "detail")
        M.tube([(0, -.46, .80), (0, -.30, .56), (0, .0, .25), (0, .36, .34), (0, b, r)], .022, "metal", dk, 6, "shell")
        M.tube([(0, -.30, .66), (0, .30, .66), (0, .86, .70)], .020, "metal", dk, 6, "shell")
        for s in (-1, 1):
            M.tube([(s * .09, .52, .66), (s * .10, b, r)], .020, "chrome", STEEL, 6, "shell")
            M.box((s * .13, .48, .56), (.05, .34, .15), "paint", c)
        M.tube([(.09, -.16, .34), (.12, -.10, .22), (.14, .30, .20), (.15, .85, .30)], .032, "chrome", STEEL, 8, "shell")
        seat = (.14, .84, .78, .13)
    y0, y1, z, hw = seat
    rows = [[(hw * t * (1 - .25 * (y < y0 + .1)), y, z + .05 * (1 - t * t) + .03 * smooth((y - .4) / .2)) for t in np.linspace(-1, 1, 7)] for y in np.linspace(y0, y1, 9)]
    M.grid(rows, "cloth", lin("#1d1a18"))
    M.box((0, (y0 + y1) / 2, z - .02), (hw * 1.9, y1 - y0, .05), "cloth", lin("#1d1a18"))
    M.tube([(-.13, .72, .74), (-.15, 1.0, .82), (.15, 1.0, .82), (.13, .72, .74)], .012, "chrome", STEEL, 6, "shell")
    M.box((0, 1.0 if scooter else .92, .62), (.14, .04, .07), "lightbox", lin("#8f1410"))
    M.sign((.14, (1.01 if scooter else .96), .44), -X, .28, .10, "sign_bits", 3, 4, 4, .012, "detail")
    for y in (b,):  # rear mudguard
        for k in range(8):
            a0, a1 = math.pi * (.0 + .75 * k / 8), math.pi * (.0 + .75 * (k + 1) / 8)
            P = lambda a, x: (x, y + (r + .035) * math.cos(a), r + (r + .035) * math.sin(a))
            M.poly([P(a0, .06), P(a0, -.06), P(a1, -.06), P(a1, .06)], "plastic", dk, smooth=True)
            M.poly([P(a1, .06), P(a1, -.06), P(a0, -.06), P(a0, .06)], "plastic", dk, smooth=True)
    # steering group
    hb = Vector((0, -.42 if scooter else -.44, 1.00 if scooter else .96))
    for s in (-1, 1):
        M.tube([(s * .055, f, r), (s * .055, -.50, .70)], .017, "chrome", STEEL, 6, "steer")
    M.tube([(0, -.53, .62), hb], .024, "metal", dk, 6, "steer")
    M.tube([hb + Vector((-.33, .12, .02)), hb + Vector((-.12, 0, .03)), hb + Vector((.12, 0, .03)), hb + Vector((.33, .12, .02))], .013, "chrome", STEEL, 6, "steer")
    for s in (-1, 1):
        M.tube([hb + Vector((s * .23, .065, .025)), hb + Vector((s * .34, .125, .02))], .018, "rubber", BLACK, 6, "steer")
        M.tube([hb + Vector((s * .18, .03, .03)), hb + Vector((s * .25, .0, .20))], .006, "chrome", STEEL, 4, "steer")
        M.lathe(hb + Vector((s * .25, 0, .20)), [(0, -.02), (.05, 0), (.05, .02), (0, .035)], "plastic", BLACK, 10, "steer")
    lamp(M, (0, hb.y - .10, hb.z - .04), .075, layer="steer")
    for k in range(7):
        a0, a1 = math.pi * (.15 + .7 * k / 7), math.pi * (.15 + .7 * (k + 1) / 7)
        P = lambda a, x: (x, f + (r + .03) * math.cos(a), r + (r + .03) * math.sin(a))
        M.poly([P(a0, .06), P(a0, -.06), P(a1, -.06), P(a1, .06)], "paint", c, layer="steer", smooth=True)
        M.poly([P(a1, .06), P(a1, -.06), P(a0, -.06), P(a0, .06)], "paint", c, layer="steer", smooth=True)
    M.tube([(.12, .05, .18), (.20, .10, .02)], .010, "metal", dk, 5)
    wheel(M, "wheel_f", (0, f, r), r, .09, "#c5c8ca", 0 if scooter else 18)
    wheel(M, "wheel_r", (0, b, r), r, .10, "#c5c8ca", 0 if scooter else 18)
    M.export("vehicles", name, smooth_angle=42, pivots={"wheel_f": (0, f, r), "wheel_r": (0, b, r), "steer": (0, -.53, .62)}, collide=[((0, .05, .5), (.5, 1.7, 1.0))], empties={"Driver": (0, .30, .80)})


def bicycle():
    """Dabbawala's black roadster with a crate rack."""
    M = Mesh(47)
    k, r = lin("#16181a"), .345
    f, b = -.56, .56
    bb, seat, head = Vector((0, .12, .30)), Vector((0, .26, .84)), Vector((0, -.40, .86))
    for p, q in ((bb, seat), (head, bb), (head + Z * .04, seat - Z * .06), (bb, Vector((.05, b, r))), (bb, Vector((-.05, b, r))), (seat - Z * .06, Vector((.05, b, r))), (seat - Z * .06, Vector((-.05, b, r)))):
        M.tube([p, q], .016, "paint", k, 7, "shell")
    M.box(seat + Vector((0, .04, .07)), (.17, .25, .06), "cloth", lin("#4a2a18"))
    M.box((0, b + .02, .76), (.34, .52, .03), "metal", k)
    for s in (-.14, .14):
        M.tube([(s, b - .2, .75), (s * .5, b, r)], .010, "metal", k, 5)
    M.lathe(bb - Vector((0, 0, .10)), [(0, 0)] * 1 + [(.0, .0)], "chrome", STEEL, 6) if False else None
    for s in (-1, 1):
        M.tube([bb + X * s * .04, bb + Vector((s * .07, -.10 * s, -.13 * s))], .010, "chrome", STEEL, 5)
        M.box(bb + Vector((s * .12, -.10 * s, -.13 * s)), (.09, .07, .02), "rubber", BLACK, "detail")
    M.tube([head + Z * .06 - Y * .0, head + Z * .20], .014, "chrome", STEEL, 6, "steer")
    M.tube([head + Vector((-.27, .22, .20)), head + Vector((-.25, .0, .22)), head + Vector((0, -.03, .20)), head + Vector((.25, 0, .22)), head + Vector((.27, .22, .20))], .011, "chrome", STEEL, 6, "steer")
    for s in (-1, 1):
        M.tube([head + Z * .02, Vector((s * .05, f, r))], .012, "paint", k, 6, "steer")
    for c, l in (((0, f, r), "steer"), ((0, b, r), "shell")):
        for j in range(8):
            a0, a1 = math.pi * (.05 + .8 * j / 8), math.pi * (.05 + .8 * (j + 1) / 8)
            P = lambda a, x: (x, c[1] + (r + .025) * math.cos(a), r + (r + .025) * math.sin(a))
            for q in ([P(a0, .03), P(a0, -.03), P(a1, -.03), P(a1, .03)], [P(a1, .03), P(a1, -.03), P(a0, -.03), P(a0, .03)]):
                M.poly(q, "paint", k, layer=l, smooth=True)
    wheel(M, "wheel_f", (0, f, r), r, .045, "#c5c8ca", 24)
    wheel(M, "wheel_r", (0, b, r), r, .045, "#c5c8ca", 24)
    M.export("vehicles", "bicycle", smooth_angle=42, pivots={"wheel_f": (0, f, r), "wheel_r": (0, b, r), "steer": tuple(head)}, collide=[((0, 0, .5), (.35, 1.6, 1.0))], empties={"Driver": tuple(seat)})


def train():
    """Suburban local coach: 20 m, open doorways, hanging grab handles. Instanced to make a rake."""
    M = Mesh(61)
    body, band, pur = lin("#d9d6c8"), lin("#7a1f5c"), lin("#e6e3d8")
    L, w, z0, z1 = 20.0, 1.62, 1.05, 3.55
    doors = [(-7.4, -5.9), (-.9, .9), (5.9, 7.4)]
    wins = []
    for a, b in ((-9.6, -7.6), (-5.7, -1.1), (1.1, 5.7), (7.6, 9.6)):
        n = max(1, int((b - a) / 1.15))
        wins += [(a + (b - a) * (i + .12) / n, a + (b - a) * (i + .88) / n) for i in range(n)]
    ys = sorted({-L / 2, L / 2, *[v for p in doors + wins for v in p]})
    for s in (1, -1):
        for y0, y1 in zip(ys, ys[1:]):
            yc = (y0 + y1) / 2
            put = lambda za, zb, m, c, oa=0, ob=0: M.poly([(s * (w - oa), y0, za), (s * (w - ob), y0, zb), (s * (w - ob), y1, zb), (s * (w - oa), y1, za)][:: 1 if s < 0 else -1], m, c)
            if any(a < yc < b for a, b in doors):
                put(3.05, 3.30, "paint", band)
            else:
                put(z0, 1.35, "paint", band)
                put(1.35, 1.90, "paint", body)
                g = any(a < yc < b for a, b in wins)
                put(1.90, 2.70, *(("glassware", lin("#33474c")) if g else ("paint", body)))
                put(2.70, 3.05, "paint", body)
                put(3.05, 3.30, "paint", band)
            put(3.30, z1, "paint", body, 0, .28)
        for z in (2.05, 2.20, 2.35, 2.50):
            M.tube([(s * (w + .01), -9.6, z), (s * (w + .01), -7.6, z)], .007, "metal", STEEL, 3)
        for a, b in doors:
            for y in (a + .05, b - .05, (a + b) / 2):
                M.tube([(s * (w - .06), y, z0 + .05), (s * (w - .06), y, 3.0)], .020, "chrome", STEEL, 6)
    rows = [[((w - .28) * t, y, z1 + .30 * (1 - t * t)) for t in np.linspace(-1, 1, 11)] for y in np.linspace(-L / 2, L / 2, 12)]
    M.grid(rows, "paint", lin("#a9a79d"))
    for y in np.linspace(-8, 8, 6):
        M.box((0, y, z1 + .36), (1.1, 1.5, .18), "metal", lin("#8f8d84"))
    M.box((0, 0, z0 - .03), (w * 2 - .05, L, .08), "rubber", lin("#4c4a46"))
    M.poly([(-w + .05, -L / 2, 3.25), (-w + .05, L / 2, 3.25), (w - .05, L / 2, 3.25), (w - .05, -L / 2, 3.25)], "paint", pur)
    for y, sg in ((-L / 2, -1), (L / 2, 1)):
        for x0, x1 in ((-w, -.5), (.5, w)):
            q = [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)]
            M.poly(q if sg < 0 else q[::-1], "paint", band)
            M.poly(q if sg > 0 else q[::-1], "paint", pur)
        M.box((0, y + sg * .18, 2.2), (1.2, .36, 2.1), "rubber", BLACK)
    for y in np.arange(-9, 9.1, 1.5):
        if any(a - .4 < y < b + .4 for a, b in doors):
            continue
        for s in (-1, 1):
            M.box((s * 1.02, y, 1.50), (1.0, .42, .07), "plastic", lin("#2f5fa0"), "detail")
            M.box((s * 1.02, y + .22, 1.82), (1.0, .05, .6), "plastic", lin("#2f5fa0"), "detail")
    for s in (-.55, .55):
        M.tube([(s, -9.5, 2.95), (s, 9.5, 2.95)], .014, "chrome", STEEL, 5)
        for y in np.arange(-9, 9.1, .55):
            M.tube([(s, y, 2.95), (s, y, 2.70)], .006, "rubber", BLACK, 3)
            M.lathe((s, y, 2.61), [(.045, 0), (.055, .02), (.045, .04)], "plastic", lin("#e8e2cc"), 8)
    for y in (-6.5, 0, 6.5):
        M.box((0, y, 3.20), (.25, 1.2, .05), "lightbox", lin("#eef4ff"))
    for y in (-6.8, 6.8):
        M.box((0, y, .62), (1.9, 2.6, .30), "metal", lin("#2b2a28"))
        for a in (-.95, .95):
            for s in (-1, 1):
                M.tube([(s * .80, y + a, .46), (s * .92, y + a, .46)], .46, "metal", lin("#55504a"), 18, "shell")
    M.box((0, 0, .72), (2.0, 4.5, .55), "metal", lin("#2b2a28"))
    M.export("vehicles", "train_coach", smooth_angle=35)


if __name__ == "__main__":
    auto()
    car("taxi", PADMINI)
    car("car_hatch", HATCH)
    car("car_sedan", SEDAN)
    bus()
    two_wheeler("scooter", True, "#c7402c")
    two_wheeler("motorbike", False, "#1b3f7a")
    bicycle()
    train()

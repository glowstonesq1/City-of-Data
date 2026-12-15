"""Mesh builder for the city kit. UVs are in metres; vertex colour RGB is the paint, A is a per-part random or grime value.

Material names map to shared Godot materials in game/environments/shared/kit_import.gd.
"""
import math
import os
import random

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.abspath(os.path.join(HERE, "../../game"))
TAU = math.tau
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))


def lin(h, a=1.0):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c) + (a,)


WHITE = (1, 1, 1, 1)


class Mesh:
    """Two layers: 'shell' is always drawn, 'detail' disappears at distance."""

    def __init__(self, seed=0):
        self.layers = {}
        self.r = random.Random(seed)
        self.m = Matrix()

    def poly(self, pts, mat, col=WHITE, uv=None, layer="shell", smooth=False):
        pts = [Vector(p) for p in pts]
        if uv is None:
            u = (pts[1] - pts[0]).normalized()
            n = u.cross(pts[-1] - pts[0])
            n = n.normalized() if n.length > 1e-9 else Z
            v = n.cross(u)
            o = pts[0]
            # anchor to world so neighbouring panels line up
            uv = [(p.dot(u), p.dot(v)) for p in pts]
        L = self.layers.setdefault(layer, {"v": [], "f": [], "uv": [], "c": [], "mat": [], "s": []})
        b = len(L["v"])
        L["v"] += [self.m @ p for p in pts]
        L["f"].append(tuple(range(b, b + len(pts))))
        L["uv"] += uv
        L["c"] += [col if not isinstance(col, list) else col[i] for i in range(len(pts))]
        L["mat"].append(mat)
        L["s"].append(smooth)

    def box(self, c, s, mat, col=WHITE, layer="shell", rot=None, skip=""):
        """skip: any of 'xXyYzZ' faces to omit (lower = negative side)."""
        c, h = Vector(c), Vector(s) / 2
        q = rot or Matrix.Identity(3)
        P = lambda x, y, z: c + q @ Vector((x * h.x, y * h.y, z * h.z))
        for tag, f in (("y", [(-1, -1, -1), (1, -1, -1), (1, -1, 1), (-1, -1, 1)]), ("Y", [(1, 1, -1), (-1, 1, -1), (-1, 1, 1), (1, 1, 1)]),
                       ("x", [(-1, 1, -1), (-1, -1, -1), (-1, -1, 1), (-1, 1, 1)]), ("X", [(1, -1, -1), (1, 1, -1), (1, 1, 1), (1, -1, 1)]),
                       ("z", [(-1, 1, -1), (1, 1, -1), (1, -1, -1), (-1, -1, -1)]), ("Z", [(-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)])):
            if tag not in skip:
                self.poly([P(*p) for p in f], mat, col, layer=layer)

    def tube(self, pts, r, mat, col=WHITE, seg=8, layer="detail", cap=True):
        pts = [Vector(p) for p in pts]
        rings, n = [], None
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            ref = Z if abs(t.z) < .9 else X
            n = (ref - t * ref.dot(t)).normalized() if n is None else (n - t * n.dot(t)).normalized()
            b = t.cross(n)
            rr = r[i] if hasattr(r, "__len__") else r
            rings.append([p + (n * math.cos(TAU * k / seg) + b * math.sin(TAU * k / seg)) * rr for k in range(seg)])
        run = 0
        for i in range(len(rings) - 1):
            d = (pts[i + 1] - pts[i]).length
            rr = r[i] if hasattr(r, "__len__") else r
            for k in range(seg):
                k2 = (k + 1) % seg
                u0, u1 = k / seg * TAU * rr, (k + 1) / seg * TAU * rr
                self.poly([rings[i][k], rings[i][k2], rings[i + 1][k2], rings[i + 1][k]], mat, col, [(u0, run), (u1, run), (u1, run + d), (u0, run + d)], layer, True)
            run += d
        if cap:
            self.poly(list(reversed(rings[0])), mat, col, layer=layer)
            self.poly(rings[-1], mat, col, layer=layer)

    def lathe(self, at, prof, mat, col=WHITE, seg=16, layer="detail"):
        at = Vector(at)
        for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
            for k in range(seg):
                a, b = TAU * k / seg, TAU * (k + 1) / seg
                P = lambda r, t, z: at + Vector((r * math.cos(t), r * math.sin(t), z))
                pts = [P(r0, a, z0), P(r0, b, z0), P(r1, b, z1), P(r1, a, z1)]
                uv = [(a * max(r0, r1), z0), (b * max(r0, r1), z0), (b * max(r0, r1), z1), (a * max(r0, r1), z1)]
                if r0 < 1e-6:
                    pts, uv = pts[1:], uv[1:]
                elif r1 < 1e-6:
                    pts, uv = pts[:3], uv[:3]
                self.poly(pts, mat, col, uv, layer, True)

    def prism(self, outline, z0, z1, mat, col=WHITE, layer="shell", top=None, bottom=True, side_mat=None):
        """Extruded plan outline (counter-clockwise)."""
        n = len(outline)
        run = 0
        for i in range(n):
            a, b = Vector((*outline[i], 0)), Vector((*outline[(i + 1) % n], 0))
            d = (b - a).length
            self.poly([a + Z * z0, b + Z * z0, b + Z * z1, a + Z * z1], side_mat or mat, col, [(run, z0), (run + d, z0), (run + d, z1), (run, z1)], layer)
            run += d
        self.poly([(*p, z1) for p in outline], top or mat, col, [tuple(p) for p in outline], layer)
        if bottom:
            self.poly([(*p, z0) for p in reversed(outline)], mat, col, [tuple(p) for p in reversed(outline)], layer)

    def grid(self, rows, mat, col=WHITE, uv=None, layer="shell", smooth=True, flip=False):
        """Skin a list of equal-length point rows."""
        rows = [[Vector(p) for p in r] for r in rows]
        us = [0]
        for a, b in zip(rows[0], rows[0][1:]):
            us.append(us[-1] + (b - a).length)
        vs = [0]
        for a, b in zip(rows, rows[1:]):
            vs.append(vs[-1] + (b[0] - a[0]).length)
        for j in range(len(rows) - 1):
            for i in range(len(rows[0]) - 1):
                q = [rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]]
                t = [(us[i], vs[j]), (us[i + 1], vs[j]), (us[i + 1], vs[j + 1]), (us[i], vs[j + 1])] if uv is None else [uv(i, j), uv(i + 1, j), uv(i + 1, j + 1), uv(i, j + 1)]
                if flip:
                    q, t = q[::-1], t[::-1]
                self.poly(q, mat, col(i, j) if callable(col) else col, t, layer, smooth)

    def sign(self, o, u, w, h, atlas, index, cols=2, rows=8, depth=.08, layer="shell", frame=True):
        """Printed panel. atlas cell 0 is top-left. o = lower-left corner, u = along the wall; faces u x Z reversed (out of the wall)."""
        o, u = Vector(o), Vector(u).normalized()
        n = u.cross(Z)
        c, r = index % cols, index // cols
        u0, u1, v0, v1 = c / cols, (c + 1) / cols, 1 - (r + 1) / rows, 1 - r / rows
        e = .002
        p = [o + n * depth, o + u * w + n * depth, o + u * w + Z * h + n * depth, o + Z * h + n * depth]
        self.poly(p, atlas, WHITE, [(u0 + e, v0 + e), (u1 - e, v0 + e), (u1 - e, v1 - e), (u0 + e, v1 - e)], layer)
        if frame:
            q = Matrix((u, -n, Z)).transposed()
            self.box(o + u * w / 2 + Z * h / 2 + n * (depth / 2 - .004), (w + .06, depth, h + .06), "metal", lin("#4a4a48"), layer, q)

    # ------------------------------------------------------------ export

    def build(self, name, smooth_angle=40, collide=None, pivots=None, empties=None):
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o, do_unlink=True)
        bpy.data.orphans_purge(do_recursive=True)
        tris = {}
        for layer, L in self.layers.items():
            me = bpy.data.meshes.new(layer)
            pivot = Vector((pivots or {}).get(layer, (0, 0, 0)))  # moving parts turn about their own origin
            me.from_pydata([tuple(v - pivot) for v in L["v"]], [], L["f"])
            uv = me.uv_layers.new(name="UVMap")
            uv.data.foreach_set("uv", np.array(L["uv"], np.float32).ravel())
            ca = me.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
            ca.data.foreach_set("color", np.array(L["c"], np.float32).ravel())
            mats = sorted(set(L["mat"]))
            for m in mats:
                me.materials.append(bpy.data.materials.get(m) or bpy.data.materials.new(m))
            me.polygons.foreach_set("material_index", [mats.index(m) for m in L["mat"]])
            import bmesh
            bm = bmesh.new()
            bm.from_mesh(me)
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0004)
            bm.to_mesh(me)
            bm.free()
            me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
            me.set_sharp_from_angle(angle=math.radians(smooth_angle))
            me.color_attributes.active_color_index = 0
            me.color_attributes.render_color_index = 0
            o = bpy.data.objects.new(layer.capitalize(), me)
            o.location = pivot
            bpy.context.scene.collection.objects.link(o)
            tris[layer] = sum(len(p.vertices) - 2 for p in me.polygons)
        for i, (c, s) in enumerate(collide or []):
            self_c = Mesh()
            self_c.box(c, s, "x")
            me = bpy.data.meshes.new("col")
            me.from_pydata([tuple(v) for v in self_c.layers["shell"]["v"]], [], self_c.layers["shell"]["f"])
            o = bpy.data.objects.new(f"Block{i}-convcolonly", me)
            bpy.context.scene.collection.objects.link(o)
        for n, at in (empties or {}).items():
            o = bpy.data.objects.new(n, None)
            o.location = at
            bpy.context.scene.collection.objects.link(o)
        return tris

    def export(self, folder, name, **kw):
        tris = self.build(name, **kw)
        d = os.path.join(GAME, folder)
        os.makedirs(d, exist_ok=True)
        bpy.ops.export_scene.gltf(filepath=os.path.join(d, name + ".glb"), export_format="GLB", export_yup=True, export_apply=True, export_animations=False,
                                  export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True, export_tangents=False)
        print("KIT", name, tris)


# ---------------------------------------------------------------- facade parts


def wall(M, o, u, w, h, holes, mat="plaster", col=WHITE, reveal=.18, layer="shell"):
    """Wall panel from o along u, outward normal = u x Z. holes: dicts with x, z, w, h."""
    o, u = Vector(o), Vector(u).normalized()
    n = u.cross(Z)
    xs = sorted({0, w, *[a["x"] for a in holes], *[a["x"] + a["w"] for a in holes]})
    zs = sorted({0, h, *[a["z"] for a in holes], *[a["z"] + a["h"] for a in holes]})
    P = lambda x, z, d=0: o + u * x + Z * z - n * d
    inside = lambda x, z: any(a["x"] < x < a["x"] + a["w"] and a["z"] < z < a["z"] + a["h"] for a in holes)
    for z0, z1 in zip(zs, zs[1:]):
        run = None
        for x0, x1 in list(zip(xs, xs[1:])) + [(w, w)]:
            solid = x1 > x0 and not inside((x0 + x1) / 2, (z0 + z1) / 2)
            if solid:
                run = (run[0] if run else x0, x1)
            elif run:
                a, b = run
                M.poly([P(a, z0), P(b, z0), P(b, z1), P(a, z1)], mat, col, [(a, o.z + z0), (b, o.z + z0), (b, o.z + z1), (a, o.z + z1)], layer)
                run = None
    for a in holes:
        x0, x1, z0, z1 = a["x"], a["x"] + a["w"], a["z"], a["z"] + a["h"]
        r = a.get("reveal", reveal)
        M.poly([P(x0, z0), P(x0, z0, r), P(x0, z1, r), P(x0, z1)], mat, col, layer=layer)
        M.poly([P(x1, z0, r), P(x1, z0), P(x1, z1), P(x1, z1, r)], mat, col, layer=layer)
        M.poly([P(x0, z1), P(x0, z1, r), P(x1, z1, r), P(x1, z1)], mat, col, layer=layer)
        if z0 > 0.01:
            M.poly([P(x0, z0, r), P(x0, z0), P(x1, z0), P(x1, z0, r)], mat, col, layer=layer)


def window(M, o, u, w, h, frame="#e8e2d2", style="casement", grille=None, chajja=True, reveal=.18, wallcol=WHITE):
    """Glazed unit filling a hole whose lower-left corner is o (on the wall plane)."""
    o, u = Vector(o), Vector(u).normalized()
    n = u.cross(Z)
    q = Matrix((u, -n, Z)).transposed()
    fc = lin(frame)
    rnd = M.r.random()
    back = reveal - .03
    P = lambda x, z, d: o + u * x + Z * z - n * d
    M.poly([P(0, 0, back), P(w, 0, back), P(w, h, back), P(0, h, back)], "glass", (M.r.random(), M.r.random(), M.r.random(), rnd), [(0, 0), (1, 0), (1, 1), (0, 1)])
    t = .055
    B = lambda x, z, sx, sz, sy=.05, d=back - .02, c=fc, m="wood", l="shell": M.box(P(x, z, d), (sx, sy, sz), m, c, l, q)
    for x in (t / 2, w - t / 2):
        B(x, h / 2, t, h)
    for z in (t / 2, h - t / 2):
        B(w / 2, z, w, t)
    k = 2 if w < 1.3 else 3
    for i in range(1, k):
        B(w * i / k, h / 2, t * .8, h, l="detail")
    if style == "casement":
        B(w / 2, h * .72, w, t * .7, l="detail")
    M.box(P(w / 2, -.04, -.04), (w + .16, .22, .07), "concrete", wallcol, "shell", q)
    if chajja:  # sloped concrete rain shade
        y = h + .10
        a, b = -.14, w + .14
        M.poly([P(a, y - .02, -.48), P(b, y - .02, -.48), P(b, y + .10, 0), P(a, y + .10, 0)], "concrete", wallcol)
        M.poly([P(a, y - .07, -.48), P(b, y - .07, -.48), P(b, y - .02, -.48), P(a, y - .02, -.48)], "concrete", wallcol)
        M.poly([P(a, y, 0), P(b, y, 0), P(b, y - .07, -.48), P(a, y - .07, -.48)], "concrete", wallcol)
        M.poly([P(a, y, 0), P(a, y - .07, -.48), P(a, y - .02, -.48), P(a, y + .10, 0)], "concrete", wallcol)
        M.poly([P(b, y - .07, -.48), P(b, y, 0), P(b, y + .10, 0), P(b, y - .02, -.48)], "concrete", wallcol)
    if grille:
        g = lin(grille)
        if M.r.random() < .5:  # flat bars
            for i in range(1, int(w / .13)):
                M.box(P(i * .13, h / 2, .03), (.012, .012, h), "metal", g, "detail", q)
            for z in (.02, h / 3, 2 * h / 3, h - .02):
                M.box(P(w / 2, z, .03), (w, .014, .022), "metal", g, "detail", q)
        else:  # projecting box grille, the great Mumbai balcony-that-isn't
            d = .42
            for z in np.linspace(0, h, 5):
                M.box(P(w / 2, z, -d), (w + .1, .016, .022), "metal", g, "detail", q)
                for x in (-.05, w + .05):
                    M.box(P(x, z, -d / 2), (.016, d, .022), "metal", g, "detail", q)
            for i in range(int(w / .14) + 2):
                M.box(P(min(-.05 + i * .14, w + .05), h / 2, -d), (.012, .012, h), "metal", g, "detail", q)
            for dd in (.14, .28):
                for x in (-.05, w + .05):
                    M.box(P(x, h / 2, -dd), (.012, .012, h), "metal", g, "detail", q)
            M.box(P(w / 2, .01, -d / 2), (w + .1, d, .014), "metal", g, "detail", q)
            if M.r.random() < .7:
                for i in range(M.r.randint(1, 3)):
                    plant(M, P(.2 + i * (w - .3) / 3, .02, -.24), .8)


def plant(M, at, s=1.0):
    at = Vector(at)
    M.lathe(at, [(.0, 0), (.07 * s, 0), (.10 * s, .16 * s), (.09 * s, .16 * s), (0, .15 * s)], "plastic", lin("#a8532f"), 8)
    for i in range(7):
        a = M.r.uniform(0, TAU)
        l = M.r.uniform(.16, .34) * s
        d = Vector((math.cos(a), math.sin(a), 0))
        side = d.cross(Z) * .045 * s
        b = at + Z * .15 * s
        tip = b + d * l * .6 + Z * l
        g = lin(M.r.choice(("#3f7a35", "#2f6a2c", "#5c8f3a")))
        M.poly([b, b + d * l * .25 + Z * l * .55 + side, tip, b + d * l * .25 + Z * l * .55 - side], "leaf_flat", g, [(0, 0), (1, 0), (1, 1), (0, 1)], "detail")


def aircon(M, o, u, s=1.0):
    """Split outdoor unit on brackets."""
    o, u = Vector(o), Vector(u).normalized()
    n = u.cross(Z)
    q = Matrix((u, -n, Z)).transposed()
    c = lin(M.r.choice(("#d9d6cb", "#c9c6ba", "#e4e2d8")))
    b = o + n * .22
    M.box(b, (.80 * s, .28, .55 * s), "plastic", c, "detail", q)
    for r, d in ((.21, .146), (.17, .150), (.05, .156)):
        ring = [b + u * (-.13 + math.cos(TAU * k / 14) * r * s) + Z * math.sin(TAU * k / 14) * r * s + n * d for k in range(14)]
        M.poly(ring, "plastic", lin("#3b3c3c" if r > .1 else "#8a8a86"), layer="detail")
    for x in (-.28, .28):
        M.box(o + u * x * s + n * .16 - Z * .30 * s, (.03, .34, .03), "metal", lin("#6b4a32"), "detail", q)
    M.tube([b + u * .36 * s - Z * .1, o + u * .46 * s - Z * .3, o + u * .46 * s - Z * 1.1], .014, "plastic", lin("#e8e6de"), 5)


def pipe(M, o, u, x, z0, z1, r=.05, col="#8f8a80"):
    o, u = Vector(o), Vector(u).normalized()
    n = u.cross(Z)
    p = o + u * x + n * (r + .03)
    M.tube([p + Z * z0, p + Z * z1], r, "plastic", lin(col), 7, "detail", False)
    z = z0 + .8
    while z < z1:
        M.tube([p + Z * z, p + Z * (z + .07)], r * 1.25, "plastic", lin(col), 7, "detail", False)
        z += 1.6


def washing(M, o, u, w, drop=0.0):
    """Clothes line: string plus shirts, towels and sarees, gently creased."""
    o, u = Vector(o), Vector(u).normalized()
    n = u.cross(Z)
    M.tube([o, o + u * w / 2 - Z * .05, o + u * w], .004, "plastic", lin("#dddddd"), 3, "detail", False)
    x = .1
    while x < w - .35:
        k = M.r.choice(("shirt", "towel", "saree", "towel", "shirt"))
        ww, hh = {"shirt": (.52, .62), "towel": (.45, .75), "saree": (.9, 1.5)}[k]
        if x + ww > w:
            break
        c = lin(M.r.choice(("#c8432f", "#2b62a8", "#e8dfc8", "#d59a2a", "#3d7f56", "#8c3b78", "#f2f0ea", "#58606b")))
        sag = -.05 * math.sin(math.pi * x / w)
        rows = []
        for j in range(5):
            t = j / 4
            rows.append([o + u * (x + ww * i / 6) + Z * (sag - hh * t) + n * (.02 + .03 * math.sin(i * 1.9 + x * 7) * (t + .2)) for i in range(7)])
        M.grid(rows, "cloth", c, layer="detail", flip=True)
        if k == "shirt":
            for s, e in ((x, -1), (x + ww, 1)):
                a = o + u * s + Z * (sag - .02)
                M.poly([a, a + u * e * .22 - Z * .26, a + u * e * .10 - Z * .34, a - Z * .20], "cloth", c, layer="detail")
        x += ww + M.r.uniform(.04, .25)


def railing(M, a, b, h=.95, gap=.12, mat="metal", col="#3f4a44", solid=0.0, thick=.018, top=.05):
    a, b = Vector(a), Vector(b)
    d = b - a
    u = d.normalized()
    q = Matrix((u, u.cross(Z) * -1, Z)).transposed()
    c = lin(col)
    L = d.length
    M.box(a + d / 2 + Z * (h - top / 2), (L, .06, top), mat, c, "shell", q)
    M.box(a + d / 2 + Z * (solid + .06), (L, .035, .035), mat, c, "detail", q)
    n = max(1, int(L / gap))
    for i in range(n + 1):
        M.box(a + u * (L * i / n) + Z * ((h + solid) / 2), (thick, thick, h - solid), mat, c, "detail", q, "zZ")


def water_tank(M, at, kind="sintex"):
    at = Vector(at)
    if kind == "sintex":
        M.lathe(at, [(.62, 0), (.66, .05), (.66, .35), (.63, .38), (.66, .41), (.66, .75), (.63, .78), (.66, .81), (.64, 1.12), (.45, 1.30), (.22, 1.36), (.22, 1.42), (0, 1.43)],
                "plastic", lin("#17181a"), 18, "shell")
    else:
        M.box(at + Z * .9, (2.6, 2.0, 1.5), "concrete", lin("#b7b0a2"))
        for x in (-1.1, 1.1):
            for y in (-.8, .8):
                M.box(at + Vector((x, y, .08)), (.25, .25, .18), "concrete", lin("#b7b0a2"))


def dish(M, at):
    at = Vector(at)
    M.tube([at, at + Z * .5], .02, "metal", lin("#888888"), 5)
    c = at + Z * .62
    f = Vector((.5, -.6, .55)).normalized()
    a = f.orthogonal().normalized()
    b = f.cross(a)
    ring = lambda r, d: [c + f * d + (a * math.cos(TAU * k / 14) + b * math.sin(TAU * k / 14)) * r for k in range(14)]
    for (r0, d0), (r1, d1) in zip(((.02, 0), (.18, .03)), ((.18, .03), (.32, .10))):
        p, q = ring(r0, d0), ring(r1, d1)
        for k in range(14):
            M.poly([p[k], p[(k + 1) % 14], q[(k + 1) % 14], q[k]], "plastic", lin("#d5d8da"), layer="detail")
    M.tube([c + a * .2, c + f * .34], .008, "metal", lin("#777777"), 4)


GOODS = ("#c8201c", "#f2b01e", "#1c7c3c", "#1d5fa8", "#f4f1e6", "#e0701c", "#8c2a7a", "#26a69a", "#6d4c2f", "#efd9a0")


def shop(M, o, u, w, h, sign_index, state="open", awning=None, kind="general", depth=2.8, pillar="#d8d0bd"):
    """Ground-floor unit: pillars, signboard, rolled or closed shutter, and a real interior."""
    o, u = Vector(o), Vector(u).normalized()
    n = u.cross(Z)
    q = Matrix((u, -n, Z)).transposed()
    P = lambda x, d, z: o + u * x - n * d + Z * z
    B = lambda x, d, z, sx, sy, sz, m, c, l="shell", s="": M.box(P(x, d, z), (sx, sy, sz), m, c, l, q, s)
    pc = lin(pillar)
    pw, open_h = .24, 2.55
    for x in (pw / 2, w - pw / 2):
        B(x, .12, h / 2, pw, .30, h, "plaster", pc)
    B(w / 2, .12, (h + open_h) / 2, w - 2 * pw, .30, h - open_h, "plaster", pc)
    atlas = "sign_a" if sign_index < 16 else "sign_b"
    sh = min(.95, h - open_h - .12)
    M.sign(P(.10, -.03, open_h + .10), u, w - .20, sh, atlas, sign_index % 16)
    if M.r.random() < .6:  # shaded lamps craning over the board
        for x in (w * .28, w * .72):
            M.tube([P(x, -.03, open_h + sh + .12), P(x, -.35, open_h + sh + .34), P(x, -.55, open_h + sh + .22)], .012, "metal", lin("#333333"), 5)
            M.lathe(P(x, -.57, open_h + sh + .10), [(.09, 0), (.035, .12), (.0, .13)], "metal", lin("#2a2a2a"), 8)
    iw = w - 2 * pw
    if state == "closed":
        M.poly([P(pw, .10, 0), P(w - pw, .10, 0), P(w - pw, .10, open_h), P(pw, .10, open_h)], "shutter", lin(M.r.choice(("#8b959b", "#5d7f95", "#9a8f7a", "#6f8a6a"))), [(0, 0), (iw, 0), (iw, open_h), (0, open_h)])
        B(w / 2, .02, .06, iw, .10, .05, "metal", lin("#555555"), "detail")
        for x in (w * .3, w * .7):
            B(x, .02, .16, .10, .05, .12, "metal", lin("#9c8a3a"), "detail")
        return
    B(w / 2, .06, open_h - .10, iw, .26, .24, "shutter", lin("#7b858b"))
    # room
    for a, b, m, c in (((pw, 0), (pw, depth), "plaster", "#cfd8d2"), ((w - pw, depth), (w - pw, 0), "plaster", "#cfd8d2"), ((pw, depth), (w - pw, depth), "plaster", "#d9d3c0")):
        M.poly([P(a[0], a[1], .02), P(b[0], b[1], .02), P(b[0], b[1], open_h), P(a[0], a[1], open_h)], m, lin(c))
    M.poly([P(pw, 0, .03), P(w - pw, 0, .03), P(w - pw, depth, .03), P(pw, depth, .03)], "tiles", WHITE)
    M.poly([P(pw, depth, open_h), P(w - pw, depth, open_h), P(w - pw, 0, open_h), P(pw, 0, open_h)], "plaster", lin("#e2e0d6"))
    B(w / 2, depth * .45, open_h - .05, 1.15, .06, .05, "lightbox", lin("#fff6df"), "shell")
    if kind in ("general", "medical", "books"):
        for z in (.55, 1.0, 1.45, 1.9):
            B(w / 2, depth - .18, z, iw - .1, .34, .03, "wood", lin("#7a5230"))
            x = pw + .10
            while x < w - pw - .16:
                bw, bh = M.r.uniform(.06, .20), M.r.uniform(.12, .34)
                B(x + bw / 2, depth - .20 - M.r.uniform(0, .05), z + .015 + bh / 2, bw, M.r.uniform(.10, .22), bh, "plastic", lin(M.r.choice(GOODS)), "detail", "zY")
                x += bw + M.r.uniform(.005, .04)
        B(w / 2 - .25, .55, .50, iw - .75, .45, .95, "wood", lin(M.r.choice(("#8a5a33", "#5f7d86", "#a44a32"))))
        B(w / 2 - .25, .55, .985, iw - .70, .50, .03, "glassware", lin("#b9c8c4"))
        for i in range(int((iw - 1) / .22)):
            M.lathe(P(pw + .35 + i * .22, .50, 1.0), [(.0, 0), (.07, 0), (.075, .02), (.075, .17), (.05, .20), (.055, .24), (0, .245)], "plastic", lin(M.r.choice(GOODS)), 8)
        for i in range(int(iw / .16)):  # sachet strips hanging from the lintel
            x = pw + .1 + i * .16
            for k in range(M.r.randint(3, 7)):
                B(x, .10, open_h - .30 - k * .085, .07, .012, .075, "plastic", lin(GOODS[(i * 3) % len(GOODS)]), "detail", "zZxX")
    elif kind == "cafe":
        for x in (w * .32, w * .70):
            for d in (.8, 1.9):
                M.lathe(P(x, d, 0), [(.18, .03), (.03, .06), (.03, .70), (.36, .72), (.36, .75), (0, .752)], "marble", lin("#e8e4da"), 14, "shell")
                for s in (-.45, .45):
                    B(x + s, d, .45, .36, .36, .04, "wood", lin("#3a2113"), "detail")
                    B(x + s * 1.35, d, .68, .03, .36, .48, "wood", lin("#3a2113"), "detail")
                    for a in (-.15, .15):
                        for b in (-.15, .15):
                            B(x + s + a, d + b, .23, .03, .03, .45, "wood", lin("#3a2113"), "detail", "zZ")
        M.sign(P(w * .3, depth - .04, 1.5), u, .9, .45, "hoarding", 0, 2, 2, .03, "detail")
        B(w / 2, depth - .4, .55, iw * .7, .4, 1.1, "glassware", lin("#c9b48a"))
    elif kind == "salon":
        for i in range(max(1, int(iw / 1.2))):
            x = pw + .65 + i * 1.2
            B(x, depth - .03, 1.5, .8, .03, .9, "mirror", WHITE)
            B(x, depth - .14, .95, .9, .25, .04, "marble", lin("#dddddd"))
            M.lathe(P(x, depth - .85, 0), [(.24, .03), (.05, .07), (.05, .45), (.25, .47), (.25, .56), (0, .57)], "plastic", lin("#1d1d20"), 12)
            B(x, depth - .62, .85, .46, .08, .60, "plastic", lin("#7a1218"), "detail")
    elif kind == "cloth":
        for z in np.arange(.2, 2.2, .17):
            x = pw + .05
            while x < w - pw - .2:
                bw = M.r.uniform(.28, .45)
                B(x + bw / 2, depth - .22, z + .07, bw - .015, .36, .145, "cloth", lin(M.r.choice(GOODS)), "detail", "Yz")
                x += bw
        for i, x in enumerate(np.linspace(pw + .35, w - pw - .35, max(2, int(iw / .8)))):
            rows = [[P(x + (k - 3) * .085, .22 + .03 * math.sin(k * 2 + i), 2.35 - t * 1.75) for k in range(7)] for t in (0, .33, .66, 1)]
            M.grid(rows, "cloth", lin(GOODS[(i * 2 + 1) % len(GOODS)]), layer="detail", flip=True)
        B(w / 2, 1.0, .25, iw - .3, 1.2, .40, "cloth", lin("#f2efe6"))
    if awning:
        a, c = .25, 1.45
        rows = []
        for t in (0, .25, .5, .75, 1):
            rows.append([P(-.05 + (w + .1) * i / 10, -(a + (c - a) * t) + .2, open_h + .02 - .50 * t - .04 * math.sin(math.pi * t) - .02 * abs(math.sin(i * 1.6)) * t) for i in range(11)])
        mat = "corrugated" if awning == "tin" else "cloth"
        stripe = [lin("#d8d8d2")] * 2 if awning == "tin" else [lin(awning), lin("#f1ead8")]
        M.grid(rows, mat, lambda i, j: stripe[i % 2], layer="shell")
        M.grid(rows, mat, lambda i, j: stripe[i % 2], layer="shell", flip=True)
        for x in (.05, w - .05):
            M.tube([P(x, .0, open_h - .5), P(x, -1.22, open_h - .52)], .014, "metal", lin("#555555"), 5)

"""Mumbai municipal street lamp: model -> bake -> export -> preview renders.

Stages (each callable on its own over Blender MCP): build(), bake(), export(), render().
Headless: Blender -b --factory-startup -P build_streetlamp.py -- all
Metres, Z up, origin at pavement level. The lamp arm points to Blender -Y, which is Godot +Z.
"""
import json
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "../../../.."))
GAME_DIR = os.path.join(REPO, "game/props/street/streetlamp")
TEX = os.path.join(HERE, "textures")
BLEND = os.path.join(HERE, "streetlamp.blend")
ATLAS = 2048

POLE_TOP = 6.6
FRONT = -math.pi / 2  # angle of Blender -Y around the pole
TAU = math.tau

# ---------------------------------------------------------------- geometry


def pole_radius(z):
    """Swaged tube: 140 / 114 / 89 mm diameters with short tapered joints."""
    if z < 2.55:
        return 0.070
    if z < 2.62:
        return 0.070 - (z - 2.55) / 0.07 * 0.013
    if z < 4.80:
        return 0.057
    if z < 4.86:
        return 0.057 - (z - 4.80) / 0.06 * 0.0125
    return 0.0445


def uv_layers(bm):
    return bm.loops.layers.uv.get("atlas") or bm.loops.layers.uv.new("atlas")


def skin(bm, rings, cap_start=True, cap_end=True, chunk=1.3, density=lambda v: 1.0):
    """Quad-skin closed vertex rings. UVs are in metres, cut into chunks so long parts pack well."""
    uv = uv_layers(bm)
    vr = [[bm.verts.new(p) for p in ring] for ring in rings]
    k = len(rings[0])
    cen = [sum(r, Vector()) / k for r in rings]
    length, chunk_id, run = 0.0, 0, 0.0
    for i in range(len(rings) - 1):
        step = sum((rings[i + 1][j] - rings[i][j]).length for j in range(k)) / k
        if run + step > chunk and run > 0:
            chunk_id, run = chunk_id + 1, 0.0
        per = max(sum((r[(j + 1) % k] - r[j]).length for j in range(k)) for r in (rings[i], rings[i + 1]))
        # one width per chunk keeps neighbouring rows welded in UV space
        if run == 0.0:
            width = per
        d = density(cen[i]) if run == 0.0 else d
        for j in range(k):
            f = bm.faces.new((vr[i][j], vr[i][(j + 1) % k], vr[i + 1][(j + 1) % k], vr[i + 1][j]))
            for loop, (a, b) in zip(f.loops, ((j, 0), (j + 1, 0), (j + 1, 1), (j, 1))):
                loop[uv].uv = ((a / k * width + chunk_id * 4) * d, (run + b * step) * d)
        run += step
        length += step
    for on, ring, flip in ((cap_start, vr[0], True), (cap_end, vr[-1], False)):
        if on:
            f = bm.faces.new(list(reversed(ring)) if flip else ring)
            planar_uv([f], uv)
    return vr


def planar_uv(faces, uv, scale=1.0):
    """Box projection, one island group per dominant axis."""
    for f in faces:
        f.normal_update()
        n = f.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        side = ax * 2 + (n[ax] > 0)
        u, v = ((1, 2), (0, 2), (0, 1))[ax]
        for loop in f.loops:
            c = loop.vert.co
            loop[uv].uv = (c[u] * scale + side * 10 + 40, c[v] * scale)


def tube(bm, pts, radii, segs=16, **kw):
    """Sweep a circle along pts with a rotation-minimising frame."""
    pts = [Vector(p) for p in pts]
    if not hasattr(radii, "__len__"):
        radii = [radii] * len(pts)
    tan = []
    for i in range(len(pts)):
        a, b = pts[max(i - 1, 0)], pts[min(i + 1, len(pts) - 1)]
        t = b - a
        tan.append(t.normalized() if t.length > 1e-9 else tan[-1])
    up = Vector((0, -1, 0)) if abs(tan[0].y) < 0.9 else Vector((1, 0, 0))
    nrm = (up - tan[0] * up.dot(tan[0])).normalized()
    rings = []
    for i, (p, r) in enumerate(zip(pts, radii)):
        if i:
            nrm = tan[i - 1].rotation_difference(tan[i]) @ nrm
        bi = tan[i].cross(nrm)
        rings.append([p + (nrm * math.cos(TAU * j / segs) + bi * math.sin(TAU * j / segs)) * r for j in range(segs)])
    return skin(bm, rings, **kw)


def lathe(bm, profile, segs=24, at=(0, 0, 0), **kw):
    """profile: [(radius, z)], bottom to top. Coincident z steps are fine (flat shoulders)."""
    o = Vector(at)
    rings = [[o + Vector((r * math.cos(TAU * j / segs), r * math.sin(TAU * j / segs), z)) for j in range(segs)]
             for r, z in profile]
    return skin(bm, rings, **kw)


def box(bm, size, at=(0, 0, 0), bevel=0.004, segs=2, rot=None, warp=None):
    tmp = bmesh.new()
    bmesh.ops.create_cube(tmp, size=1.0)
    bmesh.ops.scale(tmp, vec=size, verts=tmp.verts)
    if bevel:
        bmesh.ops.bevel(tmp, geom=tmp.edges[:], offset=bevel, segments=segs, profile=0.5, affect="EDGES")
    if warp:
        warp(tmp)
    planar_uv(tmp.faces, uv_layers(tmp))
    mat = Matrix.Translation(at) @ (rot.to_4x4() if rot else Matrix())
    tmp.transform(mat)
    merge(bm, tmp)


def merge(bm, other):
    me = bpy.data.meshes.new("_tmp")
    other.to_mesh(me)
    other.free()
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)


def shell(bm, r_of_z, thick, z0, z1, a0, a1, na=10, nz=4, ragged=0.0, seed=0, image_uv=False, gap=None):
    """Plate wrapped round the pole: outer skin plus rim, no hidden back face."""
    uv = uv_layers(bm)
    img = (bm.loops.layers.uv.get("img") or bm.loops.layers.uv.new("img")) if image_uv else None
    rng = random.Random(seed)
    out, inn, flat = [], [], {}
    for i in range(nz + 1):
        ro, ri = [], []
        for j in range(na + 1):
            u, v = j / na, i / nz
            edge = i in (0, nz) or j in (0, na)
            du = rng.uniform(-ragged, ragged) if edge else 0
            dv = rng.uniform(-ragged, ragged) if edge else 0
            z = z0 + (z1 - z0) * v + dv
            r = r_of_z(z)
            a = a0 + (a1 - a0) * u + du / r
            r += gap(a) if gap else 0
            lift = thick * (1 + (rng.uniform(0, 5) if ragged and edge else 0))
            p = Vector((math.cos(a), math.sin(a), 0))
            vo = bm.verts.new(p * (r + lift) + Vector((0, 0, z)))
            vi = bm.verts.new(p * (r - 0.001) + Vector((0, 0, z)))
            flat[vo] = ((a - a0) * r, z - z0, (a - a0) / (a1 - a0), (z - z0) / (z1 - z0))
            ro.append(vo)
            ri.append(vi)
        out.append(ro)
        inn.append(ri)

    def put(f, rim=None):
        for loop in f.loops:
            base = loop.vert if loop.vert in flat else rim[loop.vert]
            x, y, iu, iv = flat[base]
            if loop.vert not in flat:
                w, h = abs(a1 - a0) * r_of_z(z0), z1 - z0  # push rim outwards in UV
                e = thick + 0.002
                x += e if iu > 0.999 else -e if iu < 0.001 else 0
                y += e if iv > 0.999 else -e if iv < 0.001 else 0
            loop[uv].uv = (x, y)
            if img:
                loop[img].uv = (min(max(iu, 0), 1), min(max(iv, 0), 1))

    for i in range(nz):
        for j in range(na):
            put(bm.faces.new((out[i][j], out[i][j + 1], out[i + 1][j + 1], out[i + 1][j])))
    border = ([(0, j) for j in range(na)] + [(i, na) for i in range(nz)]
              + [(nz, j) for j in range(na, 0, -1)] + [(i, 0) for i in range(nz, 0, -1)])
    for n, (i, j) in enumerate(border):
        i2, j2 = border[(n + 1) % len(border)]
        a, b, c, d = out[i][j], out[i2][j2], inn[i2][j2], inn[i][j]
        put(bm.faces.new((a, d, c, b)), {d: a, c: b})


def superellipse(w, top, bot, e, k):
    pts = []
    for j in range(k):
        a = TAU * j / k
        c, s = math.cos(a), math.sin(a)
        x = w / 2 * math.copysign(abs(c) ** (2 / e), c)
        h = top if s >= 0 else bot
        pts.append((x, h * math.copysign(abs(s) ** (2 / e), s)))
    return pts


def bezier(p0, p1, p2, p3, n):
    p0, p1, p2, p3 = map(Vector, (p0, p1, p2, p3))
    return [p0 * (1 - t) ** 3 + p1 * 3 * t * (1 - t) ** 2 + p2 * 3 * t * t * (1 - t) + p3 * t ** 3
            for t in (i / n for i in range(n + 1))]


def part(name, mat, fill, smooth=35):
    bm = bmesh.new()
    uv_layers(bm)
    fill(bm)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces) if name in RECALC else None
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(smooth))
    ob = bpy.data.objects.new(name, me)
    bpy.data.collections["SRC"].objects.link(ob)
    return ob


RECALC = {"gussets"}

# ---------------------------------------------------------------- procedural source materials


class Nodes:
    def __init__(self, name):
        old = bpy.data.materials.get(name)
        if old:
            bpy.data.materials.remove(old)
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.t = self.mat.node_tree
        self.t.nodes.clear()
        self.pos = self.new("ShaderNodeNewGeometry").outputs["Position"]
        sep = self.new("ShaderNodeSeparateXYZ", {0: self.pos})
        self.x, self.y, self.z = sep.outputs

    def put(self, sock, v):
        if isinstance(v, bpy.types.NodeSocket):
            self.t.links.new(v, sock)
        elif isinstance(v, str):
            sock.default_value = srgb(v)
        else:
            sock.default_value = v

    def new(self, kind, inputs=None, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in (inputs or {}).items():
            self.put(n.inputs[k], v)
        return n

    def math(self, op, a, b=0.0, clamp=False):
        return self.new("ShaderNodeMath", {0: a, 1: b}, operation=op, use_clamp=clamp).outputs[0]

    def noise(self, scale, detail=6.0, rough=0.6, stretch=None):
        vec = self.pos
        if stretch:
            vec = self.new("ShaderNodeVectorMath", {0: self.pos, 1: stretch}, operation="MULTIPLY").outputs[0]
        return self.new("ShaderNodeTexNoise", {"Vector": vec, "Scale": scale, "Detail": detail, "Roughness": rough}).outputs[0]

    def step(self, v, lo, hi):
        """Smooth 0..1 ramp between lo and hi (hi may be below lo to invert)."""
        n = self.new("ShaderNodeMapRange", {0: v, 1: lo, 2: hi, 3: 0.0, 4: 1.0}, interpolation_type="SMOOTHSTEP")
        if lo > hi:
            n.inputs[1].default_value, n.inputs[2].default_value = hi, lo
            n.inputs[3].default_value, n.inputs[4].default_value = 1.0, 0.0
        return n.outputs[0]

    def mix(self, fac, a, b):
        n = self.new("ShaderNodeMix", data_type="RGBA")
        self.put(n.inputs[0], fac)
        self.put(n.inputs[6], a)
        self.put(n.inputs[7], b)
        return n.outputs[2]

    def edge(self, radius=0.006):
        """Exposed-edge mask from the Bevel node (Cycles only; we only ever bake it)."""
        bev = self.new("ShaderNodeBevel", {"Radius": radius}, samples=8)
        nrm = self.new("ShaderNodeNewGeometry").outputs["Normal"]
        dot = self.new("ShaderNodeVectorMath", {0: bev.outputs[0], 1: nrm}, operation="DOT_PRODUCT").outputs["Value"]
        return self.step(dot, 0.995, 0.86)

    def finish(self, color, rough, metal, height, bump=0.002):
        bev = self.new("ShaderNodeBevel", {"Radius": 0.003}, samples=8).outputs[0]
        nrm = self.new("ShaderNodeBump", {"Height": height, "Distance": bump, "Strength": 0.8, "Normal": bev}).outputs[0]
        p = self.new("ShaderNodeBsdfPrincipled", {"Base Color": color, "Roughness": rough, "Metallic": metal, "Normal": nrm})
        out = self.new("ShaderNodeOutputMaterial", {"Surface": p.outputs[0]})
        p.name, out.name = "PBR", "OUT"
        return self.mat


def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1.0]


def weathered(name, paint, rust=0.5, dust=0.35, gloss=0.42, under="#4d5f4c", pole=False, droppings=False):
    """Layered municipal paint: rust under old green undercoat under the top coat, then street dust."""
    n = Nodes(name)
    coarse, fine = n.noise(5.0), n.noise(55.0)
    streak = n.noise(1.0, 5, 0.65, stretch=(38, 38, 1.6))
    edge = n.edge()
    top = n.mix(n.step(n.noise(2.2), 0.3, 0.7), paint, paint)
    if pole:
        wz = n.math("ADD", n.z, n.math("MULTIPLY", n.math("SUBTRACT", n.noise(18), 0.5), 0.02))
        band = n.math("LESS_THAN", n.math("MODULO", n.math("SUBTRACT", wz, 0.98), 0.24), 0.12)
        stripes = n.mix(band, "#17171a", "#e3ab12")
        zone = n.math("MULTIPLY", n.math("GREATER_THAN", wz, 0.98), n.math("LESS_THAN", wz, 1.46))
        top = n.mix(zone, n.mix(n.math("LESS_THAN", wz, 0.40), paint, "#1b1a19"), stripes)
    # slow tonal drift so large areas never read as one flat colour
    top = n.mix(n.math("MULTIPLY", n.step(coarse, 0.35, 0.75), 0.30), top, "#57564f")
    score = n.math("ADD", n.math("MULTIPLY", coarse, 0.55), n.math("MULTIPLY", streak, 0.45))
    score = n.math("ADD", score, n.math("MULTIPLY", n.math("SUBTRACT", fine, 0.5), 0.22))
    score = n.math("ADD", score, n.math("MULTIPLY", edge, 0.16))
    score = n.math("ADD", score, n.math("MULTIPLY", n.step(n.z, 0.9, 0.25), 0.10))
    cut = 0.80 - 0.24 * rust
    chip = n.step(score, cut - 0.035, cut - 0.015)
    rusty = n.step(score, cut, cut + 0.03)
    rust_col = n.mix(n.step(fine, 0.35, 0.65), "#3f2014", "#8a4a22")
    col = n.mix(rusty, n.mix(chip, top, under), rust_col)
    run = n.math("MULTIPLY", n.step(streak, 0.52, 0.72), 0.45 * rust)
    col = n.mix(run, col, "#6b3d20")
    up = n.step(n.new("ShaderNodeSeparateXYZ", {0: n.new("ShaderNodeNewGeometry").outputs["Normal"]}).outputs[2], 0.2, 0.9)
    low = n.step(n.math("ADD", n.z, n.math("MULTIPLY", coarse, 0.9)), 1.7, 0.5)
    # monsoon soot: dark vertical runs that start at every strap and joint
    soot = n.math("MULTIPLY", n.step(n.noise(1.0, 6, 0.7, stretch=(55, 55, 0.9)), 0.48, 0.68), n.step(coarse, 0.30, 0.60))
    col = n.mix(n.math("MULTIPLY", soot, 0.55), col, "#34312b")
    dirt = n.math("MULTIPLY", n.math("ADD", n.math("MULTIPLY", low, 0.8), up, True), n.step(coarse, 0.25, 0.7))
    col = n.mix(n.math("MULTIPLY", dirt, dust), col, "#8d7a62")
    rough = n.math("ADD", n.math("ADD", gloss, n.math("MULTIPLY", rusty, 0.42)), n.math("MULTIPLY", dirt, 0.25), True)
    if droppings:
        spl = n.math("MULTIPLY", n.step(n.noise(26, 3, 0.5), 0.63, 0.67), up)
        col = n.mix(spl, col, "#dcdad0")
    rough = n.math("ADD", rough, n.math("MULTIPLY", n.math("SUBTRACT", fine, 0.5), 0.16), True)
    height = n.math("ADD", n.math("MULTIPLY", n.math("SUBTRACT", 1.0, chip), 0.35),
                    n.math("MULTIPLY", n.math("MULTIPLY", rusty, fine), 0.9))
    return n.finish(col, rough, 0.0, height, 0.0016)


def galvanised(name):
    n = Nodes(name)
    coarse, fine = n.noise(30), n.noise(160)
    rust = n.step(n.math("ADD", n.math("MULTIPLY", coarse, 0.8), n.math("MULTIPLY", n.edge(0.003), 0.12)), 0.42, 0.52)
    col = n.mix(rust, n.mix(fine, "#7c8081", "#a3a6a5"), "#5d3219")
    return n.finish(col, n.math("ADD", 0.38, n.math("MULTIPLY", rust, 0.45)), n.math("SUBTRACT", 1.0, rust), coarse, 0.0006)


def concrete(name):
    n = Nodes(name)
    big, mid, fine = n.noise(4), n.noise(22), n.noise(140, 4)
    col = n.mix(n.step(big, 0.3, 0.7), "#7d786f", "#a29b8d")
    col = n.mix(n.math("MULTIPLY", n.step(n.noise(75, 8, .75), 0.50, 0.75), 0.35), col, "#5b564e")
    col = n.mix(n.math("MULTIPLY", n.step(mid, 0.45, 0.75), 0.35), col, "#b3aa99")
    damp = n.math("MULTIPLY", n.step(n.math("ADD", n.z, n.math("MULTIPLY", mid, 0.10)), 0.16, 0.05), 0.75)
    col = n.mix(damp, col, "#3f3d33")
    # paan stain low on the kerb side
    flat = n.new("ShaderNodeVectorMath", {0: n.pos, 1: (1, 1, 0.45)}, operation="MULTIPLY").outputs[0]
    d = n.new("ShaderNodeVectorMath", {0: flat, 1: (0.12, -0.28, 0.05)}, operation="DISTANCE").outputs["Value"]
    runs = n.math("SUBTRACT", n.noise(1, 5, .7, stretch=(70, 70, 9)), 0.5)
    paan = n.step(n.math("ADD", d, n.math("MULTIPLY", runs, 0.34)), 0.085, 0.02)
    col = n.mix(n.math("MULTIPLY", paan, 0.62), col, "#451009")
    height = n.math("ADD", n.math("MULTIPLY", mid, 0.7), n.math("MULTIPLY", n.step(fine, 0.62, 0.5), 0.35))
    return n.finish(col, n.math("SUBTRACT", 0.93, n.math("MULTIPLY", damp, 0.25)), 0.0, height, 0.006)


def plastic(name, color, rough=0.55):
    n = Nodes(name)
    dust = n.math("MULTIPLY", n.step(n.noise(14), 0.4, 0.7), 0.35)
    return n.finish(n.mix(dust, color, "#7d7263"), n.math("ADD", rough, n.math("MULTIPLY", dust, 0.5)), 0.0, n.noise(90), 0.0003)


def printed(name, image, rough, wear, aged, rust):
    n = Nodes(name)
    tex = n.new("ShaderNodeTexImage", {0: n.new("ShaderNodeUVMap", uv_map="img").outputs[0]}, extension="EXTEND")
    tex.image = bpy.data.images.load(os.path.join(TEX, image), check_existing=True)
    coarse, fine = n.noise(16), n.noise(90)
    score = n.math("ADD", n.math("MULTIPLY", coarse, 0.7), n.math("MULTIPLY", fine, 0.3))
    gone = n.step(n.math("ADD", score, n.math("MULTIPLY", n.edge(0.004), 0.1)), 0.72 - wear, 0.76 - wear)
    col = n.mix(n.math("MULTIPLY", n.step(coarse, 0.35, 0.7), aged), tex.outputs[0], "#8a7650")
    col = n.mix(gone, col, "#5a3019" if rust else "#b9b3a2")
    return n.finish(col, n.math("ADD", rough, n.math("MULTIPLY", gone, 0.35), True), 0.0, n.math("SUBTRACT", coarse, gone), 0.0012)


def lens_material():
    """Prismatic sodium bowl. Kept out of the atlas so the game can switch it on and off."""
    m = bpy.data.materials.get("M_StreetLamp_Lens") or bpy.data.materials.new("M_StreetLamp_Lens")
    m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    p.inputs["Base Color"].default_value = srgb("#cfc9b4")
    p.inputs["Roughness"].default_value = 0.18
    p.inputs["Emission Color"].default_value = srgb("#ffb45e")
    p.inputs["Emission Strength"].default_value = 1.0
    return m


# ---------------------------------------------------------------- the lamp

ARM = bezier((0, 0, POLE_TOP), (0, 0, 7.18), (0, -0.50, 7.31), (0, -1.36, 7.43), 22)
STAY = min(range(len(ARM)), key=lambda k: abs(ARM[k].y + .625))  # where the stay rod clamps on
TILT = math.atan2(ARM[-1].z - ARM[-2].z, -(ARM[-1].y - ARM[-2].y))
HEAD = Matrix.Translation(ARM[-1]) @ Matrix.Rotation(-TILT, 4, "X")  # local -Y runs along the arm
BODY = [(0.00, .076, .038, .038, 2.0), (0.07, .084, .042, .040, 2.1), (0.15, .165, .066, .044, 2.5),
        (0.25, .232, .084, .046, 2.8), (0.38, .252, .086, .046, 2.8), (0.50, .236, .074, .046, 2.7),
        (0.58, .194, .056, .043, 2.5), (0.625, .128, .032, .032, 2.3), (0.642, .030, .008, .010, 2.0)]


def body_at(s):
    for a, b in zip(BODY, BODY[1:]):
        if s <= b[0]:
            t = (s - a[0]) / (b[0] - a[0])
            t = t * t * (3 - 2 * t)
            return [x + (y - x) * t for x, y in zip(a, b)]
    return list(BODY[-1])


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True) if bpy.app.background else None
    for coll in ("SRC", "EXPORT", "STAGE"):
        c = bpy.data.collections.get(coll)
        if c:
            c.hide_render = c.hide_viewport = False
            for o in list(c.objects):
                bpy.data.objects.remove(o, do_unlink=True)
        else:
            c = bpy.data.collections.new(coll)
            bpy.context.scene.collection.children.link(c)
    for name in ("Cube", "Light", "Camera"):  # Blender's untouched startup objects
        if name in bpy.data.objects:
            bpy.data.objects.remove(bpy.data.objects[name], do_unlink=True)
    bpy.data.orphans_purge(do_recursive=True)
    s = bpy.context.scene.unit_settings
    s.system, s.scale_length, s.length_unit = "METRIC", 1.0, "METERS"


def build():
    reset()
    rng = random.Random(1047)
    noise.seed_set(1047)  # noise_vector is otherwise seeded per process, so rebuilds would drift
    silver = weathered("SRC_PolePaint", "#848a86", rust=0.72, dust=0.5, gloss=0.5, pole=True)
    arm_paint = weathered("SRC_ArmPaint", "#848a86", rust=0.62, dust=0.3, gloss=0.5)
    cast = weathered("SRC_Housing", "#8f938e", rust=0.22, dust=0.8, gloss=0.5, under="#7f8583", droppings=True)
    boxp = weathered("SRC_BoxPaint", "#56705f", rust=0.66, dust=0.4, gloss=0.5, under="#9aa09a")
    zinc, conc = galvanised("SRC_Galvanised"), concrete("SRC_Concrete")
    black, white = plastic("SRC_CableBlack", "#17171a"), plastic("SRC_CableGrey", "#b4b1a6")
    rubber = plastic("SRC_Gasket", "#1d1c1b", 0.8)
    far = lambda v: 0.55 if v.z > 3.0 else 1.0  # less texel density well above eye height

    def muff(bm):
        def chip(t):
            bmesh.ops.subdivide_edges(t, edges=t.edges[:], cuts=3, use_grid_fill=True)
            for v in t.verts:
                side = 1.0 if v.co.z < 0.1 else 0.0
                v.co += noise.noise_vector(v.co * 9) * 0.008
                corner = min(abs(v.co.x), abs(v.co.y))
                if corner > 0.235 and v.co.z > 0.02 and v.co.x > 0 and v.co.y < 0:
                    v.co *= Vector((0.93, 0.93, 0.86)) if not side else Vector((0.95, 0.95, 0.9))
                    # one broken corner, facing the kerb
        # 8 cm stays below pavement so uneven ground never shows a gap
        box(bm, (0.56, 0.56, 0.30), (0, 0, 0.07), bevel=0.028, segs=2, warp=chip)
        lathe(bm, [(0.268, 0.195), (0.258, 0.232), (0.240, 0.2435)], 28, cap_start=False)  # grout bed under the whole flange
    part("muff", conc, muff, 50)

    def pole(bm):
        zs = [0.235, .26, .30, .40, .62, .86, .98, 1.10, 1.22, 1.34, 1.46, 1.75, 2.05, 2.30, 2.55, 2.585, 2.62,
              2.9, 3.4, 3.9, 4.4, 4.8, 4.83, 4.86, 5.3, 5.8, 6.2, POLE_TOP]
        lathe(bm, [(pole_radius(z), z) for z in zs], 24, cap_start=False, density=far)
        for z in (2.625, 4.865):  # weld beads at the swaged joints
            r = pole_radius(z)
            lathe(bm, [(r, z - .006), (r + .005, z - .002), (r + .005, z + .004), (r, z + .009)], 24,
                  cap_start=False, cap_end=False)
        lathe(bm, [(0.070, .259), (0.079, .262), (0.074, .272), (0.070, .276)], 24, cap_start=False, cap_end=False)
    part("pole", silver, pole)

    part("flange", silver, lambda bm: box(bm, (0.34, 0.34, 0.018), (0, 0, 0.251), bevel=0.004))

    def gussets(bm):
        uv = uv_layers(bm)
        for q in range(4):
            rot = Matrix.Rotation(TAU * q / 4, 3, "Z")
            prof = [(0.066, .258), (0.152, .258), (0.152, .272), (0.082, .385), (0.066, .385)]
            sides = [[bm.verts.new(rot @ Vector((x, y, z))) for x, z in prof] for y in (-.005, .005)]
            fs = [bm.faces.new(sides[0]), bm.faces.new(list(reversed(sides[1])))]
            for i in range(5):
                k = (i + 1) % 5
                fs.append(bm.faces.new((sides[0][k], sides[0][i], sides[1][i], sides[1][k])))
            planar_uv(fs, uv)
    part("gussets", silver, gussets)

    def bolts(bm):
        for q in range(4):
            a = TAU * (q + 0.5) / 4
            x, y = math.cos(a) * 0.185, math.sin(a) * 0.185
            lathe(bm, [(.023, .260), (.023, .2635)], 14, (x, y, 0), cap_start=False)  # washer
            turn = rng.uniform(0, 1)
            for r, z0, z1, k in ((.0165, .2635, .279, 6), (.0095, .279, .304, 10)):  # nut, stud
                ring = lambda r, z: [Vector((x + r * math.cos(TAU * j / k + turn), y + r * math.sin(TAU * j / k + turn), z))
                                     for j in range(k)]
                skin(bm, [ring(r, z0), ring(r, z1 - .002), ring(r * .86, z1)], cap_start=False)
    part("bolts", zinc, bolts)

    door_a = FRONT
    part("door", silver, lambda bm: shell(bm, pole_radius, .004, .47, .84, door_a - .62, door_a + .62, 10, 3))

    def door_fittings(bm):
        r = 0.076
        hx, hy = r * math.cos(door_a - .68), r * math.sin(door_a - .68)
        for z in (.53, .75):
            lathe(bm, [(.006, z), (.006, z + .035)], 8, (hx, hy, 0))
        a = door_a + .42
        d = Vector((math.cos(a), math.sin(a), 0))
        for z in (.52, .79):  # triangular-key locks
            tube(bm, [d * .070 + Vector((0, 0, z)), d * .080 + Vector((0, 0, z)), d * .083 + Vector((0, 0, z))],
                 [.011, .011, .007], 10, cap_start=False)
        for z in (2.185, 2.415):  # stainless straps for the number plate
            shell(bm, pole_radius, .0016, z - .008, z + .008, 0, TAU, 24, 1)
        for z in (2.76, 3.02):  # junction box straps
            shell(bm, pole_radius, .002, z - .010, z + .010, 0, TAU, 24, 1)
        shell(bm, pole_radius, .003, 6.30, 6.335, 0, TAU, 20, 1)
        for side in (-1, 1):
            tube(bm, [(side * .046, 0, 6.318), (side * .066, 0, 6.318)], .006, 6, cap_start=False)
    part("fittings", zinc, door_fittings)

    # ---- plates and posters
    def flat_plate(w, h, t, at, r=.018):
        def fill(bm):
            uv = uv_layers(bm)
            img = bm.loops.layers.uv.new("img")
            pts = []
            for cx, cz, a0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)):
                for s in range(4):
                    a = (a0 + s / 3) * math.pi / 2
                    pts.append((cx * (w / 2 - r) + r * math.cos(a), cz * (h / 2 - r) + r * math.sin(a)))
            o = Vector(at)
            bow = lambda x, z: 0.02 * w * noise.noise(Vector((x * 6, z * 6, 3)))  # thin sheet is never dead flat
            fr = [bm.verts.new(o + Vector((x, -t + bow(x, z), z))) for x, z in pts]
            bk = [bm.verts.new(o + Vector((x, bow(x, z), z))) for x, z in pts]
            fs = [bm.faces.new(list(reversed(fr))), bm.faces.new(bk)]
            n = len(pts)
            fs += [bm.faces.new((fr[i], fr[(i + 1) % n], bk[(i + 1) % n], bk[i])) for i in range(n)]
            bm.normal_update()
            if fs[0].normal.y > 0:
                bmesh.ops.reverse_faces(bm, faces=bm.faces)
            planar_uv(fs, uv, 1.0)
            for f in fs[:1]:  # readable plate gets extra texels
                for l in f.loops:
                    l[uv].uv = (l[uv].uv[0] * 1.7, l[uv].uv[1] * 1.7)
            for i, f in enumerate(fs):
                for l in f.loops:
                    c = l.vert.co - o
                    # back and rim sample one background pixel, so the lettering never shows mirrored
                    l[img].uv = (.07, .5) if i else (c.x / w + .5, c.z / h + .5)
        return fill
    part("number_plate", printed("SRC_NumberPlate", "decal_number_plate.png", .28, -.02, .25, True),
         flat_plate(.30, .22, .0025, (0, -.0735, 2.30)))
    part("poster_driving", printed("SRC_PosterDriving", "decal_poster_driving.png", .85, .12, .45, False),
         lambda bm: shell(bm, pole_radius, .0012, 1.50, 1.80, FRONT - 1.62, FRONT + 1.62, 16, 6, .007, 4, True))
    part("poster_tiffin", printed("SRC_PosterTiffin", "decal_poster_tiffin.png", .85, .17, .5, False),
         lambda bm: shell(bm, pole_radius, .0012, 1.84, 2.06, FRONT + 1.0, FRONT + 3.6, 13, 5, .009, 9, True))

    # ---- junction box on the pole's left, facing the street
    bx, by, bz = 0, -0.125, 2.89

    def jbox(bm):
        box(bm, (.20, .11, .30), (bx, by, bz), .006)
        box(bm, (.188, .010, .280), (bx, by - .058, bz - .004), .003)          # door leaf
        box(bm, (.226, .150, .008), (bx, by - .012, bz + .160), .003,
            rot=Matrix.Rotation(math.radians(9), 3, "X"))                       # rain hood
        for z in (bz - .13, bz + .13):
            box(bm, (.10, .016, .022), (bx, by + .060, z), .003)                # stand-offs
    part("junction_box", boxp, jbox)

    def jfit(bm):
        for z in (bz - .09, bz + .08):
            lathe(bm, [(.0055, z), (.0055, z + .04)], 8, (bx - .097, by - .060, 0))
        tube(bm, [(bx + .078, by - .062, bz), (bx + .078, by - .071, bz), (bx + .078, by - .073, bz)], [.010, .010, .007], 10,
             cap_start=False)
        box(bm, (.010, .006, .036), (bx + .078, by - .076, bz - .008), .002)
        for x in (-.05, 0, .05):  # cable glands underneath
            lathe(bm, [(.010, bz - .176), (.013, bz - .172), (.013, bz - .150)], 10, (bx + x, by, 0))
    part("junction_fittings", zinc, jfit)
    part("danger_plate", printed("SRC_Danger", "decal_danger.png", .4, .0, .2, True),
         flat_plate(.11, .11, .0015, (bx - .012, by - .0650, bz + .045), r=.005))

    # ---- conduit from the service door to the box, with saddles
    a = FRONT + 1.15
    cdir = Vector((math.cos(a), math.sin(a), 0))

    def conduit(bm):
        z0, r = .90, .070 + .0125
        pts = [cdir * .062 + Vector((0, 0, z0 - .03)), cdir * (r - .002) + Vector((0, 0, z0))]
        pts += [cdir * r + Vector((0, 0, z)) for z in (z0 + .04, 1.3, 1.7, 2.1, 2.46)]
        pts += [Vector((.066, -.085, 2.58)), Vector((.050, by, 2.66)), Vector((.050, by, 2.72))]
        tube(bm, pts, .0105, 10)
    part("conduit", plastic("SRC_Conduit", "#8d8f8c", .6), conduit)

    def saddles(bm):
        for z in (1.05, 1.47, 2.12):
            p = cdir * .0825 + Vector((0, 0, z))
            tube(bm, [p - Vector((0, 0, .009)), p + Vector((0, 0, .009))], .0128, 10)
    part("saddles", zinc, saddles)

    # ---- cable-wallah wiring: risers, coil and drooping service loop
    def wires(seed, count):
        def fill(bm):
            r = random.Random(seed)
            for c in range(count):
                ang = FRONT + 2.2 + c * .34 + seed * .12
                pts = []
                for i in range(15):
                    z = 3.06 + i * .23
                    wob = noise.noise(Vector((c * 3.1 + seed, z * 1.3, 0)))
                    rr = pole_radius(z) + .006 + abs(wob) * .007
                    pts.append((rr * math.cos(ang + wob * .5), rr * math.sin(ang + wob * .5), z))
                # hang a loop out of the gland, then round the pole and up
                x0 = .05 if c else -.05
                side = 1 if math.cos(ang) > 0 else -1
                g = Vector((x0, by, 2.722))
                m = Vector((side * .105, -.02, 2.60 - .02 * c))
                e = Vector(pts[0])
                lead = bezier(g, g - Vector((0, 0, .10)), m - Vector((side * .02, .07, 0)), m, 7)
                lead += bezier(m, m + Vector((side * .01, .06, .01)), e - Vector((0, 0, .22)), e, 8)[1:]
                tube(bm, lead + pts[1:], r.choice((.0042, .0050)), 6, density=lambda v: .5)
        return fill
    part("wires_black", black, wires(1, 3), 60)
    part("wires_grey", white, wires(2, 1), 60)

    def coil(seed, turns, rad):
        def fill(bm):
            r = random.Random(seed)
            pts, n = [], 22
            for i in range(turns * n + 1):
                t = i / n
                k = int(t)
                a = TAU * t
                j = noise.noise(Vector((t * 1.7, seed, 0)))
                w = .105 + .016 * noise.noise(Vector((k * 1.9 + seed, 5, 0))) + j * .012
                h = .150 + .030 * noise.noise(Vector((k * 2.3 + seed, 8, 0))) + j * .014
                h += .045 * (k % 5 == 3) * (1 - math.cos(a)) / 2  # one turn always hangs loose
                depth = .078 + .010 * (k % 4) + .006 * j
                pts.append((-depth, w * math.sin(a), 4.16 + h * math.cos(a) - .03 * (1 - math.cos(a)) / 2))
            tail = Vector(pts[-1])
            top = Vector((-.066, .004, 4.64))
            pts += bezier(tail, tail + Vector((-.01, .07, .02)), top - Vector((.03, -.02, .16)), top, 9)[1:]
            tube(bm, pts, rad, 5, density=lambda v: .45, chunk=1.0)
        return fill
    part("coil_black", black, coil(3, 7, .0046), 60)
    part("coil_grey", white, coil(11, 2, .0040), 60)

    def ties(bm):
        for z in (3.45, 3.85, 4.31, 4.62, 5.2, 5.75, 6.15):
            hug = lambda a: .001 + .010 * max(0, math.cos(a - (FRONT + 2.75))) ** .5  # bulges over the cables only
            shell(bm, pole_radius, .0025, z - .004, z + .004, 0, TAU, 18, 1, gap=hug)
        for z, y in ((4.29, 0), (4.10, .104), (4.10, -.104)):  # lashings round the coil
            loop = [Vector((-.098 + .030 * math.cos(q), y + .004 * math.sin(q * 2), z + .020 * math.sin(q)))
                    for q in (TAU * i / 12 for i in range(13))]
            if y:
                loop = [Vector((-.098 + .030 * math.cos(q), y + .020 * math.sin(q), z)) for q in (TAU * i / 12 for i in range(13))]
            tube(bm, loop, .003, 5, density=lambda v: .5)
    part("ties", rubber, ties, 60)

    # ---- arm
    def arm(bm):
        lathe(bm, [(.0445, 6.40), (.055, 6.405), (.055, 6.64), (.050, 6.665), (.034, 6.685), (.031, 6.70)], 24,
              cap_start=False, density=far)
        tube(bm, ARM, .030, 16, density=far)
        # stay rod with flattened ends
        end = ARM[STAY] - Vector((0, 0, .028))
        low = Vector((0, -.045, 6.318))
        tube(bm, [low, low + Vector((0, -.03, .012))] + [low.lerp(end, t) + Vector((0, -.02, 0)) for t in (.12, .5, .88)] + [end],
             [.011, .009, .009, .009, .009, .011], 8, density=far)
    part("arm", arm_paint, arm)

    def arm_fit(bm):
        for z in (6.46, 6.58):
            for q in (0.6, 0.6 + math.pi):
                d = Vector((math.cos(q), math.sin(q), 0))
                o = Vector((0, 0, z))
                tube(bm, [d * .052 + o, d * .066 + o, d * .068 + o], [.010, .010, .008], 6, cap_start=False)
        i = STAY
        tube(bm, [ARM[i] + (ARM[i - 1] - ARM[i]).normalized() * .02, ARM[i] + (ARM[i + 1] - ARM[i]).normalized() * .02], .034, 16)
    part("arm_fittings", zinc, arm_fit)

    # ---- luminaire (local frame: -Y outwards along the arm)
    def housing(bm):
        t = bmesh.new()
        uv_layers(t)
        k, n = 28, 20
        rings = []
        for i in range(n + 1):
            s, w, top, bot, e = body_at(.642 * math.sin(math.pi / 2 * i / n))  # rings bunch up at the nose
            # reversed so the skin winds outwards while travelling along -Y
            rings.append([Vector((x, -s, z)) for x, z in superellipse(w, top, bot, e, k)])
        skin(t, rings, chunk=2)
        uv = uv_layers(t)
        for x in (-.072, -.036, 0, .036, .072):  # cooling ribs follow the casting
            prof = []
            for i in range(9):
                s = .19 + .34 * i / 8
                _, w, top, _, e = body_at(s)
                z = top * max(0, 1 - abs(2 * x / w) ** e) ** (1 / e)
                lift = .013 * math.sin(math.pi * min(1, max(0, i / 8))) ** .4 + .0005
                prof.append((s, z - .004, z + lift))
            quad = lambda s, lo, hi: [Vector((x + dx, -s, zz)) for dx, zz in ((.0032, lo), (.0022, hi), (-.0022, hi), (-.0032, lo))]
            skin(t, [quad(*p) for p in prof], chunk=2)
        # spigot clamp and bolts where the casting grips the arm
        tube(t, [(0, .035, 0), (0, .030, 0), (0, -.035, 0), (0, -.040, 0)], [.036, .040, .041, .039], 20)
        box(t, (.034, .020, .012), (0, -.632, -.018), .003)                       # nose latch
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        t.transform(HEAD)
        merge(bm, t)
    part("housing", cast, housing, 40)

    def photocell(bm):
        t = bmesh.new()
        uv_layers(t)
        z = .074
        lathe(t, [(.030, z), (.030, z + .012), (.026, z + .014), (.026, z + .042), (.021, z + .050), (.008, z + .053)], 18,
              (0, -.145, 0), cap_start=False)
        t.transform(HEAD)
        merge(bm, t)
    part("photocell", plastic("SRC_Photocell", "#3b4a57", .35), photocell)

    def oval(scale, z, k=32):
        return [Vector((x * scale, -.365 + y * scale, z)) for x, y in superellipse(.206, .185, .185, 2.9, k)]

    def frame(bm):
        t = bmesh.new()
        uv_layers(t)
        skin(t, [oval(.93, -.040), oval(.93, -.055), oval(1.0, -.058), oval(1.06, -.052), oval(1.06, -.036), oval(.93, -.034), oval(.93, -.040)],
             cap_start=False, cap_end=False)
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        for f in t.faces:  # open ring: make sure "out" is away from the housing
            f.normal_update()
        if sum(f.normal.z * f.calc_area() for f in t.faces) > 0:
            bmesh.ops.reverse_faces(t, faces=t.faces)
        t.transform(HEAD)
        merge(bm, t)
    part("lens_frame", rubber, frame)

    def lens(bm):
        t = bmesh.new()
        uv_layers(t)
        rings = []
        for i in range(8):
            q = math.pi / 2 * i / 8
            ring = oval(.945 * math.cos(q) ** .72, -.050 - .075 * math.sin(q), 72)
            c = Vector((0, -.365, 0))
            if i:  # prismatic flutes
                ring = [v if j % 2 else Vector((v.x * .972, c.y + (v.y - c.y) * .985, v.z)) for j, v in enumerate(ring)]
            rings.append(ring)
        skin(t, rings, cap_start=False)
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        if sum(f.normal.z * f.calc_area() for f in t.faces) > 0:
            bmesh.ops.reverse_faces(t, faces=t.faces)
        t.transform(HEAD)
        merge(bm, t)
    part("lens", lens_material(), lens, 12)
    report = stats(bpy.data.collections["SRC"].objects)
    print("BUILD", json.dumps(report))
    return report


def stats(objs):
    lo, hi, tris, flipped = Vector((9e9,) * 3), Vector((-9e9,) * 3), 0, []
    for o in objs:
        if o.type != "MESH":
            continue
        for v in o.data.vertices:
            p = o.matrix_world @ v.co
            lo, hi = Vector(map(min, lo, p)), Vector(map(max, hi, p))
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
    return {"min": [round(x, 4) for x in lo], "max": [round(x, 4) for x in hi],
            "size": [round(x, 4) for x in hi - lo], "tris": tris}


# ---------------------------------------------------------------- bake


def gpu():
    p = bpy.context.preferences.addons["cycles"].preferences
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    try:
        p.compute_device_type = "METAL"
        p.get_devices()
        for d in p.devices:
            d.use = d.type == "METAL"
        s.cycles.device = "GPU"
    except TypeError:  # not a Mac
        s.cycles.device = "CPU"


def activate(objs):
    bpy.context.view_layer.update()
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def unwrap():
    """Join copies of the source parts and pack their metre-scaled UVs into one atlas."""
    exp = bpy.data.collections["EXPORT"]
    for o in list(exp.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    copies = {"body": [], "lens": []}
    for o in bpy.data.collections["SRC"].objects:
        c = o.copy()
        c.data = o.data.copy()
        exp.objects.link(c)
        copies["lens" if o.name == "lens" else "body"].append(c)
    for key, name in (("body", "StreetLamp_Body"), ("lens", "StreetLamp_Lens")):
        activate(copies[key])
        if len(copies[key]) > 1:
            bpy.ops.object.join()
        ob = bpy.context.view_layer.objects.active
        ob.name = ob.data.name = name
        ob.data.uv_layers.active = ob.data.uv_layers["atlas"]
        ob.data.uv_layers["atlas"].active_render = True
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.quads_convert_to_tris()  # bake and engine must share one triangulation
        bpy.ops.uv.select_all(action="SELECT")
        bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method="FRACTION", margin=0.0025, shape_method="CONCAVE")
        bpy.ops.object.mode_set(mode="OBJECT")
    bpy.data.collections["SRC"].hide_render = True
    bpy.data.collections["SRC"].hide_viewport = True
    return bpy.data.objects["StreetLamp_Body"]


def bake():
    gpu()
    ob = unwrap()
    s = bpy.context.scene
    mats = [m for m in ob.data.materials]
    s.render.bake.margin = 10
    s.render.bake.margin_type = "EXTEND"
    s.render.bake.use_selected_to_active = False
    if not s.world:
        s.world = bpy.data.worlds.new("World")
    s.world.light_settings.distance = 0.35

    def target(name, data):
        old = bpy.data.images.get(name)
        if old:
            bpy.data.images.remove(old)
        img = bpy.data.images.new(name, ATLAS, ATLAS, alpha=False)
        img.colorspace_settings.name = "Non-Color" if data else "sRGB"
        for m in mats:
            n = m.node_tree.nodes.get("BAKE") or m.node_tree.nodes.new("ShaderNodeTexImage")
            n.name = "BAKE"
            n.image = img
            m.node_tree.nodes.active = n
        return img

    def run(kind, samples):
        s.cycles.samples = samples
        activate([ob])
        bpy.ops.object.bake(type=kind, use_clear=True)

    def run_emit(socket):
        for m in mats:  # route one PBR input straight to the surface
            t = m.node_tree
            src = t.nodes["PBR"].inputs[socket]
            em = t.nodes.new("ShaderNodeEmission")
            em.name = "EMIT"
            if src.is_linked:
                t.links.new(src.links[0].from_socket, em.inputs[0])
            else:
                v = src.default_value
                em.inputs[0].default_value = v if hasattr(v, "__len__") else (v, v, v, 1)
            t.links.new(em.outputs[0], t.nodes["OUT"].inputs[0])
        run("EMIT", 24)
        for m in mats:
            t = m.node_tree
            t.links.new(t.nodes["PBR"].outputs[0], t.nodes["OUT"].inputs[0])
            t.nodes.remove(t.nodes["EMIT"])

    albedo = target("streetlamp_albedo", False)
    run_emit("Base Color")
    data = {}
    for key, socket in (("rough", "Roughness"), ("metal", "Metallic")):
        img = target("_" + key, True)
        run_emit(socket)
        data[key] = np.array(img.pixels[:], dtype=np.float32).reshape(-1, 4)[:, 0]
    img = target("_ao", True)
    run("AO", 96)
    data["ao"] = np.array(img.pixels[:], dtype=np.float32).reshape(-1, 4)[:, 0]
    normal = target("streetlamp_normal", True)
    run("NORMAL", 48)

    orm = bpy.data.images.new("streetlamp_orm", ATLAS, ATLAS, alpha=False) if "streetlamp_orm" not in bpy.data.images \
        else bpy.data.images["streetlamp_orm"]
    orm.colorspace_settings.name = "Non-Color"
    px = np.ones((ATLAS * ATLAS, 4), dtype=np.float32)
    px[:, 0], px[:, 1], px[:, 2] = data["ao"], data["rough"], data["metal"]
    orm.pixels.foreach_set(px.ravel())
    orm.update()
    for img in (albedo, orm, normal):
        img.filepath_raw = os.path.join(TEX, img.name + ".png")
        img.file_format = "PNG"
        img.save()
    for k in ("_rough", "_metal", "_ao"):
        bpy.data.images.remove(bpy.data.images[k])
    for m in mats:
        m.node_tree.nodes.remove(m.node_tree.nodes["BAKE"])

    final_material(ob, albedo, orm, normal)
    print("BAKED", [m.name for m in ob.data.materials])


def final_material(ob, albedo, orm, normal):
    m = bpy.data.materials.get("M_StreetLamp") or bpy.data.materials.new("M_StreetLamp")
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    new = t.nodes.new
    p, out = new("ShaderNodeBsdfPrincipled"), new("ShaderNodeOutputMaterial")
    tex = {}
    for key, img in (("a", albedo), ("o", orm), ("n", normal)):
        tex[key] = new("ShaderNodeTexImage")
        tex[key].image = img
    sep, nm = new("ShaderNodeSeparateColor"), new("ShaderNodeNormalMap")
    link = t.links.new
    link(p.outputs[0], out.inputs[0])
    link(tex["a"].outputs[0], p.inputs["Base Color"])
    link(tex["o"].outputs[0], sep.inputs[0])
    link(sep.outputs[1], p.inputs["Roughness"])
    link(sep.outputs[2], p.inputs["Metallic"])
    link(tex["n"].outputs[0], nm.inputs["Color"])
    link(nm.outputs[0], p.inputs["Normal"])
    # the glTF exporter reads occlusion from a group with this exact name
    g = bpy.data.node_groups.get("glTF Material Output")
    if not g:
        g = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        g.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    gn = new("ShaderNodeGroup")
    gn.node_tree = g
    link(sep.outputs[0], gn.inputs["Occlusion"])
    ob.data.materials.clear()
    ob.data.materials.append(m)
    ob.data.polygons.foreach_set("material_index", [0] * len(ob.data.polygons))
    if "img" in ob.data.uv_layers:
        ob.data.uv_layers.remove(ob.data.uv_layers["img"])


# ---------------------------------------------------------------- export


def export():
    exp = bpy.data.collections["EXPORT"]
    for o in list(exp.objects):
        if o.name not in ("StreetLamp_Body", "StreetLamp_Lens"):
            bpy.data.objects.remove(o, do_unlink=True)

    def collider(name, fill):  # Godot turns the -convcolonly suffix into an invisible collision shape
        bm = bmesh.new()
        uv_layers(bm)
        fill(bm)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        o = bpy.data.objects.new(name, me)
        o.display_type = "WIRE"
        o.hide_render = True
        exp.objects.link(o)
    collider("Pole-convcolonly", lambda bm: lathe(bm, [(.080, .24), (.080, 2.6), (.060, POLE_TOP)], 8))
    collider("Muff-convcolonly", lambda bm: box(bm, (.56, .56, .24), (0, 0, .12), bevel=0))
    sock = bpy.data.objects.new("LightSocket", None)
    sock.empty_display_size = .15
    sock.location = HEAD @ Vector((0, -.365, -.14))
    exp.objects.link(sock)

    os.makedirs(GAME_DIR, exist_ok=True)
    activate(list(exp.objects))
    glb = os.path.join(GAME_DIR, "streetlamp.glb")
    bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", use_selection=True, export_yup=True, export_apply=True,
                              export_tangents=True, export_animations=False, export_cameras=False, export_lights=False)
    vis = [bpy.data.objects[n] for n in ("StreetLamp_Body", "StreetLamp_Lens")]
    st = stats(vis)
    x, y, z = sock.location
    meta = {"asset": "streetlamp", "units": "metres", "blender": bpy.app.version_string, "blender_bounds": st,
            # Blender (x, y, z) -> glTF/Godot (x, z, -y)
            "godot_min": [st["min"][0], st["min"][2], round(-st["max"][1], 4)],
            "godot_max": [st["max"][0], st["max"][2], round(-st["min"][1], 4)],
            "godot_light_socket": [round(x, 4), round(z, 4), round(-y, 4)],
            "tris_lod0": st["tris"], "atlas_px": ATLAS, "glb_bytes": os.path.getsize(glb),
            "source": "art/props/street/streetlamp/build_streetlamp.py",
            "license": "Original work for Mumbai Unlocked. Plate/poster lettering set in Mukta (SIL OFL 1.1)."}
    with open(os.path.join(GAME_DIR, "streetlamp.json"), "w") as f:
        json.dump(meta, f, indent=2)
        f.write("\n")
    bpy.context.scene.render.filepath = "//renders/"
    bpy.ops.file.make_paths_relative() if bpy.data.filepath else None
    bpy.ops.wm.save_as_mainfile(filepath=BLEND)
    print("EXPORT", json.dumps(meta))


# ---------------------------------------------------------------- preview renders


SHOTS = {  # camera position, look-at, lens mm, width, height
    "full": ((4.9, -6.4, 1.65), (0.0, -0.75, 3.80), 30, 900, 1300),
    "base": ((0.75, -1.45, 1.05), (0.0, 0.0, 0.62), 40, 1000, 1200),
    "plates": ((0.62, -1.75, 2.05), (0.0, 0.0, 2.32), 45, 1000, 1200),
    "coil": ((-1.35, -0.85, 4.0), (-0.03, 0.0, 4.15), 50, 1000, 1000),
    "head": ((0.95, -2.75, 6.95), (0.0, -1.55, 7.42), 50, 1200, 900),
}


def render(only=None, samples=96):
    gpu()
    s = bpy.context.scene
    stage = bpy.data.collections["STAGE"]
    for o in list(stage.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    n = Nodes("STAGE_Paving")
    brick = n.new("ShaderNodeTexBrick", {"Vector": n.pos, "Scale": 1.0, "Brick Width": .4, "Row Height": .4, "Mortar Size": .008,
                                         "Color1": "#8b857a", "Color2": "#777067", "Mortar": "#3e3a34"}, offset=0.0)
    col = n.mix(n.math("MULTIPLY", n.step(n.noise(3), .35, .7), .5), brick.outputs[0], "#5d574e")
    paving = n.finish(col, .9, 0.0, n.math("SUBTRACT", n.noise(40), n.math("MULTIPLY", brick.outputs[1], 2.0)), .006)
    me = bpy.data.meshes.new("ground")
    me.from_pydata([(-900, -900, 0), (900, -900, 0), (900, 900, 0), (-900, 900, 0)], [], [(0, 1, 2, 3)])
    me.materials.append(paving)
    stage.objects.link(bpy.data.objects.new("ground", me))

    w = s.world or bpy.data.worlds.new("World")
    s.world = w
    w.use_nodes = True
    t = w.node_tree
    t.nodes.clear()
    sky, bg, out = t.nodes.new("ShaderNodeTexSky"), t.nodes.new("ShaderNodeBackground"), t.nodes.new("ShaderNodeOutputWorld")
    sky.sun_elevation, sky.sun_rotation = math.radians(38), math.radians(150)
    sky.sun_disc = False
    bg.inputs[1].default_value = .22
    t.links.new(sky.outputs[0], bg.inputs[0])
    t.links.new(bg.outputs[0], out.inputs[0])
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy, sun.angle, sun.color = 3.6, math.radians(1.2), (1, .93, .82)
    so = bpy.data.objects.new("sun", sun)
    so.rotation_euler = (math.radians(50), 0, math.radians(38))
    stage.objects.link(so)
    cam = bpy.data.cameras.new("cam")
    co = bpy.data.objects.new("cam", cam)
    stage.objects.link(co)
    s.camera = co
    s.view_settings.view_transform = "AgX"
    s.view_settings.look = "AgX - Medium High Contrast"
    s.cycles.samples, s.cycles.use_denoising = samples, True
    s.render.image_settings.file_format = "PNG"
    lens = bpy.data.materials["M_StreetLamp_Lens"].node_tree.nodes
    lens = next(x for x in lens if x.type == "BSDF_PRINCIPLED").inputs["Emission Strength"]
    keep, lens.default_value = lens.default_value, 0.0  # daylight preview: lamp off
    for name, (pos, at, mm, rw, rh) in SHOTS.items():
        if only and name not in only:
            continue
        co.location = pos
        co.rotation_euler = (Vector(at) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
        cam.lens = mm
        s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = rw, rh, 100
        s.render.filepath = os.path.join(HERE, "renders", f"blender_{name}.png")
        bpy.ops.render.render(write_still=True)
    lens.default_value = keep


if __name__ == "__main__":
    build()
    if "all" in sys.argv:
        bake()
        export()
        render()
        bpy.ops.wm.save_as_mainfile(filepath=BLEND)

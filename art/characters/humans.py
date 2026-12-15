"""Character factory: MPFB anatomy + CC0 MakeHuman garments + our own Indian garments, faces and fabrics.

Coordinates: metres, Z up, characters face -Y (Godot +Z), character's left is +X.
Every rig is exported with the same rest rotations (canonical_rig.json), so one animation library fits all.
"""
import importlib
import json
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, kdtree
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
MH = os.path.join(HERE, "makehuman_cc0")
RIG_JSON = os.path.join(HERE, "canonical_rig.json")
TAU = math.tau

_pk = next(m for m in sys.modules if m.endswith(".mpfb"))
HumanService = importlib.import_module(_pk + ".services.humanservice").HumanService
TargetService = importlib.import_module(_pk + ".services.targetservice").TargetService
TARGETS = os.path.join(os.path.dirname(sys.modules[_pk].__file__), "data/targets")


# ------------------------------------------------------------------ images


def srgb(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], dtype=np.float32)


def load(path, size=None):
    """Image as (rows bottom-up, cols, 4) float array in file encoding."""
    img = bpy.data.images.load(path)
    if size and img.size[0] != size:
        img.scale(size, size)
    a = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    a = a.reshape(img.size[1], img.size[0], 4)
    bpy.data.images.remove(img)
    return a


def save(a, path, data=False):
    h, w = a.shape[:2]
    if a.shape[2] == 3:
        a = np.dstack([a, np.ones((h, w), np.float32)])
    jpg = path.endswith(".jpg")
    img = bpy.data.images.new(os.path.basename(path), w, h, alpha=not jpg)
    img.colorspace_settings.name = "Non-Color" if data else "sRGB"
    img.alpha_mode = "CHANNEL_PACKED"
    img.pixels.foreach_set(np.clip(a, 0, 1).astype(np.float32).ravel())
    img.filepath_raw = path
    img.file_format = "JPEG" if jpg else "PNG"
    img.save(quality=92) if jpg else img.save()
    return img


def blur(a, r):
    """Cheap wrap-around box blur, applied twice."""
    for _ in range(2):
        for ax in (0, 1):
            a = sum(np.roll(a, i, ax) for i in range(-r, r + 1)) / (2 * r + 1)
    return a


def normal_from_height(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.dstack([-dx, -dy, np.ones_like(h)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n * 0.5 + 0.5


def raster(shape, tris_uv, tris_val):
    """Rasterise per-vertex values into UV space (max blend)."""
    h, w = shape
    out = np.zeros(shape, np.float32)
    for uv, val in zip(tris_uv, tris_val):
        p = uv * (w, h)
        x0, y0 = np.floor(p.min(0)).astype(int) - 1
        x1, y1 = np.ceil(p.max(0)).astype(int) + 1
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, w - 1), min(y1, h - 1)
        if x1 <= x0 or y1 <= y0:
            continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
        (ax, ay), (bx, by), (cx, cy) = p
        d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-9:
            continue
        l0 = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / d
        l1 = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / d
        l2 = 1 - l0 - l1
        m = (l0 > -.05) & (l1 > -.05) & (l2 > -.05)
        v = l0 * val[0] + l1 * val[1] + l2 * val[2]
        s = out[y0:y1 + 1, x0:x1 + 1]
        s[m] = np.maximum(s[m], v[m])
    return out


# ------------------------------------------------------------------ fabrics (all tile)

_rng = np.random.default_rng(7)


def weave(n=1024, amount=.10):
    y, x = np.mgrid[0:n, 0:n]
    w = (np.sin(x * TAU * 128 / n) * np.sin(y * TAU * 128 / n)) * .5
    slub = blur(_rng.random((n, n), dtype=np.float32), 1)
    slub = (slub - slub.mean()) / slub.std()
    return (1 + amount * (.35 * w + .30 * slub)).astype(np.float32)[..., None]


def plain(color, n=1024, amount=.10):
    return srgb(color) * weave(n, amount)


def stripes(base, lines, n=1024):
    """lines: [(period px, width px, colour, vertical?, opacity)] - stripes and checks."""
    a = np.ones((n, n, 3), np.float32) * srgb(base)
    y, x = np.mgrid[0:n, 0:n]
    for period, width, colour, vertical, op in lines:
        m = ((x if vertical else y) % period < width)[..., None] * op
        a = a * (1 - m) + srgb(colour) * m
    return a * weave(n, .08)


def saree(base, border, gold, accent, booti=True, n=1024, border_h=.12, seed=1):
    """Vertical axis = hem (row 0) to waist. Temple border, zari lines and scattered booti."""
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    v = y / n
    a = np.ones((n, n, 3), np.float32) * srgb(base)
    a *= (1 + .05 * np.sin(x * TAU * 64 / n))[..., None]
    if booti:
        cell = n / 12
        row = np.floor(y / cell)
        cx = (x + (row % 2) * cell / 2) % cell - cell / 2
        cy = y % cell - cell / 2
        ang, rad = np.arctan2(cy, cx), np.hypot(cx, cy)
        petal = rad < cell * (.085 + .05 * np.cos(ang * 5))
        ring = np.abs(rad - cell * .17) < cell * .012
        m = ((petal | ring) & (v > border_h + .05))[..., None]
        a = np.where(m, srgb(gold), a)
    b = v < border_h
    a[b] = srgb(border)
    t = np.abs((x % 64) / 64 - .5) * 2
    tip = (v >= border_h) & (v < border_h + .045 * (1 - t))
    a[tip] = srgb(border)
    for lo, hi in ((0, .008), (.018, .026), (border_h - .028, border_h - .020), (border_h - .010, border_h)):
        a[(v >= lo) & (v < hi)] = srgb(gold)
    mid = (v > .034) & (v < border_h - .036)
    c = (v - .034) / (border_h - .07)
    dia = (np.abs((x % 48) / 48 - .5) + np.abs(c - .5)) < .42
    inner = (np.abs((x % 48) / 48 - .5) + np.abs(c - .5)) < .20
    a[mid & dia] = srgb(gold)
    a[mid & inner] = srgb(accent)
    return a * weave(n, .07)


# ------------------------------------------------------------------ mesh helpers


class Body:
    """World-space snapshot of the shaped body, with weights, used to fit everything else."""

    def __init__(self, basemesh, rig):
        self.ob, self.rig = basemesh, rig
        me = basemesh.data
        self.names = {g.index: g.name for g in basemesh.vertex_groups}
        self.bones = {b.name for b in rig.data.bones}
        self.co = np.array([basemesh.matrix_world @ v.co for v in me.vertices])
        self.w = [{self.names[g.group]: g.weight for g in v.groups if self.names[g.group] in self.bones} for v in me.vertices]
        self.grp = {}
        for v in me.vertices:
            for g in v.groups:
                if g.weight > .01:
                    self.grp.setdefault(self.names[g.group], set()).add(v.index)
        self.body = self.grp["body"]
        self.faces = [tuple(p.vertices) for p in me.polygons]
        self.bfaces = [f for f in self.faces if all(i in self.body for i in f)]
        self.bvh = BVHTree.FromPolygons([Vector(c) for c in self.co], self.bfaces)
        self.j = {b.name: (rig.matrix_world @ b.head_local, rig.matrix_world @ b.tail_local) for b in rig.data.bones}
        arm = ("clavicle", "upperarm", "lowerarm", "hand", "index", "middle", "ring", "pinky", "thumb")
        self.arm = np.array([sum(w for n, w in d.items() if n.startswith(arm[1:])) for d in self.w])
        self.head = np.array([d.get("head", 0) for d in self.w])
        idx = np.array(sorted(self.body))
        self.idx = idx
        self.kd = kdtree.KDTree(len(idx))
        for i in idx:
            self.kd.insert(Vector(self.co[i]), int(i))
        self.kd.balance()
        self.height = self.co[idx][:, 2].max()

    def weights_at(self, p, k=4):
        out = {}
        for co, i, d in self.kd.find_n(p, k):
            f = 1 / (d + 1e-4)
            for n, w in self.w[i].items():
                out[n] = out.get(n, 0) + w * f
        s = sum(out.values()) or 1
        top = sorted(out.items(), key=lambda t: -t[1])[:4]
        s = sum(w for _, w in top) or 1
        return {n: w / s for n, w in top}

    def hull(self, z, n=64, pick=None, band=.022, centre=None):
        """Convex radial outline of the torso/legs (or picked verts) at height z."""
        c = self.co[self.idx]
        keep = (np.abs(c[:, 2] - z) < band) & (self.arm[self.idx] < .4 if pick is None else pick[self.idx])
        p = c[keep][:, :2]
        ctr = np.array(centre if centre is not None else (0.0, self.centre_y(z)))
        p = p - ctr
        ang = np.arange(n) / n * TAU
        u = np.stack([np.cos(ang), np.sin(ang)], 1)
        h = (p @ u.T).max(0)
        d = ang[:, None] - ang[None, :]
        cs = np.cos(d)
        r = np.where(cs > .2, h[None, :] / np.maximum(cs, .2), 9).min(1)
        return ctr, r

    def centre_y(self, z):
        c = self.co[self.idx]
        k = (np.abs(c[:, 2] - z) < .03) & (self.arm[self.idx] < .4)
        y = c[k][:, 1]
        return float((y.min() + y.max()) / 2) if len(y) else 0.0

    def front(self, x, z, y=-1.0):
        """First body surface hit looking from the front."""
        hit = self.bvh.ray_cast(Vector((x, y, z)), Vector((0, 1, 0)))
        return (hit[0], hit[1]) if hit[0] else (Vector((x, 0, z)), Vector((0, -1, 0)))

    def push(self, p, gap):
        co, no, _, d = self.bvh.find_nearest(p)
        if co is None:
            return p
        s = (p - co).dot(no)
        return co + no * gap if s < gap and d < .12 else p


def new_object(name, verts, faces, uvs, mat, weights, smooth=60):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    uv = me.uv_layers.new(name="UVMap")
    for p in me.polygons:
        for li, vi in zip(p.loop_indices, p.vertices):
            uv.data[li].uv = uvs[(p.index, vi)] if isinstance(uvs, dict) else uvs[vi]
        p.use_smooth = True
    me.materials.append(mat)
    me.set_sharp_from_angle(angle=math.radians(smooth))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    for i, w in enumerate(weights):
        for n, x in w.items():
            g = ob.vertex_groups.get(n) or ob.vertex_groups.new(name=n)
            g.add([i], x, "REPLACE")
    return ob


def grid_faces(nu, nv, wrap_u, base=0):
    f = []
    for j in range(nv - 1):
        for i in range(nu if wrap_u else nu - 1):
            a, b = i, (i + 1) % nu
            f.append((base + j * nu + a, base + j * nu + b, base + (j + 1) * nu + b, base + (j + 1) * nu + a))
    return f


def wrapped_uv(faces, nu, uv_of):
    """UVs for a tube whose last column must not wrap back to u=0."""
    out = {}
    for fi, f in enumerate(faces):
        cols = [i % nu for i in f]
        for i in f:
            c = i % nu
            c2 = c + nu if c == 0 and max(cols) == nu - 1 else c
            out[(fi, i)] = uv_of(c2, i // nu)
    return out


def tube(pts, r, seg=6, closed=False):
    pts = [Vector(p) for p in pts]
    n = len(pts)
    verts, nrm = [], None
    for i, p in enumerate(pts):
        a, b = pts[(i - 1) % n if closed else max(i - 1, 0)], pts[(i + 1) % n if closed else min(i + 1, n - 1)]
        t = (b - a).normalized()
        ref = Vector((0, 0, 1)) if abs(t.z) < .9 else Vector((1, 0, 0))
        nrm = (ref - t * ref.dot(t)).normalized() if nrm is None else (nrm - t * nrm.dot(t)).normalized()
        bi = t.cross(nrm)
        rr = r[i] if hasattr(r, "__len__") else r
        verts += [p + (nrm * math.cos(TAU * k / seg) + bi * math.sin(TAU * k / seg)) * rr for k in range(seg)]
    f = grid_faces(seg, n, True)
    if closed:
        f += [((n - 1) * seg + k, (n - 1) * seg + (k + 1) % seg, (k + 1) % seg, k) for k in range(seg)]
    else:
        f += [tuple(reversed(range(seg))), tuple(range((n - 1) * seg, n * seg))]
    return verts, f


def smoothstep(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------ materials


def material(name, albedo=None, color=None, rough=.8, normal=None, alpha=False, metal=0.0, nstrength=1.0, tex_scale=None):
    """Plain glTF-friendly PBR. The name prefix (skin_, hair_, eye_, cloth_, metal_) drives Godot's import tweaks."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    p, out = t.nodes.new("ShaderNodeBsdfPrincipled"), t.nodes.new("ShaderNodeOutputMaterial")
    t.links.new(p.outputs[0], out.inputs[0])
    p.inputs["Roughness"].default_value, p.inputs["Metallic"].default_value = rough, metal
    m.use_backface_culling = name.startswith(("skin_", "eye_"))
    if albedo:
        n = t.nodes.new("ShaderNodeTexImage")
        n.image = albedo
        t.links.new(n.outputs[0], p.inputs["Base Color"])
        if alpha:
            r = t.nodes.new("ShaderNodeMath")
            r.operation = "GREATER_THAN"
            r.inputs[1].default_value = .42
            t.links.new(n.outputs[1], r.inputs[0])
            t.links.new(r.outputs[0], p.inputs["Alpha"])
    elif color:
        c = srgb(color)
        lin = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
        p.inputs["Base Color"].default_value = (*lin, 1)
    if normal:
        n, nm = t.nodes.new("ShaderNodeTexImage"), t.nodes.new("ShaderNodeNormalMap")
        n.image = normal
        nm.inputs["Strength"].default_value = nstrength
        t.links.new(n.outputs[0], nm.inputs["Color"])
        t.links.new(nm.outputs[0], p.inputs["Normal"])
    return m


# ------------------------------------------------------------------ garments


def leg_weights(B, p, x_soft=.10):
    """Weights for skirts: pelvis -> thighs -> calves, blended across the middle so the cloth bridges both legs."""
    hip, knee = B.j["thigh_l"][0].z, B.j["calf_l"][0].z
    up = smoothstep(hip - .16, hip + .04, p.z)
    low = 1 - smoothstep(knee - .10, knee + .08, p.z)
    left = smoothstep(-x_soft, x_soft, p.x)
    w = {"pelvis": up}
    leg = 1 - up
    for s, f in (("l", left), ("r", 1 - left)):
        w["thigh_" + s] = leg * f * (1 - low * .75)
        w["calf_" + s] = leg * f * low * .75
    return {k: v for k, v in w.items() if v > .001}


def skirt(B, name, mat, z_top, z_bot, ease=.012, flare=.05, folds=9, fold_amp=.012, pleats=0, nz=34, n=128, uv_h=None,
          top_radius=None, spine_top=None, thickness=True):
    """Hanging cloth: convex outline of the body, never tapering faster than cloth would."""
    verts, weights = [], []
    ang = np.arange(n) / n * TAU
    rng = random.Random(name)
    ph = [rng.uniform(0, TAU) for _ in range(3)]
    Z = np.array([z_top + (z_bot - z_top) * i / (nz - 1) for i in range(nz)])
    prof, ctrs = [], []
    for i, z in enumerate(Z):
        ctr, r = B.hull(max(z, .10), n)
        ctrs.append(ctr)
        prof.append(top_radius if i == 0 and top_radius is not None else r + ease)
    prof, hip = np.array(prof), B.j["thigh_l"][0].z
    for k in range(n):  # cloth hangs straight between its contact points: upper concave envelope from the hip down
        start = int(np.argmin(np.abs(Z - hip))) if top_radius is None else int(np.argmin(np.abs(Z - (hip + .12))))
        ids = [start]
        for i in range(start + 1, nz):
            while len(ids) > 1 and (prof[ids[-1], k] - prof[ids[-2], k]) * (i - ids[-2]) <= (prof[i, k] - prof[ids[-2], k]) * (ids[-1] - ids[-2]):
                ids.pop()
            ids.append(i)
        prof[start:, k] = np.maximum(prof[start:, k], np.interp(np.arange(start, nz), ids, prof[ids, k]))
    prev = (None, prof[-1])
    for i in range(nz):
        t, z, r = i / (nz - 1), Z[i], prof[i]
        ctr = ctrs[i] * (1 - t) + ctrs[0] * t
        grow = smoothstep(.08, 1, t)
        r = r + flare * grow ** 1.4
        f = np.cos(ang * folds + ph[0]) * .6 + np.cos(ang * (folds * 2 + 1) + ph[1]) * .4
        r = r + f * fold_amp * grow
        if pleats:
            front = np.clip(1 - np.abs(((ang + math.pi / 2 + math.pi) % TAU) - math.pi) / .42, 0, 1)
            r = r + front * (.010 + .016 * grow) * (np.abs(((ang * pleats / TAU) % 1) - .5) * 2)
            r = r + front * .012
        for k in range(n):
            p = Vector((ctr[0] + r[k] * math.cos(ang[k]), ctr[1] + r[k] * math.sin(ang[k]), z))
            verts.append(p)
            w = leg_weights(B, p)
            if spine_top is not None and z > B.j["pelvis"][0].z:
                w = B.weights_at(p)
                w = {a: b for a, b in w.items() if not a.startswith(("upperarm", "lowerarm", "hand"))} or {"pelvis": 1}
            weights.append(w)
    faces = grid_faces(n, nz, True)
    faces = [tuple(reversed(f)) for f in faces]  # rings run downwards
    circ = float(prev[1].mean()) * TAU
    reps = max(1, round(circ / .9))
    h = uv_h or (z_top - z_bot)
    uvs = wrapped_uv(faces, n, lambda c, j: (c / n * reps, (1 - j / (nz - 1)) * (z_top - z_bot) / h))
    return new_object(name, verts, faces, uvs, mat, weights, 180)


def from_tights(B, name, mat, keep, offset, smooth_iter=3, uv_scale=1.0, loose=0.0):
    """Upper-body garment cut from MakeHuman's dressing layer. keep(p, armfrac) -> bool per vertex."""
    src = B.grp["helper-tights"]
    sel = {i for i in src if keep(Vector(B.co[i]), arm_fraction(B, Vector(B.co[i])) if B.arm[i] > .25 else 0)}
    faces = [f for f in B.faces if all(i in sel for i in f)]
    used = sorted({i for f in faces for i in f})
    remap = {v: k for k, v in enumerate(used)}
    co = [Vector(B.co[i]) for i in used]
    faces = [tuple(remap[i] for i in f) for f in faces]
    nb = [set() for _ in co]
    for f in faces:
        for a, b in zip(f, f[1:] + f[:1]):
            nb[a].add(b)
            nb[b].add(a)
    for it in range(smooth_iter + 1):
        co = [B.push(c, offset + loose * .5) for c in co]
        if it < smooth_iter:
            co = [c * .5 + sum((co[j] for j in nb[i]), Vector()) / len(nb[i]) * .5 for i, c in enumerate(co)]
    edges = {}
    for f in faces:
        for a, b in zip(f, f[1:] + f[:1]):
            edges[(min(a, b), max(a, b))] = edges.get((min(a, b), max(a, b)), 0) + 1
    rim = {}
    for (a, b), k in edges.items():
        if k == 1:
            rim.setdefault(a, []).append(b)
            rim.setdefault(b, []).append(a)
    for _ in range(12):  # tailor the cut edges into clean curves
        new = {i: B.push(co[i] * .5 + sum((co[j] for j in n), Vector()) / len(n) * .5, offset) for i, n in rim.items()}
        for i, p in new.items():
            co[i] = p
    weights = [B.weights_at(c) for c in co]
    uvs = {}
    for fi, f in enumerate(faces):
        c = sum((co[i] for i in f), Vector()) / len(f)
        on_arm = sum(B.arm[used[i]] for i in f) / len(f) > .6
        for i in f:
            p = co[i]
            if on_arm:  # unroll round the arm
                s = "l" if c.x > 0 else "r"
                a, b = B.j["upperarm_" + s][0], B.j["hand_" + s][0]
                ax = (b - a).normalized()
                q = p - a
                along = q.dot(ax)
                rad = q - ax * along
                e1 = Vector((0, -1, 0))
                e1 = (e1 - ax * e1.dot(ax)).normalized()
                e2 = ax.cross(e1)
                th = math.atan2(rad.dot(e2), rad.dot(e1))
                q0 = c - a
                r0 = q0 - ax * q0.dot(ax)
                th0 = math.atan2(r0.dot(e2), r0.dot(e1))
                th = th0 + ((th - th0 + math.pi) % TAU - math.pi)
                uvs[(fi, i)] = (th * .055 * uv_scale + .37, -along * uv_scale)
            else:
                ang = math.atan2(p.y, p.x) + math.pi / 2
                a0 = math.atan2(c.y, c.x) + math.pi / 2
                ang = a0 + ((ang - a0 + math.pi) % TAU - math.pi)
                uvs[(fi, i)] = (ang * .16 * uv_scale, p.z * uv_scale)
    return new_object(name, co, faces, uvs, mat, weights, 180)


def arm_fraction(B, p):
    """0 at the shoulder joint, 1 at the wrist."""
    s = "l" if p.x > 0 else "r"
    a, e, b = B.j["upperarm_" + s][0], B.j["lowerarm_" + s][0], B.j["hand_" + s][0]
    return (p - a).dot((b - a).normalized()) / (b - a).length


def drape(B, name, mat, lower, upper, gap=.016, nu=15, nv=64, pleat=.006, uv=lambda u, v, L: (v * L, u), rounds=10,
          skin_bvh=None, pleat_from=0.3):
    """Cloth strip between two edge paths (lists of points), shrink-fitted over the dressed body."""
    def curve(pts, n):
        pts = [Vector(p) for p in pts]
        ext = [pts[0] * 2 - pts[1]] + pts + [pts[-1] * 2 - pts[-2]]
        dense = []
        for i in range(1, len(ext) - 2):
            for s in range(24):
                t = s / 24
                a, b, c, d = ext[i - 1:i + 3]
                dense.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
        dense.append(pts[-1])
        acc = [0]
        for p, q in zip(dense, dense[1:]):
            acc.append(acc[-1] + (q - p).length)
        out, k = [], 0
        for i in range(n):
            want = acc[-1] * i / (n - 1)
            while k < len(acc) - 2 and acc[k + 1] < want:
                k += 1
            f = (want - acc[k]) / max(1e-9, acc[k + 1] - acc[k])
            out.append(dense[k].lerp(dense[k + 1], min(1, f)))
        return out, acc[-1]
    lo, L = curve(lower, nv)
    up, _ = curve(upper, nv)
    bvh = skin_bvh or B.bvh

    def fit(p):
        co, no, _, d = bvh.find_nearest(p)
        s = (p - co).dot(no)
        return co + no * gap if s < gap and d < .15 else p
    co = [lo[j].lerp(up[j], i / (nu - 1)) for j in range(nv) for i in range(nu)]
    co = [fit(p) for p in co]
    for _ in range(rounds):
        new = list(co)
        for j in range(nv):
            for i in range(nu):
                k = j * nu + i
                acc, c = Vector(), 0
                for dj, di in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                    if 0 <= j + dj < nv and 0 <= i + di < nu:
                        acc += co[(j + dj) * nu + i + di]
                        c += 1
                if 0 < j < nv - 1:
                    new[k] = fit(co[k].lerp(acc / c, .45))
        co = new
    out = []
    for j in range(nv):
        for i in range(nu):
            k = j * nu + i
            a = co[min(j + 1, nv - 1) * nu + i] - co[max(j - 1, 0) * nu + i]
            b = co[j * nu + min(i + 1, nu - 1)] - co[j * nu + max(i - 1, 0)]
            nrm = a.cross(b).normalized() if a.cross(b).length > 1e-9 else Vector((0, -1, 0))
            c0, n0, _, _ = bvh.find_nearest(co[k])
            if nrm.dot(n0) < 0:
                nrm = -nrm
            amp = pleat * smoothstep(0, pleat_from, j / (nv - 1))
            out.append(co[k] + nrm * amp * (1 + math.cos(i / (nu - 1) * TAU * 3.5)))
    faces = grid_faces(nu, nv, False)
    e1, e2 = out[1] - out[0], out[nu] - out[0]
    uvs = [uv(i / (nu - 1), j / (nv - 1), L) for j in range(nv) for i in range(nu)]
    weights = [B.weights_at(p, 6) for p in out]
    return new_object(name, out, faces, uvs, mat, weights, 180)


def dressed_bvh(B, *objs):
    """Body plus garments already worn, so the next layer sits on top of both."""
    v, f = [Vector(c) for c in B.co], list(B.bfaces)
    for o in objs:
        n = len(v)
        v += [vv.co.copy() for vv in o.data.vertices]
        f += [tuple(n + i for i in p.vertices) for p in o.data.polygons]
    return BVHTree.FromPolygons(v, f)


def face_landmarks(B):
    c = B.co
    lips = c[sorted(B.grp["lips"] & B.body)]
    ears = c[sorted(B.grp["ears"] & B.body)]
    eye = c[sorted(B.grp["helper-l-eye"])]
    nose_tip = min((B.front(0, z)[0] for z in np.arange(lips[:, 2].max() + .004, eye[:, 2].mean(), .002)), key=lambda p: p.y)
    return {"lip_top": lips[:, 2].max(), "lip_bot": lips[:, 2].min(), "lip_w": lips[:, 0].max(), "ear_z": ears[:, 2].mean(),
            "ear_y": ears[:, 1].mean(), "lobe": ears[:, 2].min(), "ear_x": ears[:, 0].max(), "eye_z": eye[:, 2].mean(),
            "eye_x": eye[:, 0].mean(), "eye_r": (eye[:, 0].max() - eye[:, 0].min()) / 2, "nose": nose_tip, "top": B.height}


def hair_strip_texture(path, color, n=512, density=900, curl=.25, seed=3):
    """Strands combed from the centre outwards and down, with ragged alpha."""
    rng = np.random.default_rng(seed)
    a = np.zeros((n // 2, n, 4), np.float32)
    h, w = a.shape[:2]
    base = srgb(color)
    a[..., :3] = base
    for _ in range(density):
        x = rng.random() * w
        y = h * (.97 - .25 * rng.random())
        side = np.sign(x - w / 2) or 1
        ln = h * rng.uniform(.5, .98)
        shade = base * rng.uniform(.55, 1.7)
        steps = int(ln)
        t = np.linspace(0, 1, steps)
        px = x + side * curl * ln * t ** 1.5 + np.sin(t * 5 + x) * 1.5
        py = y - t * ln
        th = 1.6 * (1 - t) + .5
        for k in range(-2, 3):
            X, Y = (px + k).astype(int), py.astype(int)
            ok = (X >= 0) & (X < w) & (Y >= 0) & (Y < h) & (np.abs(k) <= th)
            a[Y[ok], X[ok], :3] = shade
            a[Y[ok], X[ok], 3] = 1
    return save(a, path)


def moustache(B, L, name, mat, width=1.25, height=1.0, droop=.006, thick=.005):
    z1 = L["lip_top"] + (L["nose"].z - L["lip_top"]) * .50
    z0 = L["lip_top"] - .0035
    nu, nv = 25, 6
    w = L["lip_w"] * width
    verts, uvs, weights, faces = [], [], [], []
    for layer in range(2):
        for j in range(nv):
            for i in range(nu):
                u, v = i / (nu - 1), j / (nv - 1)
                s = abs(u - .5) * 2
                x = (u - .5) * 2 * w
                top = z1 - (z1 - z0) * .55 * s ** 1.6 - droop * s ** 2
                bot = z0 - droop * 1.5 * s ** 2
                bot = bot + (top - bot) * .25 * s ** 4
                z = bot + (top - bot) * v * height
                ys = [B.front(x + dx, z)[0].y for dx in (-.008, -.004, 0, .004, .008)]
                p, nrm = Vector((x, min(ys) * .6 + sum(ys) / 5 * .4, z)), Vector((0, -1, 0))
                lift = thick * math.sin(math.pi * min(1, .25 + v * .75)) * (1 - s ** 3) * (1 - .55 * layer) + .0012
                verts.append(p + (nrm + Vector((0, -.6, 0))).normalized() * lift)
                uvs.append((u, v))
                weights.append({"head": 1})
        faces += grid_faces(nu, nv, False, layer * nu * nv)
    faces = [tuple(f) for f in faces]
    return new_object(name, verts, faces, uvs, mat, weights, 180)


def rings_object(name, rings, mat, weight="head", cap=True, uv_scale=1.0, sharp=50):
    n = len(rings[0])
    verts = [p for r in rings for p in r]
    faces = grid_faces(n, len(rings), True)
    uvs = wrapped_uv(faces, n, lambda c, j: (c / n * 4 * uv_scale, j / max(1, len(rings) - 1) * uv_scale))
    if cap:
        faces.append(tuple(range((len(rings) - 1) * n, len(rings) * n)))
        fi = len(faces) - 1
        c = sum(rings[-1], Vector()) / n
        for k, i in enumerate(faces[-1]):
            uvs[(fi, i)] = ((rings[-1][k].x - c.x) * 4, (rings[-1][k].y - c.y) * 4)
    return new_object(name, verts, faces, uvs, mat, [{weight: 1}] * len(verts), sharp)


def head_outline(B, z, tilt, n=48, ease=.006):
    """Head outline on a tilted plane (positive tilt: higher at the front)."""
    pick = B.head > .5
    ctr = np.array((0.0, float(np.mean([B.co[i][1] for i in B.idx if pick[i] and abs(B.co[i][2] - z) < .02]))))
    out = []
    _, r = B.hull(z, n, pick, .016, ctr)
    for k in range(n):
        a = TAU * k / n
        x, y = ctr[0] + (r[k] + ease) * math.cos(a), ctr[1] + (r[k] + ease) * math.sin(a)
        out.append(Vector((x, y, z - (y - ctr[1]) * tilt)))
    return Vector((ctr[0], ctr[1], z)), out


def gandhi_topi(B, L, mat):
    c, base = head_outline(B, L["eye_z"] + .058, .30, 56, .010)
    rings = []
    for t in np.linspace(0, 1, 9):
        ring = []
        for p in base:
            q = p - c
            sx = 1 - .72 * smoothstep(.35, 1, t) - .04 * t
            sy = 1 + .03 * t
            peak = .072 + .008 * (q.y / .1) ** 2
            ring.append(c + Vector((q.x * sx, q.y * sy, q.z * (1 - .75 * t) + peak * t)))
        rings.append(ring)
    fold = [[c + (p - c) * 1.035 + Vector((0, 0, dz)) for p in base] for dz in (-.004,)]
    return rings_object("cloth_topi", fold + rings, mat, sharp=70)


def cap(B, L, mat, visor_mat, peaked=False):
    """Cricket cap, or a police peaked cap when peaked."""
    c, base = head_outline(B, L["eye_z"] + (.052 if not peaked else .055), .20, 48, .011)
    rings = []
    top = B.height + .018 - c.z
    if peaked:
        for s, h in ((1, 0), (1.0, .026), (1.13, .044), (1.16, .051), (1.08, .057), (.5, .061), (.05, .062)):
            rings.append([c + Vector(((p - c).x * s, (p - c).y * s, (p - c).z * (1 - h * 4) + h + .10 * h * (-(p - c).y / .1))) for p in base])
    else:
        for q in np.linspace(0, .97, 9):
            rings.append([c + Vector(((p - c).x * math.cos(q * math.pi / 2) ** .62, (p - c).y * math.cos(q * math.pi / 2) ** .62,
                                      (p - c).z * (1 - q) + top * math.sin(q * math.pi / 2))) for p in base])
    crown = rings_object("cloth_cap", rings, mat, sharp=60)
    verts, nu, nv = [], 21, 6
    for under in (0, 1):
        for j in range(nv):
            for i in range(nu):
                a = -math.pi / 2 + (i / (nu - 1) - .5) * 2.1
                k = min(range(len(base)), key=lambda m: abs(((TAU * m / len(base) - a + math.pi) % TAU) - math.pi))
                p = base[k]
                ext = (.072 if not peaked else .048) * math.cos((a + math.pi / 2) * 1.42) ** .7 * j / (nv - 1)
                drop = ext * (.22 if not peaked else .75) + .010 * ((i / (nu - 1) - .5) * 2) ** 2 * j / (nv - 1)
                d = Vector((math.cos(a) * .55, math.sin(a), 0)).normalized()
                verts.append(p * 1 + d * (ext - .004) + Vector((0, 0, .004 - drop - under * .003)))
    f = grid_faces(nu, nv, False)
    faces = f + [tuple(reversed([i + nu * nv for i in q])) for q in f]
    faces += [((nv - 1) * nu + i, (nv - 1) * nu + i + nu * nv, (nv - 1) * nu + i + 1 + nu * nv, (nv - 1) * nu + i + 1) for i in range(nu - 1)]
    visor = new_object("cloth_visor", verts, faces, [(0.5, 0.5)] * len(verts), visor_mat, [{"head": 1}] * len(verts), 60)
    return [crown, visor]


def chappals(B, sole_mat, strap_mat):
    out = []
    for s, sign in (("l", 1), ("r", -1)):
        ids = [i for i in B.idx if B.co[i][2] < .045 and B.co[i][0] * sign > 0]
        p = B.co[ids][:, :2]
        c = p.mean(0)
        n = 40
        ang = np.arange(n) / n * TAU
        u = np.stack([np.cos(ang), np.sin(ang)], 1)
        h = ((p - c) @ u.T).max(0) + .006
        cs = np.cos(ang[:, None] - ang[None, :])
        r = np.where(cs > .2, h[None, :] / np.maximum(cs, .2), 9).min(1)
        toe = B.j["ball_" + s][0].y
        rings = []
        for k, (z, e) in enumerate(((-.020, -.004), (-.018, 0), (-.004, .001), (.001, -.002))):
            rings.append([Vector((c[0] + (r[i] + e) * u[i][0], c[1] + (r[i] + e) * u[i][1], z)) for i in range(n)])
        verts = [q for ring in rings for q in ring]
        faces = grid_faces(n, 4, True) + [tuple(range(3 * n, 4 * n)), tuple(reversed(range(n)))]
        w = [{"ball_" + s: 1.0} if q.y < toe else {"foot_" + s: 1.0} for q in verts]
        out.append(new_object("cloth_sole_" + s, verts, faces, [(q.x * 4, q.y * 4) for q in verts], sole_mat, w, 50))
        # instep band and toe loop lifted straight off the foot surface
        ankle = B.j["foot_" + s][0]
        ymid = toe * .62 + ankle.y * .38
        for width, y0 in ((.034, ymid), (.012, toe - .030)):
            vs, nu, nv = [], 17, 4
            xs = [B.co[i][0] for i in ids if abs(B.co[i][1] - y0) < .02]
            xa, xb = min(xs) - .003, max(xs) + .003
            if width < .02:  # toe loop only holds the big toe
                xa, xb = (min(xs) - .002, min(xs) + .030) if sign > 0 else (max(xs) - .030, max(xs) + .002)
            for j in range(nv):
                for i in range(nu):
                    f = i / (nu - 1)
                    a = math.pi * f
                    x = (xa + xb) / 2 - math.cos(a) * (xb - xa) / 2
                    y = y0 + (j / (nv - 1) - .5) * width
                    origin = Vector((x, y, .20))
                    hit = B.bvh.ray_cast(origin, Vector((0, 0, -1)), .20)
                    z = hit[0].z if hit[0] else 0
                    z = z * min(1, math.sin(a) * 3) + .004 if 0 < i < nu - 1 else 0
                    vs.append(Vector((x, y, z)))
            fs = grid_faces(nu, nv, False)
            out.append(new_object("cloth_strap_" + s, vs, fs, [(q.x * 6, q.y * 6) for q in vs], strap_mat, [{"foot_" + s: 1} if width > .02 else {"ball_" + s: 1}] * len(vs), 60))
    return out


def jewel(name, parts, mat, weights):
    v, f = [], []
    w = []
    for (pv, pf), wt in zip(parts, weights):
        n = len(v)
        v += pv
        f += [tuple(n + i for i in q) for q in pf]
        w += [wt] * len(pv)
    return new_object(name, v, f, [(0.5, 0.5)] * len(v), mat, w, 40)


def bangles(B, side, count, r=.0022):
    """Rings round the wrist. Returned as tubes with weights."""
    a, b = B.j["lowerarm_" + side][0], B.j["hand_" + side][0]
    ax = (b - a).normalized()
    out = []
    for k in range(count):
        c = b - ax * (.018 + k * .0062)
        near = [Vector(B.co[i]) for i in B.idx if abs((Vector(B.co[i]) - c).dot(ax)) < .012 and (Vector(B.co[i]) - c).length < .06]
        rad = max((p - c - ax * (p - c).dot(ax)).length for p in near) + .003
        e1 = ax.orthogonal().normalized()
        e2 = ax.cross(e1)
        out.append(tube([c + (e1 * math.cos(TAU * i / 20) + e2 * math.sin(TAU * i / 20)) * rad for i in range(20)], r, 5, True))
    return out, [{"lowerarm_" + side: .5, "hand_" + side: .5}] * count


def necklace(B, bvh, drop, r=.0017, width=.062):
    """Chain lying on the chest, over whatever bvh describes."""
    neck = B.j["neck_01"][0]
    pts = []
    n = 36
    for i in range(n):
        a = TAU * i / n
        front = max(0, -math.sin(a))
        x = math.cos(a) * width * (1.15 if front < .3 else 1)
        z = neck.z + .012 - front ** 1.6 * drop
        y = neck.y + math.sin(a) * .07
        p = Vector((x, y if front < .05 else -.4, z))
        if front >= .05:
            hit = bvh.ray_cast(Vector((x * (1 - .55 * front ** 2), -1, z)), Vector((0, 1, 0)))
            p = hit[0] + Vector((0, -.003, 0)) if hit[0] else p
        else:
            co, no, _, _ = bvh.find_nearest(p)
            p = co + no * .003
        pts.append(p)
    return tube(pts, r, 5, True), pts


# ------------------------------------------------------------------ rig


def canonical():
    with open(RIG_JSON) as f:
        return json.load(f)


def write_canonical():
    b = HumanService.create_human(macro_detail_dict=dict(gender=.5, age=.5, muscle=.5, weight=.5, proportions=.5, height=.5, cupsize=.5,
                                                         firmness=.5, race=dict(asian=.33, caucasian=.34, african=.33)))
    rig = HumanService.add_builtin_rig(b, "game_engine")
    data = {}
    for bone in rig.data.bones:
        m = rig.matrix_world @ bone.matrix_local
        data[bone.name] = {"m": [list(r) for r in m.to_3x3().normalized()], "head": list(rig.matrix_world @ bone.head_local),
                           "len": bone.length, "parent": bone.parent.name if bone.parent else None}
    with open(RIG_JSON, "w") as f:
        json.dump(data, f)
    for o in (b, rig):
        bpy.data.objects.remove(o)


def canonical_armature(joints, name="Rig"):
    """Armature with our joint positions but the shared rest rotations."""
    can = canonical()
    arm = bpy.data.armatures.new(name)
    ob = bpy.data.objects.new(name, arm)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    for n, d in can.items():
        eb = arm.edit_bones.new(n)
        m = Matrix(d["m"])
        eb.head = joints[n]
        eb.tail = eb.head + m.col[1] * d["len"]
        eb.align_roll(m.col[2])
    for n, d in can.items():
        if d["parent"]:
            arm.edit_bones[n].parent = arm.edit_bones[d["parent"]]
    bpy.ops.object.mode_set(mode="OBJECT")
    return ob

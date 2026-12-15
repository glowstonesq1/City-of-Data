"""The cast. Blender -b -P cast.py -- [name ...]   (no names = everyone)"""
import math
import os
import random
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import humans as H
from humans import HERE, MH, TAU, Body, material, plain, saree, save, srgb, stripes

REPO = os.path.abspath(os.path.join(HERE, "../.."))
SUITS = ("male_casualsuit", "female_casualsuit")  # one mesh holding separate shirt and trouser parts


def sides(d):
    """'*-cheek..' means both l- and r-."""
    out = {}
    for k, v in d.items():
        folder, n = k.rsplit("/", 1)
        for s in (("l", "r") if n.startswith("*") else ("",)):
            out[f"{folder}/{n.replace('*', s, 1)}"] = v
    return out


DESI = {"eyes/*-eye-scale-incr": .25, "mouth/mouth-lowerlip-volume-incr": .30, "mouth/mouth-upperlip-volume-incr": .2,
        "nose/nose-scale-horiz-incr": .12, "expression/units/caucasian/eye-left-slit": .28, "expression/units/caucasian/eye-right-slit": .28}


def macro(gender, age, muscle=.5, weight=.5, height=.5, prop=.5, cup=.5, race=(.18, .62, .20)):
    return dict(gender=gender, age=age, muscle=muscle, weight=weight, height=height, proportions=prop, cupsize=cup, firmness=.5,
                race=dict(asian=race[0], caucasian=race[1], african=race[2]))


CAST = {
    "aarav": dict(
        about="College student, the player.", stature=1.75, macro=macro(1, .47, .55, .42, .55),
        targets={"chin/chin-jaw-drop-decr": .2, "head/head-oval": .5, "nose/nose-hump-incr": .25, "*": 0},
        skin=("young_caucasian_male", "#a8714b"), hair=("culturalibre_hair_02", "#17110d"), brows="eyebrow001", stubble=.22,
        wear=[("male_casualsuit04", dict(top=plain("#24506b"), bottom=None, print="tee_bambai.png")), ("shoes05", {})]),
    "ira": dict(
        about="College student, coder, knows every shortcut.", stature=1.63, macro=macro(0, .46, .45, .42, .5, cup=.45),
        targets={"head/head-oval": .7, "mouth/mouth-upperlip-volume-incr": .45, "eyes/*-eye-scale-incr": .5, "chin/chin-triangle": .3},
        skin=("young_caucasian_female", "#b07a52"), hair=("long01", "#140d0a"), brows="eyebrow012", lips="#9c4a3e",
        custom=["kurti_ira"], wear=[("female_casualsuit01", dict(top="drop", bottom=None)), ("shoes06", {})]),
    "prakash_kaka": dict(
        about="Mumbai uncle. Runs a driving school and everyone's life.", stature=1.68, macro=macro(1, .72, .35, .80, .45, .35),
        targets={"stomach/stomach-pregnant-incr": .55, "head/head-fat-incr": .5, "neck/neck-double-incr": .6, "nose/nose-scale-horiz-incr": .5,
                 "nose/nose-volume-incr": .3, "head/head-round": .5, "ears/*-ear-scale-incr": .4, "eyes/*-eye-bag-incr": .5},
        skin=("middleage_caucasian_male", "#8f5f3f"), hair=("short04", "#3a3430"), brows="eyebrow009", stubble=.12,
        moustache=dict(color="#191310", width=1.45, thick=.008), glasses=("spamrakuen_tbm_glasses_frames_01", "#1c1512"),
        wear=[("male_casualsuit03", dict(top=stripes("#e6dcc3", [(128, 14, "#8a5a3c", True, .55), (128, 14, "#8a5a3c", False, .55), (128, 5, "#3f6b74", True, .7), (128, 5, "#3f6b74", False, .7)]),
                                         bottom=plain("#4a4d52"), sleeve=.44))], custom=["chappals", "pocket_pen", "wristwatch"]),
    "sunita_tai": dict(
        about="Aunty. Building society secretary, bargaining champion.", stature=1.57, macro=macro(0, .66, .35, .72, .42, .4, cup=.65),
        targets={"head/head-round": .55, "head/head-fat-incr": .35, "neck/neck-double-incr": .25, "nose/nose-volume-incr": .2, "stomach/stomach-pregnant-incr": .15},
        skin=("middleage_caucasian_female", "#a06c47"), hair=("rehmanpolanski_hair_bun_brown", "#15100d"), brows="eyebrow008", lips="#8e3b35",
        custom=["saree"], saree=dict(cloth=saree("#0f6b5c", "#8c1a3a", "#d9a53a", "#2a7a3a"), blouse=plain("#8c1a3a")), jewels=True),
    "aaji": dict(
        about="Grandmother. Cooks for half the lane, misses nothing.", stature=1.50, macro=macro(0, .95, .25, .52, .4, .4, cup=.5),
        targets={"head/head-age-incr": .4, "nose/nose-point-down": .4, "ears/*-ear-lobe-incr": .8, "mouth/mouth-scale-vert-decr": .3},
        skin=("old_caucasian_female", "#9a6a48"), hair=("rehmanpolanski_hair_bun_brown", "#a9a49c"), brows="eyebrow010", brow_color="#6d665e",
        glasses=("spamrakuen_tbm_glasses_frames_01", "#5a3517"), custom=["saree"],
        saree=dict(cloth=saree("#ece3cf", "#7a2430", "#c08b2c", "#31553a", booti=False), blouse=plain("#7a2430")), jewels=True),
    "ronnie": dict(
        about="Cool boy of the lane. Actual name: Raunak.", stature=1.79, macro=macro(1, .48, .62, .45, .6),
        targets={"head/head-rectangular": .4, "chin/chin-width-incr": .35, "cheek/*-cheek-bones-incr": .5, "mouth/mouth-angles-up": .4},
        skin=("young_caucasian_male", "#b98058"), hair=("short03", "#2b1a11"), brows="eyebrow002", stubble=.45,
        glasses=("frankyaye_glasses_library_male", "#0b0b0d"), sunglasses=True, custom=["chain"],
        wear=[("male_casualsuit05", dict(top=None, bottom=None, tint_top="#8d2b24", inner=plain("#e9e6dd"))), ("shoes05", {})]),
    "kabir": dict(
        about="Working professional. Permanently five minutes late.", stature=1.73, macro=macro(1, .56, .5, .5, .5),
        targets={"head/head-square": .35, "nose/nose-curve-convex": .3, "eyes/*-eye-bag-incr": .3},
        skin=("young_caucasian_male", "#94633f"), hair=("short01", "#15110f"), brows="eyebrow012", stubble=.92,
        moustache=dict(color="#15110f", width=1.2, thick=.004), custom=["wristwatch", "id_card"],
        wear=[("male_casualsuit03", dict(top=stripes("#d7e3ee", [(64, 6, "#6f93b8", True, .6)]), bottom=plain("#23283a"))), ("shoes03", {})]),
    "vitthal": dict(
        about="Dabbawala. Never late in 22 years.", stature=1.66, macro=macro(1, .62, .55, .36, .45),
        targets={"head/head-rectangular": .3, "cheek/*-cheek-bones-incr": .6, "cheek/*-cheek-volume-decr": .4, "nose/nose-hump-incr": .3},
        skin=("middleage_caucasian_male", "#75492e"), hair=("short04", "#2c2724"), brows="eyebrow009", stubble=.35,
        moustache=dict(color="#231d1a", width=1.3, thick=.006), custom=["kurta_vitthal", "topi", "chappals"],
        wear=[("male_casualsuit03", dict(top="drop", bottom=plain("#e9e5da")))]),
    "chintu": dict(
        about="Gully cricket captain, age eleven, sledging expert.", stature=1.40, macro=macro(1, .30, .5, .42, .5),
        targets={"head/head-round": .4, "ears/*-ear-wing-incr": .4, "mouth/mouth-angles-up": .4},
        skin=("young_caucasian_male", "#8a5836"), hair=("short01", "#130e0b"), brows="eyebrow001", stubble=0,
        custom=["cap_blue"], wear=[("male_casualsuit04", dict(top=plain("#1d4fa3"), bottom=plain("#1a2f63"), print="jersey_dragons10.png")), ("shoes05", {})]),
    "zoya": dict(
        about="Fast bowler. State trials next month.", stature=1.69, macro=macro(0, .46, .68, .42, .6, cup=.4),
        targets={"head/head-oval": .4, "cheek/*-cheek-bones-incr": .45, "chin/chin-prominent-incr": .2, "nose/nose-scale-vert-incr": .2},
        skin=("young_caucasian_female", "#9c6740"), hair=("braid01", "#120c0a"), brows="eyebrow004", lips="#87443a",
        wear=[("female_casualsuit01", dict(top=plain("#1d4fa3"), bottom=plain("#1a2f63"), print="jersey_dragons7.png")), ("shoes05", {})]),
    "shinde": dict(
        about="Traffic havaldar. The whistle is an extension of the man.", stature=1.74, macro=macro(1, .64, .55, .66, .55, .4),
        targets={"stomach/stomach-pregnant-incr": .3, "head/head-square": .4, "head/head-fat-incr": .25, "nose/nose-scale-horiz-incr": .4},
        skin=("middleage_caucasian_male", "#80522f"), hair=("short04", "#1b1613"), brows="eyebrow009", stubble=.15,
        moustache=dict(color="#15100e", width=1.6, thick=.009), custom=["police_cap", "belt", "wristwatch"],
        wear=[("male_casualsuit03", dict(top=plain("#e9e7e0"), bottom=plain("#b19a6b"), sleeve=.44)), ("shoes01", dict(tint="#3a2015"))]),
    "raju": dict(
        about="Chaiwala. Cutting chai, full gossip.", stature=1.67, macro=macro(1, .54, .5, .40, .45),
        targets={"head/head-triangular": .3, "nose/nose-point-up": .3, "mouth/mouth-scale-horiz-incr": .4, "mouth/mouth-angles-up": .5},
        skin=("young_caucasian_male", "#7d4e30"), hair=("short01", "#14100d"), brows="eyebrow001", stubble=.5,
        moustache=dict(color="#17120f", width=1.1, thick=.003), custom=["lungi", "chappals", "gamcha"],
        wear=[("male_casualsuit04", dict(top=plain("#e4dfd0"), bottom="drop"))]),
    # ---- supporting people: never playable, always themselves
    "meera": dict(
        about="Pharmacy student. Lives across the line, takes the 169.", stature=1.60, macro=macro(0, .45, .42, .44, .48, cup=.45),
        targets={"head/head-oval": .5, "nose/nose-point-down": .25, "eyes/*-eye-scale-incr": .35, "chin/chin-jaw-drop-decr": .3, "cheek/*-cheek-volume-incr": .3},
        skin=("young_caucasian_female", "#8a5a38"), hair=("braid01", "#100b09"), brows="eyebrow008", lips="#7d3c34",
        wear=[("female_casualsuit01", dict(top=plain("#c98a1f"), bottom=plain("#3a2a3f"))), ("shoes06", {})]),
    "kadam": dict(
        about="Bus controller. Nineteen years in the booth.", stature=1.59, macro=macro(0, .62, .45, .62, .45, .4, cup=.6),
        targets={"head/head-square": .35, "nose/nose-scale-horiz-incr": .25, "head/head-fat-incr": .2},
        skin=("middleage_caucasian_female", "#80522f"), hair=("rehmanpolanski_hair_bun_brown", "#1a1411"), brows="eyebrow009", lips="#7a3a30",
        glasses=("spamrakuen_tbm_glasses_frames_01", "#2a1a10"), custom=["saree"], saree=dict(cloth=saree("#9c8452", "#5e2a22", "#c9a86a", "#5e2a22", booti=False), blouse=plain("#8a7346")), jewels=True),
    "bhau": dict(
        about="Coach of the Wadi Kabaddi Mandal. Retired raider, unretired voice.", stature=1.72, macro=macro(1, .66, .80, .62, .5, .4),
        targets={"head/head-square": .5, "nose/nose-hump-incr": .45, "ears/*-ear-scale-incr": .5, "neck/neck-scale-horiz-incr": .4},
        skin=("middleage_caucasian_male", "#6f4327"), hair=("short04", "#6a6560"), brows="eyebrow009", stubble=.3,
        moustache=dict(color="#4a4642", width=1.7, thick=.010), custom=["wristwatch"],
        wear=[("male_casualsuit04", dict(top=plain("#e0651c"), bottom=plain("#22262e"))), ("shoes05", {})]),
    "bystander": dict(
        about="A man at a bus stop. He has no name in this story because it is not about him.", stature=1.74, macro=macro(1, .55, .5, .55, .55),
        targets={"head/head-rectangular": .4, "nose/nose-scale-vert-incr": .3, "chin/chin-width-incr": .3},
        skin=("young_caucasian_male", "#8d5c3a"), hair=("short03", "#17110e"), brows="eyebrow009", stubble=.6,
        wear=[("male_casualsuit05", dict(top=None, bottom=None, tint_top="#4b4f55", inner=plain("#8f8f8a"))), ("shoes03", {})]),
    # ---- the street: eight strangers, so nobody with a name is ever in two places
    "x_student": dict(about="Passer-by.", stature=1.71, macro=macro(1, .46, .45, .38, .5), targets={"head/head-triangular": .4, "nose/nose-scale-vert-incr": .3, "ears/*-ear-wing-incr": .3},
        skin=("young_caucasian_male", "#7a4c30"), hair=("culturalibre_hair_02", "#14100d"), brows="eyebrow012", stubble=.1, wear=[("male_casualsuit04", dict(top=plain("#7d2f3a"), bottom=plain("#2c3340"))), ("shoes05", {})]),
    "x_clerk": dict(about="Passer-by.", stature=1.68, macro=macro(1, .60, .45, .58, .45), targets={"head/head-round": .4, "stomach/stomach-pregnant-incr": .2, "nose/nose-scale-horiz-incr": .3},
        skin=("middleage_caucasian_male", "#8a5a3b"), hair=("short01", "#1c1714"), brows="eyebrow009", stubble=.1, moustache=dict(color="#1a1411", width=1.2, thick=.005), wear=[("male_casualsuit03", dict(top=plain("#b9c7a8"), bottom=plain("#3a3430"))), ("shoes03", {})]),
    "x_elder": dict(about="Passer-by.", stature=1.64, macro=macro(1, .86, .35, .42, .42), targets={"head/head-age-incr": .3, "nose/nose-hump-incr": .3, "cheek/*-cheek-volume-decr": .4},
        skin=("middleage_caucasian_male", "#7e5033"), hair=("short04", "#b8b3aa"), brows="eyebrow010", brow_color="#8d877e", stubble=.2, glasses=("spamrakuen_tbm_glasses_frames_01", "#2a2018"), custom=["chappals"], wear=[("male_casualsuit03", dict(top=plain("#f0ece0"), bottom=plain("#d8d2c2")))]),
    "x_worker": dict(about="Passer-by.", stature=1.66, macro=macro(1, .56, .68, .42, .45), targets={"head/head-rectangular": .3, "cheek/*-cheek-bones-incr": .4},
        skin=("young_caucasian_male", "#5f3a24"), hair=("short03", "#120e0c"), brows="eyebrow001", stubble=.7, custom=["chappals", "gamcha"], wear=[("male_casualsuit04", dict(top=plain("#3f6ea3"), bottom=plain("#5a5347")))]),
    "x_girl": dict(about="Passer-by.", stature=1.60, macro=macro(0, .45, .42, .40, .48, cup=.42), targets={"head/head-round": .3, "nose/nose-point-up": .25, "eyes/*-eye-scale-incr": .3},
        skin=("young_caucasian_female", "#9a6a46"), hair=("long01", "#1a110c"), brows="eyebrow001", lips="#8a4238", wear=[("female_casualsuit01", dict(top=plain("#2f7d6b"), bottom=plain("#e4ddca"))), ("shoes06", {})]),
    "x_aunty": dict(about="Passer-by.", stature=1.55, macro=macro(0, .68, .35, .64, .42, .4, cup=.6), targets={"head/head-oval": .4, "nose/nose-hump-incr": .2, "neck/neck-double-incr": .2},
        skin=("middleage_caucasian_female", "#7c4d31"), hair=("rehmanpolanski_hair_bun_brown", "#2a2320"), brows="eyebrow010", lips="#7a342e", custom=["saree"], saree=dict(cloth=saree("#b5402f", "#1f4a3a", "#e0b04a", "#f2d9a0"), blouse=plain("#1f4a3a")), jewels=True),
    "x_nurse": dict(about="Passer-by.", stature=1.58, macro=macro(0, .55, .42, .50, .45, cup=.5), targets={"head/head-oval": .3, "chin/chin-triangle": .3},
        skin=("middleage_caucasian_female", "#93603f"), hair=("rehmanpolanski_hair_bun_brown", "#120d0a"), brows="eyebrow004", lips="#8a3f38", custom=["saree"], saree=dict(cloth=saree("#c9d6e6", "#3a5f8a", "#e8eef4", "#3a5f8a", booti=False), blouse=plain("#3a5f8a"))),
    "x_boy": dict(about="Passer-by.", stature=1.44, macro=macro(1, .32, .45, .38, .5), targets={"head/head-oval": .4, "mouth/mouth-angles-up": .3},
        skin=("young_caucasian_male", "#70452b"), hair=("short03", "#130e0b"), brows="eyebrow012", stubble=0, wear=[("male_casualsuit04", dict(top=plain("#d7a328"), bottom=plain("#4a3a2c"))), ("shoes05", {})]),
}


# ------------------------------------------------------------------ assembly


def asset(kind, name):
    d = os.path.join(MH, kind, name)
    f = [x for x in os.listdir(d) if x.endswith(".mhclo")][0]
    return os.path.join(d, f)


def tex_of(kind, name, key="diffuse"):
    d = os.path.join(MH, kind, name)
    for m in (x for x in sorted(os.listdir(d)) if x.endswith(".mhmat")):
        for line in open(os.path.join(d, m), errors="ignore"):
            if line.strip().startswith(key + "Texture ") or line.strip().startswith(key + "mapTexture "):
                p = os.path.join(d, line.strip().split(None, 1)[1])
                if os.path.exists(p):
                    return p
    return None


class Person:
    def __init__(self, name):
        self.name, self.s = name, CAST[name]
        self.out = os.path.join(HERE, name)
        os.makedirs(self.out, exist_ok=True)
        self.objs, self.hide = [], []

    def tex(self, a, label, ext="jpg", data=False):
        return save(a, os.path.join(self.out, f"{label}.{ext}"), data)

    def fabric(self, name, a, rough=.85):
        return material("cloth_" + name, self.tex(a, name), rough=rough)

    def wearable(self, kind, name, atype):
        return H.HumanService.add_mhclo_asset(asset(kind, name), self.b, asset_type=atype, subdiv_levels=0, material_type="GAMEENGINE")

    # ---------------- build

    def build(self):
        s = self.s
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o, do_unlink=True)
        bpy.data.orphans_purge(do_recursive=True)
        random.seed(self.name)
        self.b = b = H.HumanService.create_human(macro_detail_dict=s["macro"])
        tg = dict(sides(DESI))
        tg.update(sides({k: v for k, v in s["targets"].items() if "/" in k}))
        for k, v in tg.items():
            H.TargetService.load_target(b, os.path.join(H.TARGETS, k + ".target.gz"), weight=v)
        lo = min((b.matrix_world @ v.co).z for v in b.data.vertices)
        self.rig0 = H.HumanService.add_builtin_rig(b, "game_engine")
        bits = {}
        for kind, n, t in (("eyes", "high-poly", "Eyes"), ("eyebrows", s["brows"], "Eyebrows"), ("eyelashes", "eyelashes01", "Eyelashes"),
                           ("hair", s["hair"][0], "Hair")):
            bits[kind] = self.wearable(kind, n, t)
        worn = [(n, o, self.wearable("clothes", n, "Clothes")) for n, o in s.get("wear", [])]
        if "glasses" in s:
            bits["glasses"] = self.wearable("clothes", s["glasses"][0], "Clothes")
        H.TargetService.bake_targets(b)
        self.B = B = Body(b, self.rig0)
        self.L = H.face_landmarks(B)
        self.deleted = set()
        for g, ids in B.grp.items():
            if g.startswith("Delete."):
                self.deleted |= ids
        for n, opt, ob in worn:
            self.dress(n, opt, ob)
        for n, _, ob in worn:  # socks must not push through a narrow trouser leg
            if n.startswith("shoes"):
                hems = [min((o.matrix_world @ v.co).z for v in o.data.vertices) for m, _, o in worn if m.startswith(SUITS)]
                if hems:
                    cut(ob, {p.index for p in ob.data.polygons if (ob.matrix_world @ p.center).z > hems[0] + .025})
        for fn in s.get("custom", []):
            getattr(self, "c_" + (fn if hasattr(self, "c_" + fn) else fn.split("_")[0]))()
        if "moustache" in s:
            m = dict(s["moustache"])
            img = H.hair_strip_texture(os.path.join(self.out, "moustache.png"), m.pop("color"))
            self.objs.append(H.moustache(B, self.L, "hair_moustache", material("hair_moustache", img, rough=.55, alpha=True), **m))
        if s.get("jewels"):
            self.c_jewels()
        self.hair(bits)
        self.skin()
        self.finish(bits)

    def dress(self, n, opt, ob):
        B, me = self.B, ob.data
        dpath, npath = tex_of("clothes", n), tex_of("clothes", n, "normal")
        if n.startswith("shoes"):
            a = H.load(dpath, 1024)[..., :3]
            if "tint" in opt:
                lum = a.mean(2, keepdims=True)
                a = lum / max(.05, lum.mean()) * srgb(opt["tint"])
            mat = material("cloth_" + n, self.tex(a, n), rough=.55, normal=self.tex(H.load(npath, 512), n + "_n", "png", True) if npath else None)
        else:
            a = H.load(dpath, 2048)[..., :3]
            aop = dpath.replace("_diffuse", "_ao")
            ao = H.load(aop, 2048)[..., :1] if os.path.exists(aop) else np.ones((2048, 2048, 1), np.float32)
            ao = .35 + .65 * np.where(ao < .03, 1, ao)
            legset = trouser_faces(ob, B)
            uv = me.uv_layers[0].data
            tri = [np.array([uv[k].uv[:] for k in (p.loop_indices[0], p.loop_indices[a], p.loop_indices[a + 1])], np.float32)
                   for p in me.polygons if p.index in legset for a in range(1, len(p.vertices) - 1)]
            legs = H.blur(H.raster((2048, 2048), tri, [(1, 1, 1)] * len(tri)), 3)[..., None] > .01
            top, bottom = opt.get("top"), opt.get("bottom")
            if isinstance(top, np.ndarray):
                a = np.where(legs, a, np.tile(top, (2, 2, 1)) * ao)
            if "tint_top" in opt:  # recolour the jacket shell, keep its stitching
                sat = a.max(2, keepdims=True) - a.min(2, keepdims=True)
                lum = a.mean(2, keepdims=True)
                shell = ~legs & (sat < .10) & (lum > .10)
                striped = ~legs & ~shell
                a = np.where(shell, lum / .30 * srgb(opt["tint_top"]), a)
                if "inner" in opt:
                    a = np.where(striped & (H.blur((sat[..., 0] > .12).astype(np.float32), 8)[..., None] > .05), np.tile(opt["inner"], (2, 2, 1)), a)
            if isinstance(bottom, np.ndarray):
                a = np.where(legs, np.tile(bottom, (2, 2, 1)) * ao, a)
            if "print" in opt:
                p = H.load(os.path.join(HERE, "prints", opt["print"]), 448)
                cx, cy, turn = {"male_casualsuit04": (.558, .815, 0), "female_casualsuit01": (.775, .757, 1)}[n]
                p = np.rot90(p, turn) if turn else p
                x, y = int(cx * 2048) - 224 + 4, int(cy * 2048) - 224
                box = a[y:y + 448, x:x + 448]
                al = p[..., 3:4] * (.82 + .18 * H._rng.random((448, 448, 1), dtype=np.float32))
                a[y:y + 448, x:x + 448] = box * (1 - al) + p[..., :3] * al
            a = np.clip(a[::1], 0, 1)
            img = self.tex(a, n)
            nm = self.tex(H.load(npath, 1024), n + "_n", "png", True) if npath else None
            mat = material("cloth_" + n, img, rough=.88, normal=nm)
        me.materials.clear()
        me.materials.append(mat)
        drop = set()
        gone = [k for k in ("top", "bottom") if isinstance(opt.get(k), str)]  # garment halves to cut away
        if gone:
            drop = {p.index for p in me.polygons if ("bottom" if p.index in legset else "top") in gone}
        if "sleeve" in opt:
            for p in me.polygons:
                c = ob.matrix_world @ p.center
                on_arm = sum(w for b, w in B.weights_at(c).items() if b.startswith(("upperarm", "lowerarm", "hand")))
                if on_arm > .5 and H.arm_fraction(B, c) > opt["sleeve"]:
                    drop.add(p.index)
            self.deleted -= {i for i in B.idx if B.arm[i] > .5 and H.arm_fraction(B, Vector(B.co[i])) > opt["sleeve"] - .05}
        if drop:
            cut(ob, drop)
            hip = B.j["pelvis"][0].z
            if "top" in gone:
                self.deleted -= {i for i in B.idx if B.co[i][2] > hip + .06}
            if "bottom" in gone:
                self.deleted -= {i for i in B.idx if B.co[i][2] < hip - .02 and B.arm[i] < .3}
        self.objs.append(ob)

    # ---------------- custom garments

    def torso_top(self, name, mat, hem, sleeve, neck=.105, scoop=.0, offset=.008, loose=0.0, uv_scale=1.0, smooth=3):
        B = self.B
        nk = B.j["neck_01"][0]

        def keep(p, f):
            if f > sleeve:
                return False
            if f == 0 and p.z < hem:
                return False
            q = p - nk
            r = math.hypot(q.x, q.y * .9)
            front = max(0, -q.y)
            return not (r < neck and q.z > -.045 - scoop * (front > .02)) and q.z < .035
        ob = H.from_tights(B, "cloth_" + name, mat, keep, offset, smooth, uv_scale, loose)
        lo = sleeve - .10
        self.deleted |= {i for i in B.idx if (B.arm[i] > .5 and H.arm_fraction(B, Vector(B.co[i])) < lo and H.arm_fraction(B, Vector(B.co[i])) > .02)}
        self.deleted |= {i for i in B.idx if B.arm[i] <= .5 and hem + .03 < B.co[i][2] < nk.z - .09 - scoop and B.head[i] < .1}
        self.objs.append(ob)
        return ob

    def below(self, z):
        B = self.B
        ankle = B.j["foot_l"][0].z + .05
        self.deleted |= {i for i in B.idx if ankle < B.co[i][2] < z and B.arm[i] < .3}

    def c_saree(self):
        B, sp = self.B, self.s["saree"]
        chest = B.j["spine_03"][0].z
        waist = B.j["spine_01"][0].z + .055
        cloth = self.fabric("saree", sp["cloth"], .62)
        blouse = self.torso_top("blouse", self.fabric("blouse", sp["blouse"]), chest - .055, .40, neck=.10, scoop=.035, offset=.006)
        low = H.skirt(B, "cloth_saree_skirt", cloth, waist, .018, ease=.012, flare=.045, folds=7, fold_amp=.010, pleats=44, uv_h=1.0, n=176, nz=36)
        self.below(waist - .03)
        self.objs.append(low)
        bvh = H.dressed_bvh(B, blouse, low)
        sh = B.j["upperarm_l"][0]
        nk = B.j["neck_01"][0]
        f = lambda x, z: bvh.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))[0] or Vector((x, -.1, z))
        k = lambda x, z: bvh.ray_cast(Vector((x, 1, z)), Vector((0, -1, 0)))[0] or Vector((x, .1, z))
        side = lambda z: Vector((-B.hull(z)[1][32] - .015, B.centre_y(z), z))
        top = max(sh.z, nk.z - .02) + .045
        bust = chest + .07
        inner, outer = sh.x * .50, sh.x * .92
        lower = [side(waist - .05) + Vector((0, .03, 0)), f(-.10, waist - .04), f(.02, waist + .02), f(.12, waist + .12), f(outer * .98, bust + .02),
                 Vector((outer, sh.y - .03, top - .02)), Vector((outer, sh.y + .045, top - .03)), k(outer * .95, bust), k(.16, waist + .06),
                 k(.17, waist - .16) + Vector((0, .02, 0)), k(.17, waist - .42) + Vector((0, .05, 0))]
        upper = [side(waist + .10) + Vector((0, .03, 0)), f(-.115, waist + .13), f(-.06, bust + .015), f(.02, bust + .075), f(inner * .95, nk.z - .075),
                 Vector((inner, sh.y - .03, top)), Vector((inner, sh.y + .045, top - .005)), k(inner * .8, bust + .02), k(-.02, waist + .08),
                 k(-.05, waist - .16) + Vector((0, .02, 0)), k(-.05, waist - .42) + Vector((0, .05, 0))]
        pallu = H.drape(B, "cloth_pallu", cloth, lower, upper, gap=.014, nu=17, nv=76, pleat=.005, skin_bvh=bvh,
                        uv=lambda u, v, L: ((v * L) / .9, (u * .55 if v < .93 else (1 - v) / .07 * .16)))
        self.objs.append(pallu)
        self.over = H.dressed_bvh(B, blouse, low, pallu)

    def c_kurti(self):
        c = stripes("#c9552b", [(128, 3, "#f0c25a", False, .6)])
        yy, xx = np.mgrid[0:1024, 0:1024]
        dots = (np.hypot((xx % 64) - 32, (yy % 64) - 32) < 5)[..., None]
        self.kurta(np.where(dots, srgb("#f3dfb0"), plain("#b8472a")), knee=.16, sleeve=.62, trim="#f0c25a")
        B, sh = self.B, self.B.j["upperarm_l"][0]
        bvh = H.dressed_bvh(B, *self.objs[-2:])
        f = lambda x, z: bvh.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))[0] or Vector((x, -.14, z))
        k = lambda x, z: bvh.ray_cast(Vector((x, 1, z)), Vector((0, -1, 0)))[0] or Vector((x, .14, z))
        hip, top = B.j["pelvis"][0].z, sh.z + .045
        a, o = sh.x * .42, sh.x * .86
        path = lambda x, xt: [f(x, hip - .12) + Vector((0, -.015, 0)), f(x, hip + .12), f(x * .95, sh.z - .18), f(xt, sh.z - .05), Vector((xt, sh.y, top)),
                              k(xt, sh.z - .06), k(x, sh.z - .25), k(x, hip + .05) + Vector((0, .01, 0)), k(x, hip - .2) + Vector((0, .02, 0))]
        cloth = self.fabric("dupatta", saree("#1f6f78", "#f0c25a", "#fff2cf", "#b8472a", booti=False), .7)
        self.objs.append(H.drape(B, "cloth_dupatta", cloth, path(.04, a), path(.16, o), gap=.013, nu=13, nv=56, pleat=.007, skin_bvh=bvh,
                                 uv=lambda u, v, L: (v * L / .9, u * .4 if v > .06 and v < .94 else .05)))

    def c_kurta(self):
        self.kurta(plain("#efece2"), knee=.02, sleeve=.93, trim=None)

    def kurta(self, cloth, knee, sleeve, trim):
        """Yoke and sleeves from the dressing layer, body as one hanging tube from the armpits down."""
        B = self.B
        mat = self.fabric("kurta", cloth)
        pit = B.j["spine_03"][0].z + .055
        top = self.torso_top("kurta_top", mat, pit - .05, sleeve, neck=.088, scoop=.03, offset=.011, loose=.004, smooth=5)
        bvh = H.BVHTree.FromPolygons([v.co.copy() for v in top.data.vertices], [tuple(p.vertices) for p in top.data.polygons])
        n = 128
        ctr = Vector((0, B.centre_y(pit), pit))
        r = []
        for i in range(n):
            a = TAU * i / n
            d = Vector((math.cos(a), math.sin(a), 0))
            hit = bvh.ray_cast(ctr, d)
            r.append(hit[3] + .0015 if hit[0] else np.nan)
        r = np.array(r, float)
        ok = ~np.isnan(r)
        r = np.interp(np.arange(n), np.arange(n)[ok], r[ok], period=n)
        hem = B.j["calf_l"][0].z + knee
        self.below(pit - .04)
        self.deleted -= {i for i in B.idx if B.co[i][2] < hem + .05}
        self.deleted |= {i for g, ids in B.grp.items() if g.startswith("Delete.") for i in ids if B.co[i][2] < hem + .05}
        body = H.skirt(B, "cloth_kurta_body", mat, pit, hem, ease=.016, flare=.035, folds=6, fold_amp=.010, nz=32, n=n, top_radius=r, spine_top=True)
        self.objs += [body]

    def c_lungi(self):
        B = self.B
        cloth = stripes("#2f5f9a", [(256, 22, "#e8e2d0", True, .85), (256, 22, "#e8e2d0", False, .85), (256, 8, "#b23a30", True, .9), (256, 8, "#b23a30", False, .9)])
        z = B.j["pelvis"][0].z + .075
        self.objs.append(H.skirt(B, "cloth_lungi", self.fabric("lungi", cloth), z, .13, ease=.030, flare=.05, folds=5, fold_amp=.012, pleats=18, nz=30))
        self.below(z - .04)

    def c_gamcha(self):
        B = self.B
        cloth = stripes("#c23b2e", [(128, 10, "#f1e7c8", True, .9), (128, 10, "#f1e7c8", False, .5)])
        sh = B.j["upperarm_r"][0]
        bvh = H.dressed_bvh(B, *self.objs)
        f = lambda x, z: bvh.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))[0] or Vector((x, -.14, z))
        k = lambda x, z: bvh.ray_cast(Vector((x, 1, z)), Vector((0, -1, 0)))[0] or Vector((x, .14, z))
        p = lambda x, t: [f(x, sh.z - .34), f(x, sh.z - .2), f(x, sh.z - .06), Vector((x, sh.y, t)), k(x, sh.z - .08), k(x, sh.z - .24), k(x, sh.z - .36)]
        self.objs.append(H.drape(B, "cloth_gamcha", self.fabric("gamcha", cloth), p(sh.x * .42, sh.z + .06), p(sh.x * .86, sh.z + .04), gap=.012, nu=11, nv=40,
                                 pleat=.004, skin_bvh=bvh))

    def c_topi(self):
        self.objs.append(H.gandhi_topi(self.B, self.L, self.fabric("topi", plain("#f3f1ea", 512))))

    def c_cap(self):
        self.objs += H.cap(self.B, self.L, self.fabric("cap", plain("#173f86", 512)), material("cloth_visor", color="#122f66"))

    def c_police(self):
        self.objs += H.cap(self.B, self.L, self.fabric("cap", plain("#1d2438", 512)), material("cloth_visor", color="#0b0c10", rough=.2), peaked=True)

    def c_chappals(self):
        self.objs += H.chappals(self.B, material("cloth_sole", color="#4a2d1a", rough=.8), material("cloth_strap", color="#3a1f10", rough=.45))

    def c_belt(self):
        B = self.B
        z = B.j["pelvis"][0].z + .085
        bvh = H.dressed_bvh(B, *self.objs)
        ring = []
        for zz in (z - .018, z + .018):
            row = []
            for i in range(48):
                a = TAU * i / 48
                d = Vector((math.cos(a), math.sin(a), 0))
                hit = bvh.ray_cast(Vector((0, B.centre_y(z), zz)) + d * (B.hull(z, 48)[1][i] + .06), -d)
                row.append(hit[0] + d * .006 if hit[0] else Vector((0, 0, zz)) + d * .18)
            ring.append(row)
        self.objs.append(H.rings_object("cloth_belt", ring, material("cloth_belt", color="#2a160b", rough=.4), "pelvis", cap=False))
        p = ring[0][36].lerp(ring[1][36], .5)
        v = [p + Vector((x, y, zz)) for y in (-.006, .002) for x, zz in ((-.026, -.021), (.026, -.021), (.026, .021), (-.026, .021))]
        f = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
        self.objs.append(H.new_object("metal_buckle", v, f, [(.5, .5)] * 8, material("metal_buckle", color="#b9973f", rough=.3, metal=1), [{"pelvis": 1}] * 8))

    def c_wristwatch(self):
        b, w = H.bangles(self.B, "l", 3, .0045)
        self.objs.append(H.jewel("metal_watch", b, material("metal_watch", color="#a9a9a4", rough=.3, metal=1), w))

    def c_chain(self):
        bvh = H.dressed_bvh(self.B, *self.objs)
        t, _ = H.necklace(self.B, bvh, .13, .0022, .064)
        self.objs.append(H.jewel("metal_chain", [t], material("metal_chain", color="#c9c9c6", rough=.2, metal=1), [{"spine_03": .8, "neck_01": .2}]))

    def c_id(self):
        B = self.B
        bvh = H.dressed_bvh(B, *self.objs)
        t, _ = H.necklace(B, bvh, .30, .0028, .066)
        self.objs.append(H.jewel("cloth_lanyard", [t], material("cloth_lanyard", color="#b3261e", rough=.7), [{"spine_03": 1}]))
        z = B.j["neck_01"][0].z - .335
        hit = bvh.ray_cast(Vector((0, -1, z)), Vector((0, 1, 0)))[0]
        v = [hit + Vector((x, y - .008, zz)) for y in (-.0015, .0015) for x, zz in ((-.029, -.044), (.029, -.044), (.029, .044), (-.029, .044))]
        f = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
        a = np.ones((128, 96, 3), np.float32) * srgb("#f4f4f0")
        a[96:], a[40:84, 30:66], a[14:20, 14:82], a[26:30, 22:74] = srgb("#1d5fa8"), srgb("#8a6a52"), srgb("#333333"), srgb("#777777")
        uv = {(0, 0): (0, 0), (0, 1): (1, 0), (0, 2): (1, 1), (0, 3): (0, 1)}
        uvs = {(fi, i): uv.get((fi, i), (.5, .05)) for fi, q in enumerate(f) for i in q}
        self.objs.append(H.new_object("cloth_idcard", v, f, uvs, self.fabric("idcard", a, .3), [{"spine_02": 1}] * 8))

    def c_pocket(self):
        B = self.B
        bvh = H.dressed_bvh(B, *self.objs)
        z = B.j["spine_03"][0].z + .075
        parts = []
        for x in (.085, .098):
            h = bvh.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))[0] + Vector((0, -.003, 0))
            parts.append(H.tube([h - Vector((0, 0, .02)), h + Vector((0, 0, .022))], .0035, 6))
        self.objs.append(H.jewel("metal_pens", parts, material("metal_pens", color="#1c3f8a", rough=.3), [{"spine_03": 1}] * 2))

    def c_jewels(self):
        B, L = self.B, self.L
        gold = material("metal_gold", color="#d8a13a", rough=.28, metal=1)
        parts, weights = [], []
        for s in "lr":
            b, w = H.bangles(B, s, 6)
            parts += b
            weights += w
            x = L["ear_x"] * .965 * (1 if s == "l" else -1)
            lobe = Vector((x, L["ear_y"], L["lobe"] + .004))
            for r, dz in ((.0042, 0), (.0058, -.009), (.0030, -.0155)):  # jhumka
                parts.append(H.tube([lobe + Vector((0, 0, dz + r * .8)), lobe + Vector((0, 0, dz)), lobe + Vector((0, 0, dz - r * .5))], [r * .5, r, r * .55], 8))
                weights.append({"head": 1})
        t, pts = H.necklace(B, getattr(self, "over", B.bvh), .085, .0016, .060)
        parts.append(t)
        weights.append({"spine_03": .7, "neck_01": .3})
        p, nrm = B.front(L["nose"].x + .0125, L["nose"].z - .001)  # nath stud
        parts.append(H.tube([p + nrm * .0005, p + nrm * .0022, p + nrm * .003], [.0016, .0022, .001], 7))
        weights.append({"head": 1})
        self.objs.append(H.jewel("metal_gold", parts, gold, weights))
        z = L["eye_z"] + .030
        vs = []
        for i in range(17):
            a = TAU * i / 16
            rad = 0 if i == 16 else .0046
            q, nn = B.front(math.cos(a) * rad, z + math.sin(a) * rad)
            vs.append(q + nn * .0007)
        self.objs.append(H.new_object("cloth_bindi", vs, [(i, (i + 1) % 16, 16) for i in range(16)], [(.5, .5)] * 17,
                                      material("cloth_bindi", color="#8f0f18", rough=.5), [{"head": 1}] * 17))

    # ---------------- hair, skin, export

    def hair(self, bits):
        s = self.s
        path = tex_of("hair", s["hair"][0])
        a = H.load(path, 1024)
        lum = a[..., :3].mean(2, keepdims=True)
        m = lum[a[..., 3] > .5].mean()
        c = srgb(s["hair"][1])
        a[..., :3] = np.clip(c * (.35 + .75 * np.minimum(lum / m, 1.7) ** 1.25), 0, 1)
        hn = H.normal_from_height(lum[..., 0] - H.blur(lum[..., 0], 6), 5)
        fit(bits["hair"], material("hair_main", self.tex(a, "hair", "png"), rough=.60, alpha=True, normal=self.tex(hn, "hair_n", "png", True)))
        if any(x in s.get("custom", []) for x in ("topi", "cap_blue", "police_cap")):  # tuck hair under headwear
            z = self.L["eye_z"] + .062
            ob = bits["hair"]
            cy = self.L["ear_y"]
            cut(ob, {p.index for p in ob.data.polygons if (ob.matrix_world @ p.center).z > z - ((ob.matrix_world @ p.center).y - cy) * .25})
        a = H.load(tex_of("eyebrows", s["brows"]), 512)
        a[..., :3] = srgb(s.get("brow_color", "#17100c"))
        a[..., 3] = np.clip(a[..., 3] * 1.1, 0, 1)
        fit(bits["eyebrows"], material("hair_brows", self.tex(a, "brows", "png"), rough=.7, alpha=True))
        for v in bits["eyebrows"].data.vertices:  # cards must clear the brow ridge
            v.co = self.B.push(v.co, .0016)
        a = H.load(tex_of("eyelashes", "eyelashes01"), 512)
        a[..., :3] = srgb("#0e0a08")
        fit(bits["eyelashes"], material("hair_lashes", self.tex(a, "lashes", "png"), rough=.7, alpha=True))
        a = H.load(os.path.join(MH, "eyes/materials/brown_eye.png"), 512)
        iris = (a[..., 0] - a[..., 2] > .10)[..., None]
        a[..., :3] = np.where(iris, a[..., :3] * .62, a[..., :3] * np.array([.93, .90, .86], np.float32))
        fit(bits["eyes"], material("eye_main", self.tex(a, "eye", "png"), rough=.06, alpha=True))
        if "glasses" in bits:
            g = bits["glasses"]
            dark = s.get("sunglasses")
            fit(g, material("cloth_glasses", color=s["glasses"][1], rough=.18 if dark else .35))

    def skin(self):
        s, B, L, N = self.s, self.B, self.L, 2048
        kind, tone = s["skin"]
        a = H.load(tex_of("skins", kind), N)[..., :3]
        me = self.b.data
        uv = np.empty(len(me.loops) * 2, np.float32)
        me.uv_layers[0].data.foreach_get("uv", uv)
        uv = uv.reshape(-1, 2)
        head, hv, kept = [], [], []
        for p in me.polygons:
            vs = list(p.vertices)
            if not all(i in B.body for i in vs):
                continue
            q = uv[list(p.loop_indices)]
            tri = [(0, 1, 2)] + ([(0, 2, 3)] if len(vs) == 4 else [])
            if not any(i in self.deleted for i in vs):
                kept += [(q[list(t)], (1, 1, 1)) for t in tri]
            if B.head[vs[0]] > .5 or B.co[vs[0]][2] > L["lip_bot"] - .09:
                for t in tri:
                    head.append(q[list(t)])
                    hv.append([vs[k] for k in t])

        def mask(fn):
            val = {i: fn(Vector(B.co[i]), i) for f in hv for i in f}
            m = H.raster((N, N), head, [[val[i] for i in f] for f in hv])
            return H.blur(m, 5)[..., None]
        # reference tone measured on the actual forehead texels
        fore = mask(lambda p, i: float(abs(p.x) < .035 and L["eye_z"] + .02 < p.z < L["eye_z"] + .05 and p.y < L["ear_y"] - .04))[..., 0] > .5
        ref = np.median(a[fore], 0)
        lum = a.mean(2)
        tone = srgb(tone) * .86 + srgb(tone).mean() * .14  # source tones read orange under a warm sun
        a = tone * np.clip(a / ref, 0, 1.6) ** np.array([1.0, 1.02, 1.02], np.float32)
        jaw = lambda p, i: 0 if i in B.grp["lips"] else (
            H.smoothstep(L["nose"].z - .004, L["lip_top"] + .002, p.z) if abs(p.x) < L["lip_w"] * 1.25 and p.y < L["ear_y"] - .05 else
            H.smoothstep(L["lip_top"] + .020, L["lip_bot"] + .002, p.z - (p.y - L["nose"].y) * .28)) * H.smoothstep(L["lip_bot"] - .095, L["lip_bot"] - .055, p.z) * float(p.y < L["ear_y"] + .004)
        rng = np.random.default_rng(5)
        if s.get("stubble"):
            grain = rng.random((N, N), dtype=np.float32)
            grain = np.clip(H.blur(grain, 1) * 2 + grain * .6 - .75, 0, 1)[..., None]
            k = mask(jaw) * s["stubble"]
            a = a * (1 - k * (.35 + .5 * grain)) + srgb("#1a1310") * k * (.35 + .5 * grain) * .6
        scalp = mask(lambda p, i: float(i in B.grp["scalp"]))
        a = a * (1 - .62 * scalp) + srgb(s["hair"][1]) * .62 * scalp
        if s.get("lips"):
            lp = mask(lambda p, i: float(i in B.grp["lips"]))
            a = a * (1 - .55 * lp) + srgb(s["lips"]) * .55 * lp * (.6 + .6 * lum[..., None])
        # kohl / natural lid shadow
        lid = mask(lambda p, i: float(L["eye_r"] * .85 < math.hypot(abs(p.x) - L["eye_x"], (p.z - L["eye_z"]) * 1.7) < L["eye_r"] * 1.35 and p.y < L["ear_y"] - .04))
        a = a * (1 - lid * (.30 if s["macro"]["gender"] < .5 else .20))
        a = a * (1 + .05 * (H.blur(rng.random((N, N), dtype=np.float32), 4)[..., None] - .5))
        seen = H.blur(H.raster((N, N), [k for k, _ in kept], [v for _, v in kept]), 4)[..., None]
        a = np.where(seen > .01, a, tone)  # texels nobody can see stay blank
        hp = lum - H.blur(lum, 5)
        pores = H.blur(rng.random((N, N), dtype=np.float32), 1) - .5
        nrm = H.normal_from_height(hp * 2.2 + pores * .05, 2.2)
        nrm = np.where(seen > .01, nrm, np.array([.5, .5, 1], np.float32))
        n2 = nrm.reshape(N // 2, 2, N // 2, 2, 3).mean((1, 3))
        fit(self.b, material("skin_main", self.tex(np.clip(a, 0, 1), "skin"), rough=.52, normal=self.tex(n2, "skin_n", "png", True), nstrength=.7))

    def finish(self, bits):
        b, B = self.b, self.B
        units = os.path.join(H.TARGETS, "expression/units/caucasian")
        ex = {"blink": ("eye-left-closure", "eye-right-closure"), "talk": ("mouth-open",), "smile": ("mouth-corner-puller", "mouth-part-later")}
        body_ids = B.body - self.deleted
        for m in list(b.modifiers):
            b.modifiers.remove(m)
        b.shape_key_add(name="Basis")
        for label, files in ex.items():
            tmp = [H.TargetService.load_target(b, os.path.join(units, f + ".target.gz"), weight=1.0, name="tmp_" + f) for f in files]
            basis = np.empty(len(b.data.vertices) * 3, np.float32)
            b.data.shape_keys.key_blocks[0].data.foreach_get("co", basis)
            mix = basis.copy()
            for k in tmp:
                c = np.empty_like(basis)
                k.data.foreach_get("co", c)
                mix += c - basis
                b.shape_key_remove(k)
            nk = b.shape_key_add(name=label, from_mix=False)
            nk.data.foreach_set("co", mix)
            nk.value = 0
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(b.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.index not in body_ids], context="VERTS")
        bm.to_mesh(b.data)
        bm.free()
        groups = {"Body": [b, bits["eyes"], bits["eyebrows"], bits["eyelashes"]], "Hair": [bits["hair"]],
                  "Outfit": self.objs + ([bits["glasses"]] if "glasses" in bits else [])}
        rig0 = self.rig0
        allobs = [o for g in groups.values() for o in g]
        for o in allobs:
            m = o.matrix_world.copy()
            o.parent = None
            for md in list(o.modifiers):
                o.modifiers.remove(md)
            if o.data.shape_keys:
                o.matrix_world = m
            else:
                o.data.transform(m)
                o.matrix_world.identity()
        # stature and ground contact
        low = min(v.co.z for o in allobs for v in o.data.vertices)
        k = self.s["stature"] / (B.height - 0.0)
        J = {n: (h - Vector((0, 0, low))) * k for n, (h, _) in B.j.items()}
        J["Root"] = Vector((0, 0, 0))
        from mathutils import Matrix
        M = Matrix.Scale(k, 4) @ Matrix.Translation((0, 0, -low))
        bones = set(B.bones)
        for o in allobs:
            o.data.transform(M, shape_keys=True)
            for g in list(o.vertex_groups):
                if g.name not in bones:
                    o.vertex_groups.remove(g)
        bpy.data.objects.remove(rig0)
        rig = H.canonical_armature(J)
        for name, obs in groups.items():
            obs = [o for o in obs if len(o.data.polygons)]
            bpy.ops.object.select_all(action="DESELECT")
            for o in obs:
                for l in o.data.uv_layers:
                    if l == o.data.uv_layers[0]:
                        l.name = "UVMap"
                o.select_set(True)
            bpy.context.view_layer.objects.active = obs[0]
            if len(obs) > 1:
                bpy.ops.object.join()
            o = bpy.context.view_layer.objects.active
            o.name = o.data.name = name
            bpy.ops.object.vertex_group_limit_total(limit=4)
            bpy.ops.object.vertex_group_normalize_all(lock_active=False)
            o.parent = rig
            o.modifiers.new("Armature", "ARMATURE").object = rig
        for c in [o for o in bpy.data.objects if o.name not in ("Rig", "Body", "Hair", "Outfit")]:
            bpy.data.objects.remove(c, do_unlink=True)
        bpy.data.orphans_purge(do_recursive=True)
        self.tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == "MESH"}

    def export(self):
        dst = os.path.join(REPO, "game/characters", self.name)
        os.makedirs(dst, exist_ok=True)
        bpy.ops.object.select_all(action="SELECT")
        bpy.ops.export_scene.gltf(filepath=os.path.join(dst, self.name + ".glb"), export_format="GLB", use_selection=True, export_yup=True,
                                  export_animations=False, export_morph=True, export_morph_normal=False, export_skins=True, export_tangents=False,
                                  export_image_format="AUTO", export_influence_nb=4)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(self.out, self.name + ".blend"))


def trouser_faces(ob, B):
    """Faces of every connected part that reaches below the knee."""
    me = ob.data
    parent = list(range(len(me.vertices)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for e in me.edges:
        a, b = find(e.vertices[0]), find(e.vertices[1])
        parent[a] = b
    low = {}
    for v in me.vertices:
        k = find(v.index)
        low[k] = min(low.get(k, 9), (ob.matrix_world @ v.co).z)
    knee = B.j["calf_l"][0].z
    return {p.index for p in me.polygons if low[find(p.vertices[0])] < knee}


def fit(ob, mat):
    ob.data.materials.clear()
    ob.data.materials.append(mat)


def cut(ob, faces):
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in faces], context="FACES")
    bm.to_mesh(ob.data)
    bm.free()


def portrait(name, out):
    """Neutral studio render used for the review archive."""
    s = bpy.context.scene
    w = bpy.data.worlds.get("studio") or bpy.data.worlds.new("studio")
    s.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs[0].default_value, bg.inputs[1].default_value = (.62, .68, .75, 1), .55
    made = []
    for rot, e, col in (((.9, 0, .7), 3.2, (1, .93, .84)), ((1.1, 0, -1.3), 1.1, (.75, .85, 1)), ((-1.0, 0, 2.6), 2.0, (1, 1, 1))):
        l = bpy.data.lights.new("l", "SUN")
        l.energy, l.color, l.angle = e, col, .12
        o = bpy.data.objects.new("l", l)
        o.rotation_euler = rot
        s.collection.objects.link(o)
        made.append(o)
    cam = bpy.data.cameras.new("c")
    co = bpy.data.objects.new("c", cam)
    s.collection.objects.link(co)
    made.append(co)
    s.camera = co
    s.render.engine = "BLENDER_EEVEE"
    s.render.image_settings.file_format = "PNG"
    s.view_settings.view_transform = "AgX"
    h = CAST[name]["stature"]
    hd = bpy.data.objects["Rig"].data.bones["head"].head_local
    shots = {"front": ((0, -3.5, h * .55), (0, 0, h * .5), 60, 560, 900), "three": ((2.0, -2.9, h * .7), (0, 0, h * .5), 60, 560, 900),
             "back": ((-1.0, 3.4, h * .7), (0, 0, h * .5), 60, 560, 900), "face": ((.28, hd.y - .95, hd.z + .09), (0, hd.y - .02, hd.z + .075), 85, 800, 900)}
    for n, (p, at, mm, x, y) in shots.items():
        co.location = p
        co.rotation_euler = (Vector(at) - Vector(p)).to_track_quat("-Z", "Y").to_euler()
        cam.lens = mm
        s.render.resolution_x, s.render.resolution_y = x, y
        s.render.filepath = os.path.join(out, f"{name}_{n}.png")
        bpy.ops.render.render(write_still=True)
    for o in made:
        bpy.data.objects.remove(o)


if __name__ == "__main__":
    import traceback
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = os.path.join(HERE, "renders")
    for n in [a for a in args if a in CAST] or list(CAST):
        try:
            p = Person(n)
            p.build()
            p.export()
            portrait(n, out)
            print("CAST", n, p.tris)
        except Exception:
            print("FAILED", n)
            traceback.print_exc()

"""Retarget the CC0 Quaternius clips onto the shared rig. Blender -b -P retarget.py -- <ual1.glb> <ual2.glb>"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import humans as H

OUT = os.path.join(H.HERE, "../../game/characters/shared/humanoid_anims.glb")
# our clip name -> source clip
CLIPS = {
    "idle": "Idle_Loop", "walk": "Walk_Loop", "walk_formal": "Walk_Formal_Loop", "jog": "Jog_Fwd_Loop", "sprint": "Sprint_Loop",
    "jump_start": "Jump_Start", "jump_air": "Jump_Loop", "jump_land": "Jump_Land", "talk": "Idle_Talking_Loop", "interact": "Interact",
    "pickup": "PickUp_Table", "sit": "Sitting_Idle_Loop", "sit_talk": "Sitting_Talking_Loop", "sit_enter": "Sitting_Enter", "sit_exit": "Sitting_Exit",
    "drive": "Driving_Loop", "fix": "Fixing_Kneeling", "dance": "Dance_Loop", "push": "Push_Loop", "crouch": "Crouch_Idle_Loop",
    "phone": "Idle_TalkingPhone_Loop", "fold_arms": "Idle_FoldArms_Loop", "consume": "Consume", "throw": "OverhandThrow", "carry": "Walk_Carry_Loop",
    "yes": "Yes", "no": "Idle_No_Loop", "rail": "Idle_Rail_Loop", "call": "Idle_Rail_Call", "swing": "Sword_Regular_B", "swing_rec": "Sword_Regular_B_Rec",
    "swing_big": "Sword_Attack", "bat_idle": "Sword_Idle", "cheer": "Chest_Open", "slide": "Slide_Loop",
}
LIFT = {"neck_01": 4, "head": 9}
STANDING = {k: 5.5 for k in ("idle", "talk", "phone", "fold_arms", "no", "yes", "call", "consume", "interact", "cheer", "throw")}
UAL1 = {"pelvis": "DEF-hips", "spine_01": "DEF-spine.001", "spine_02": "DEF-spine.002", "spine_03": "DEF-spine.003", "neck_01": "DEF-neck", "head": "DEF-head"}
for s in "lr":
    S = s.upper()
    UAL1.update({f"clavicle_{s}": f"DEF-shoulder.{S}", f"upperarm_{s}": f"DEF-upper_arm.{S}", f"lowerarm_{s}": f"DEF-forearm.{S}", f"hand_{s}": f"DEF-hand.{S}",
                 f"thigh_{s}": f"DEF-thigh.{S}", f"calf_{s}": f"DEF-shin.{S}", f"foot_{s}": f"DEF-foot.{S}", f"ball_{s}": f"DEF-toe.{S}"})
    for f in ("index", "middle", "ring", "pinky"):
        UAL1.update({f"{f}_0{i}_{s}": f"DEF-f_{f}.0{i}.{S}" for i in (1, 2, 3)})
    UAL1.update({f"thumb_0{i}_{s}": f"DEF-thumb.0{i}.{S}" for i in (1, 2, 3)})

can = H.canonical()
names = list(can)
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
rig = H.canonical_armature({n: Vector(d["head"]) for n, d in can.items()})
rig.animation_data_create()
child = {"upperarm": "lowerarm", "lowerarm": "hand", "thigh": "calf", "calf": "foot", "clavicle": "upperarm", "hand": "middle_01"}
for f in ("index", "middle", "ring", "pinky", "thumb"):
    child.update({f"{f}_01": f"{f}_02", f"{f}_02": f"{f}_03"})


def direction(heads, n):
    stem, side = n[:-2], n[-2:]
    c = child.get(stem)
    return (heads[c + side] - heads[n]).normalized() if c and c + side in heads else None


done = []
for path in sys.argv[sys.argv.index("--") + 1:]:
    before = set(bpy.data.objects)
    acts = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=path)
    new = set(bpy.data.objects) - before
    src = next(o for o in new if o.type == "ARMATURE")
    fresh = {a.name.split(".")[0]: a for a in set(bpy.data.actions) - acts}
    m = UAL1 if "DEF-hips" in src.data.bones else {n: ("Head" if n == "head" else n) for n in names if n != "Root"}
    sh = {n: src.matrix_world @ src.data.bones[b].head_local for n, b in m.items()}
    th = {n: Vector(can[n]["head"]) for n in names}
    srest = {n: (src.matrix_world @ src.data.bones[b].matrix_local).to_quaternion() for n, b in m.items()}
    trest = {n: Matrix(can[n]["m"]).to_quaternion() for n in names}
    # A-pose -> source pose correction, carried down each limb
    corr = {}
    for n in names:
        if n == "Root":
            continue
        base = corr.get(can[n]["parent"], Quaternion()) if n.startswith(("upperarm", "lowerarm", "hand", "index", "middle", "ring", "pinky", "thumb")) else Quaternion()
        a, b = direction(th, n), direction(sh, n)
        corr[n] = (base @ a).rotation_difference(b) @ base if a and b and not n.startswith("clavicle") else base
    hip = th["pelvis"].z / sh["pelvis"].z
    for ours, theirs in CLIPS.items():
        act = fresh.get(theirs)
        if not act:
            continue
        src.animation_data_create()
        src.animation_data.action = act
        if hasattr(src.animation_data, "action_slot") and act.slots:
            src.animation_data.action_slot = act.slots[0]
        out = bpy.data.actions.new(ours)
        rig.animation_data.action = out
        f0, f1 = act.frame_range
        fps = bpy.context.scene.render.fps
        steps = max(1, round((f1 - f0) / fps * 30))
        prev = {}
        for k in range(steps + 1):
            t = f0 + (f1 - f0) * k / steps
            bpy.context.scene.frame_set(int(t), subframe=t - int(t))
            world = {}
            for n in names:
                pb = rig.pose.bones[n]
                if n == "Root":
                    world[n] = trest[n]
                    continue
                q = (src.matrix_world @ src.pose.bones[m[n]].matrix).to_quaternion()
                world[n] = q @ srest[n].inverted() @ corr[n] @ trest[n]
                if n in LIFT:  # the source mannequin looks at the floor
                    world[n] = Quaternion((1, 0, 0), math.radians(-LIFT[n])) @ world[n]
                if ours in STANDING and n[:-2] in ("thigh", "calf"):  # and stands like a goalkeeper
                    world[n] = Quaternion((0, 1, 0), math.radians(STANDING[ours] * (1 if n.endswith("_l") else -1))) @ world[n]
                p = can[n]["parent"]
                local_rest = trest[p].inverted() @ trest[n]
                lq = local_rest.inverted() @ (world[p].inverted() @ world[n])
                if n in prev and prev[n].dot(lq) < 0:
                    lq.negate()
                prev[n] = lq
                pb.rotation_mode = "QUATERNION"
                pb.rotation_quaternion = lq
                frame = k / 30 * fps + 1
                pb.keyframe_insert("rotation_quaternion", frame=frame)
                if n == "pelvis":
                    d = (src.matrix_world @ src.pose.bones[m[n]].head) - sh[n]
                    pb.location = trest[n].inverted() @ (d * hip)
                    pb.keyframe_insert("location", frame=frame)
        out.use_fake_user = True
        done.append(out)
    for o in new:
        bpy.data.objects.remove(o, do_unlink=True)
    for a in fresh.values():
        bpy.data.actions.remove(a)
rig.animation_data.action = None
for a in done:
    t = rig.animation_data.nla_tracks.new()
    t.name = a.name
    s = t.strips.new(a.name, 1, a)
    s.name = a.name
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.object.select_all(action="DESELECT")
rig.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_animations=True, export_animation_mode="NLA_TRACKS",
                          export_force_sampling=True, export_optimize_animation_size=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(H.HERE, "humanoid_anims.blend"))
print("RETARGETED", len(done), sorted(set(CLIPS) - {a.name for a in done}))

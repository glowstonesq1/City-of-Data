"""Scanned CC0 props, decimated and scaled for use in the street. Blender -b --factory-startup -P cc0_props.py"""
import os
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
SRC, OUT = os.path.join(HERE, "../cc0_models"), os.path.join(HERE, "../../game/props/cc0")
BUDGET = {"plastic_monobloc_chair_01": 2600, "old_tyre": 1200, "BarberShopChair_01": 3200, "utility_box_01": 2000, "utility_box_02": 2200, "trashbag": 1600, "wicker_basket_01": 3000, "wicker_basket_02": 3000}
os.makedirs(OUT, exist_ok=True)
for k in sorted(os.listdir(SRC)):
    f = os.path.join(SRC, k, k + ".gltf")
    if not os.path.exists(f):
        continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f)
    obs = [o for o in bpy.data.objects if o.type == "MESH"]
    obs.sort(key=lambda o: o.matrix_world.translation.length)
    if len(obs) > 1 and any(w in k for w in ("crate", "trash_can", "plant", "fern", "shrub", "aircon", "food", "basket")):
        base = obs[0].matrix_world.translation
        near = [o for o in obs if (o.matrix_world.translation - base).length < .12]  # packs lay variants side by side: keep one
        for o in obs:
            if o not in near:
                bpy.data.objects.remove(o, do_unlink=True)
        obs = near
    tris = sum(len(p.vertices) - 2 for o in obs for p in o.data.polygons)
    goal = BUDGET.get(k, 2000)
    lo = [min((o.matrix_world @ v.co)[i] for o in obs for v in o.data.vertices) for i in range(3)]
    hi = [max((o.matrix_world @ v.co)[i] for o in obs for v in o.data.vertices) for i in range(3)]
    for o in obs:
        bpy.context.view_layer.objects.active = o
        if tris > goal:
            m = o.modifiers.new("d", "DECIMATE")
            m.ratio = goal / tris
        o.parent = None
        o.matrix_world.translation -= __import__("mathutils").Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2])) if len(obs) else 0
    for im in bpy.data.images:
        if im.size[0] > 512:
            im.scale(512, 512)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, k + ".glb"), export_format="GLB", export_apply=True, export_animations=False, export_cameras=False, export_lights=False, export_image_format="JPEG")
    print("CC0", k, tris, "->", min(tris, goal), [round(b - a, 2) for a, b in zip(lo, hi)])

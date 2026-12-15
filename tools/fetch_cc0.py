#!/usr/bin/env python3
"""Download the CC0 Poly Haven surfaces, skies and props the city uses, and write their provenance."""
import concurrent.futures as cf
import json
import pathlib
import subprocess

ROOT = pathlib.Path(__file__).resolve().parents[1]
TEX, MOD = ROOT / "game/materials/cc0", ROOT / "art/cc0_models"
UA = ["curl", "-fsSL", "--retry", "3", "-A", "game-asset-fetch/1.0"]
TEXTURES = """asphalt_01 rectangular_paving hexagonal_concrete_paving concrete_pavement painted_plaster_wall plastered_wall plastered_wall_04
grey_plaster_02 peeling_painted_wall damaged_plaster dirty_concrete corrugated_iron_02 rusty_corrugated_iron painted_metal_shutter rusted_shutter
clay_roof_tiles_02 park_dirt red_dirt_mud_01 withered_grass grass_path_2 floor_tiles_06 blue_painted_planks rusty_painted_metal green_metal_rust
japanese_camphor_bark palm_bark gravel_floor_02""".split()
HDRIS = "kloofendal_48d_partly_cloudy_puresky kloofendal_overcast_puresky qwantani_dusk_1_puresky".split()
MODELS = """exterior_aircon_unit plastic_monobloc_chair_01 plastic_crate_02 plastic_crate_03 old_tyre metal_trash_can utility_box_01 utility_box_02
wicker_basket_01 wicker_basket_02 cardboard_box_01 potted_plant_04 BarberShopChair_01 wooden_crate_01 wooden_stool_01 trashbag painted_wooden_bench
plastic_bottle_gallon planter_pot_clay food_lime_01 food_apple_01 food_pomegranate_01 barrel_03 shrub_03 fern_02""".split()


def api(path):
    return json.loads(subprocess.check_output(UA + ["https://api.polyhaven.com/" + path]))


def get(url, dest):
    dest.parent.mkdir(parents=True, exist_ok=True)
    if not dest.exists():
        subprocess.run(UA + ["-o", str(dest), url], check=True)


def texture(k):
    f = api("files/" + k)
    for key, tag in (("Diffuse", "diff"), ("nor_gl", "nor_gl"), ("arm", "arm")):
        get(f[key]["1k"]["jpg"]["url"], TEX / f"{k}_{tag}.jpg")


def hdri(k):
    get(api("files/" + k)["hdri"]["2k"]["hdr"]["url"], ROOT / f"game/materials/sky/{k}.hdr")


def model(k):
    g = api("files/" + k)["gltf"]["1k"]["gltf"]
    get(g["url"], MOD / k / f"{k}.gltf")
    for rel, inc in g["include"].items():
        get(inc["url"], MOD / k / rel)


jobs = [(texture, k) for k in TEXTURES] + [(hdri, k) for k in HDRIS] + [(model, k) for k in MODELS]
with cf.ThreadPoolExecutor(8) as ex:
    for (fn, k), r in zip(jobs, [ex.submit(fn, k) for fn, k in jobs]):
        try:
            r.result()
        except Exception as e:
            print("FAILED", k, repr(e)[:200])
(ROOT / "docs/PROVENANCE.md").write_text("""# Third-party content

Everything below is CC0 (public domain dedication) unless stated. No attribution is required; we record it anyway.

| What | Source | Licence |
|---|---|---|
| Human base mesh, face targets, rig weights | MakeHuman / MPFB 2 output | CC0 |
| Skins, hair, base garments, shoes, glasses (`art/characters/makehuman_cc0`) | MakeHuman community asset packs, `*_cc0.zip` only | CC0 |
| Motion clips (`art/characters/anim_cc0`) | Quaternius Universal Animation Library 1 and 2, Standard | CC0 |
| Surfaces (`game/materials/cc0`), skies (`game/materials/sky`), small props (`art/cc0_models`) | polyhaven.com | CC0 |
| Mukta typeface (`art/fonts/mukta`) | Ek Type | SIL OFL 1.1 |

Poly Haven ids: """ + ", ".join(sorted(TEXTURES + HDRIS + MODELS)) + """

Original work: sarees, blouses, kurtas, topi, caps, chappals, moustaches, jewellery, fabrics, prints, signs, posters, buildings, vehicles,
street props, trees, shaders, code, UI and synthesised audio. All shops, schools, films and teams named in the game are fictional.
""")
print("done", len(jobs))

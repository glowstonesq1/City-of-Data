#!/usr/bin/env python3
"""Give freshly imported assets the right Godot import settings. Run between two `godot --headless --import` passes.

Headless import cannot see that a texture is used in 3D, so it leaves it uncompressed.
"""
import pathlib
import re

GAME = pathlib.Path(__file__).resolve().parents[1] / "game"


def put(text, key, value):
    pattern = re.compile(rf"^{re.escape(key)}=.*$", re.M)
    return pattern.sub(f"{key}={value}", text) if pattern.search(text) else text.rstrip("\n") + f"\n{key}={value}\n"


changed = 0
for f in GAME.rglob("*.import"):
    if ".godot" in f.parts:
        continue
    old = text = f.read_text()
    name = f.name[: -len(".import")].lower()
    stem = name.rsplit(".", 1)[0]
    if 'importer="texture"' in text and "ui" not in f.parts and not name.endswith(".svg"):
        normal = stem.endswith(("_n", "_normal", "_nor_gl"))
        text = put(text, "compress/mode", 2)
        text = put(text, "compress/high_quality", "true" if ("skin" in stem or "streetlamp" in stem or "sign" in stem) else "false")
        text = put(text, "compress/normal_map", 1 if normal else 0)
        text = put(text, "mipmaps/generate", "true")
        text = put(text, "detect_3d/compress_to", 0)
    if 'importer="scene"' in text:
        if "characters" in f.parts and "shared" not in f.parts:
            text = put(text, "import_script/path", '"res://characters/shared/character_import.gd"')
        if "environments" in f.parts or "vehicles" in f.parts or ("props" in f.parts and "streetlamp" not in stem and "cc0" not in f.parts):
            text = put(text, "import_script/path", '"res://environments/shared/kit_import.gd"')
    if text != old:
        f.write_text(text)
        changed += 1
print(f"{changed} import files updated")

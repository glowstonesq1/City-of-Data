#!/bin/zsh
# Web build from a throwaway copy of the project whose textures are smaller and Basis Universal compressed,
# so one download suits desktop and phone graphics chips. The real project is never changed.
#   tools/build_web.sh            -> build/web/
set -e
export PATH=/opt/homebrew/bin:$PATH
ROOT=${0:a:h:h}
COPY=$ROOT/build/web-project
mkdir -p $COPY $ROOT/build/web
rsync -a --delete --exclude .godot --exclude dev --exclude tests $ROOT/game/ $COPY/
python3 - $COPY <<'PY'
import pathlib, re, sys
root = pathlib.Path(sys.argv[1])
def put(t, k, v):
    r = re.compile(rf"^{re.escape(k)}=.*$", re.M)
    return r.sub(f"{k}={v}", t) if r.search(t) else t.rstrip("\n") + f"\n{k}={v}\n"
for f in root.rglob("*.import"):
    t = f.read_text()
    if 'importer="scene"' in t:
        f.write_text(put(t, "meshes/create_shadow_meshes", "false"))
    if 'importer="texture"' not in t:
        continue
    s = str(f).lower()
    limit = 1024 if "sign" in s or "leaf" in s else (256 if "/x_" in s or "props/cc0" in s or f.name.split(".")[0].endswith(("_n", "_normal", "_nor_gl", "_arm", "_orm")) else 512)
    t = put(t, "compress/mode", 4)
    t = put(t, "process/size_limit", limit)
    f.write_text(t)
p = root / "project.godot"
p.write_text(p.read_text().replace("textures/vram_compression/import_etc2_astc=true", "textures/vram_compression/import_etc2_astc=false"))
PY
sed -i '' 's#export_path="../build/web/index.html"#export_path="../web/index.html"#' $COPY/export_presets.cfg
godot --headless --path $COPY --import > $ROOT/build/web-import.log 2>&1 || true
godot --headless --path $COPY --import >> $ROOT/build/web-import.log 2>&1 || true
godot --headless --path $COPY --export-release Web 2>&1 | grep -iE "error|warning" | grep -vE "leaked|still in use" | head || true
ls -la $ROOT/build/web | awk '{printf "%9.1f MB  %s\n", $5/1e6, $9}'

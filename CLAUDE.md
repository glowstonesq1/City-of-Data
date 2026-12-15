# Mumbai Unlocked

Third-person open-world game set in a fictionalised central Mumbai. **A game first, an intelligent city second,
an educational experience throughout.** Original characters, map, art and UI only: references set mood, never content.

Read `docs/status.md` first: it says what exists, what is verified and what is next.

## Stack
- Godot 4.8, GDScript, Forward+ on desktop (`game/` is the Godot project root). Blender 5.3 for all 3D.
- Blender MCP (`mcp-for-blender`) is registered for this project. Blender must be open. Telemetry stays off.
- `brew`, `uv` and `godot` live in `/opt/homebrew/bin`, which is not on the default shell PATH.

## Layout
- `art/<category>/<asset>/` source: build script, `.blend`, textures, renders. Never imported by Godot.
- `game/<category>/<asset>/` runtime: `.glb`, `.tscn`, `.gd`, `.json` measurements.
- `game/dev/` demo scenes. `game/tests/` headless tests. `docs/reviews/<date>-<asset>/` visual evidence.

## Asset rules
- Metres, Z up in Blender, origin at ground level. Front faces Blender -Y, which becomes Godot +Z.
- Procedural materials are baked to one atlas: albedo, ORM (AO/rough/metal), normal. Triangulate before baking.
- Things the game switches (lamp glass, shop lights) stay on their own mesh and material.
- Collision is a simple proxy named `*-convcolonly`. Attachment points are empties.
- Headless import cannot detect 3D use: set `compress/mode=2` in each texture's `.import`, and `normal_map=1` on normals.
- Devanagari must be shaped with HarfBuzz (see `make_decals.py`). Pillow's basic layout breaks matras and conjuncts.
- Primitives are for greybox and collision only, never for a finished foreground asset.

## Done means
An asset is done when its headless test passes **and** someone has looked at it running in Godot beside the Blender
render. Passing tests alone prove nothing about looks. Never report a device, tool or result that was not actually used.

## Ask first
Spending money, paid generators, deleting or replacing user files, publishing, irreversible Git operations.

## Commands
```sh
export PATH=/opt/homebrew/bin:$PATH
uv run art/props/street/streetlamp/make_decals.py                                             # plate artwork
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P art/props/street/streetlamp/build_streetlamp.py -- all
godot --headless --path game --import                                                         # after any export
godot --headless --path game --script res://tests/test_streetlamp.gd                          # checks
godot --path game                                                                             # run
godot --path game -- --shots="$PWD/docs/reviews/<date>-streetlamp"                            # screenshots
```

## The game
- Autoloads: `Game` (session, saving), `Controls` (all input), `Sound`, `Quality`. Simulation never touches nodes; views read it.
- People: `art/characters/cast.py` (looks), `game/crowd/crowd.gd` (routines), `game/story/lines.gd` (talk).
- City: edit `art/environment/layout.py`, run it, then `streets.py` in Blender, then `tools/build_city.gd`.
- New mission: extend `missions/mission.gd`, register in `world/world.gd` JOBS, add its steps to `dev/mission_test.gd`.
- Learning content is optional and unlocks from play. Numbers shown to the player must come from their own run.
- Third-party content is CC0 or OFL only and listed in `docs/PROVENANCE.md`.

## Two versions in this repository
- `game/`, `art/`, `tools/`: the Godot game. All new work goes here.
- `docs/index.html`, `docs/game/`, `src/`, `content/`, `tests/`: the earlier browser version. It is live on GitHub Pages from
  `/docs` on the default branch `claude/wizardly-franklin-vvawbc`. Leave it working; its own rules are in `docs/game/CLAUDE.md`.
- Never commit to the default branch directly, force-push, or change Pages settings.
- Commits use the GitHub no-reply address (set in this clone's Git config). The repository is public.

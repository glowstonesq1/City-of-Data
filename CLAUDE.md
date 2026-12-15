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
- **City:** `art/environment/layout.py` is the only plan (blocks, buildings, lamps, lanes, footpaths, named PLACES). Run it, then `streets.py` in
  Blender, then `tools/build_city.gd`. It refuses to write if buildings overlap, block a road or bury a footpath.
- **People:** looks in `art/characters/cast.py`; lives in `game/story/lives/<id>.json` (home, schedule, relationships, memories, arc), run by
  `simulation/lives_sim.gd`, drawn by `crowd/crowd.gd`. `x_*` models are strangers: never use a named person's model for a passer-by.
- **What happened:** `Game.city` (`WorldState`) holds flags and trust. Stories `mark()` them, schedules (`"when"`) and `memories` read them.
- **Stories:** extend `stories/story.gd`, list chapters, one function each, talk in `story/dialogue/<id>.json`. Borrow people with `bring()`,
  return them with `give_back()`. Every wait goes through the base class so a story can be put aside. Register in `world/world.gd` STORIES.
- **Jobs** anyone can do: extend `missions/mission.gd`, register in `world/world.gd` JOBS.
- **Learning:** live the problem, try something, see it fail, then name the idea. Numbers shown must come from the player's own run. A model must be
  able to be wrong. Do not call rules or arithmetic AI. House rules for sensitive scenes: `docs/design/narrative-bible.md`.
- **City Notes** need a source in `docs/research/mumbai-lives/sources.md` before they go in `story/notes.json`.
- Only use characters that exist in Mukta: browsers have no fallback font. `test_lives.gd` checks.
- Third-party content is CC0 or OFL only and listed in `docs/PROVENANCE.md`.

## Testing the game
```sh
for t in test_simulation test_lives test_kabaddi test_streetlamp; do godot --headless --path game --script res://tests/$t.gd; done
godot --path game -- --stories=/abs/dir [--who=ira]        # plays the stories through real prompts
godot --path game -- --missions=/abs/dir [--street]        # original jobs; --street for everything else in the open world
godot --path game -- --touch --uitest=/abs/dir             # four screen shapes, overlaps, touch
godot --path game -- --playtest=/abs/dir                   # walking, driving, frame rate
tools/build_web.sh                                         # slim browser build in build/web
```
These use `user://automated_test_save.json`, never the player's own save.

## Two versions in this repository
- `game/`, `art/`, `tools/`: the Godot game. All new work goes here.
- `docs/index.html`, `docs/game/`, `src/`, `content/`, `tests/`: the earlier browser version. It is live on GitHub Pages from
  `/docs` on the default branch `claude/wizardly-franklin-vvawbc`. Leave it working; its own rules are in `docs/game/CLAUDE.md`.
- Never commit to the default branch directly, force-push, or change Pages settings.
- Commits use the GitHub no-reply address (set in this clone's Git config). The repository is public.

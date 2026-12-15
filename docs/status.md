# Status, 2026-12-15 (session 3)

Playable neighbourhood. `godot --path game` starts at `ui/title.tscn`; the game scene is `world/world.tscn`.

## Built
- 12 playable characters, 35 shared clips, blink/talk/smile. Player can change outfit colour, skin, hair colour, height.
- One plan (`art/environment/layout.py`) drives Blender streets, the Godot scene, traffic lanes and footpaths.
- Mumbai Pulse, traffic, demand model, Q-learning signal, route planner in `game/simulation/` (no nodes).
- Missions: dabba, vada pav, signal, cricket. Football with goals. Ambient cricket and kabaddi.
- Phone: journal (12 concepts, three depths), live Pulse, map, people, settings. English, Hindi, Marathi interface.

## Verified by running it
| What | How |
|---|---|
| Simulation and learning | `tests/test_simulation.gd` |
| All four missions, chai, vada pav, katta, goals, save and load | `godot --path game -- --missions=/abs/dir` |
| Walking, sprint, jump, driving, phone, with real key events | `godot --path game -- --playtest=/abs/dir` |
| Two-thumb touch, phone and tablet shapes, three languages | `godot --path game -- --touch --uitest=/abs/dir` (simulated touches on the Mac) |
| Exported macOS app | both test drives above, run inside the exported build |
| Web build | title screen loads in headless Chrome. Gameplay in a browser not yet tried |

The mission test writes a real save file. Rename or remove `user://save.json` afterwards.

## Not done
- No physical phone or tablet, no gamepad, no Windows/Linux/Android/iOS build tried.
- Character creator: no facial features, hairstyle, facial hair, garment or accessory swapping yet.
- Dialogue and journal bodies are English only. Kabaddi cannot be played. Trains cannot be boarded. No building interiors beyond shops.
- No main story. No collectibles or random encounters.
- Web download is about 340 MB: needs smaller textures before it is practical. Night in the web renderer is dark on wet roads.

## Performance (Apple M6, 1600x900, high)
Mostly 42 to 60 fps in play, lowest seen 33 on the maidan. Not profiled.

## After changing assets
`godot --headless --path game --import`, `python3 tools/import_settings.py`, import again, `--script ../tools/build_materials.gd`, `--script ../tools/build_city.gd`.

## Traps already paid for
- Instance shader uniforms share slots across all materials on a mesh: always give `instance_index`.
- Remove the title scene before adding the world, or group lookups find the dying city.
- New `class_name` scripts need an import pass. JSON needs `include_filter` in export presets.

# Status, 16 December 2026 (0.3, first public preview)

Branch `main`. Live at https://glowstonesq1.github.io/City-of-Data/. `godot --path game` starts at `ui/title.tscn`; the game scene is `world/world.tscn`.

## Built
- **City:** nine districts from one plan: Dadar, Koliwada, Sagar Face, Kapad Bazaar, Chawl Wadi, Vidya Nagar, Baug Circle, Girangaon, Glass Compound. 313 buildings.
- **Lives:** fifteen people with homes, schedules, friendships and memories, running whether or not anyone is watching. Eight faces for the street crowd.
- **Stories:** Aarav (The College Hustle), Ira (The Way Home), Prakash Kaka (The Neighbourhood Business). Six chapters each. The other nine are written in
  `docs/design/narrative-bible.md`; those characters can be played, without a story.
- **Kabaddi:** five a side, raiding and defending, in Aarav's story and as a friendly at two courts for anyone.
- **Shared storm:** rain, tide, standing water, traffic, deliveries, buses, shop demand and schedules are connected. See `docs/design/architecture.md`.
- **Open world:** buses, sleeping, terrace, clearing drains, lost property, photographs, borrowed vehicles with consequences, cricket, football, four older jobs.
- **Learning:** 21 journal entries at three depths; 15 City Notes with sources.

## Checked by running it
| What | How | Result |
|---|---|---|
| Simulation, lives, water, shop and map models, kabaddi rules, fonts | four headless test scripts | pass |
| All three stories, pausing one, saving and loading mid-story, switching person | `--stories`, editor and exported Mac app | pass. It jumps between places and does not judge pacing |
| Original four jobs | `--missions` | pass |
| Routines by hour, notes, bus, joyride, drains, terrace, photo, sleep | `--missions --street` | pass |
| Phone and tablet shapes, both ways up, touch kabaddi | `--touch --uitest` | pass. **Simulated touches in a window on a Mac** |
| Web build | Chrome on the Mac, desktop and phone-sized, real key presses: title, walking, talking | runs at 60 fps, checked on the live public link. First load 40 s on this connection. Stories not played through in a browser |

## Not checked
Any physical phone or tablet. A gamepad. Windows, Linux, Android, iOS. Safari or Firefox. Whether the stories are fun, clear and well paced for a person
playing at normal speed. How a teenager who has been harassed would feel about Ira's story: have someone qualified read it before release.

## Not done
- Nine stories. Expanded character creator. Trains cannot be boarded. Interiors beyond shopfronts.
- Story dialogue, notes and journal are English only. Menus are in English, Hindi and Marathi.
- Helpline numbers in Ira's story: left out until confirmed with an official source.
- Web download is about 102 MB compressed (game data was 336 MB, now 94.5). Still heavy for mobile data.

## Performance (Apple M6, 1600x900, high)
Mostly 46 to 60 fps in play; lowest seen 42.

## Review before release
- Source review for secrets, personal data, network use and unsafe loading: no credentials or email addresses; the game makes no network calls and runs no
  external programs. Some Blender sources and renders contain the local folder path they were saved from. Saves are plain JSON, parsed and range-checked.
- Uncapped frame rate 136 to 196 fps at two busy spots; switching off any one script system made no difference above the noise, so no code was rewritten for speed.
- Fixed: a second conversation could start on top of the first; starting a new game replaced a save without asking; changing character while seated or driving;
  silent footsteps; browser progress saved only at chapter ends.

## After changing assets
`godot --headless --path game --import`, `python3 tools/import_settings.py`, import again, `--script ../tools/build_materials.gd`, `--script ../tools/build_city.gd`.
After changing a kit material, delete the cached import of the models that use it, or they keep the old one.

## Traps already paid for
- Instance shader uniforms share slots across all materials on a mesh: always give `instance_index`.
- Remove the title scene before adding the world, or group lookups find the dying city.
- New `class_name` scripts need an import pass. JSON needs `include_filter` in export presets.
- Do not free a mesh in the same frame that hides or re-materials it: the renderer logs null materials. Hide, then free a moment later.
- Time skips go through `Game.skip_to()` or `pulse.advance()`; `Game` notices the jump and settles everyone.

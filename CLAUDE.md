# City of Data: working rules for Claude Code

Open-world Mumbai game that teaches AI by play. Learning is the product; the city is the delivery vehicle.

## Non-negotiables
1. **Verified increments only.** Implement one piece, build, test, report real output. Never dump large unverified code.
2. **Report failures plainly.** If something can't be run here (e.g. Unity editor), say so; don't claim it works.
3. **AI in lessons is real, not scripted.** Mini-games run the actual algorithm (see `RouteSolver`). Canned "AI" outcomes teach wrong mental models.
4. **Offline-first.** Core gameplay needs no network or paid API. LLM features are optional and sandboxed.
5. **Respectful Mumbai.** No glamorised crime, no poverty tourism, fictional names for businesses/characters. Facts and statistics in content need a source before they ship.
6. **Content is data.** Missions live in `content/missions/*.json`, validated by `MissionValidator`. Every mission must state a `learning_check`.
7. **Privacy.** Local-first. Analytics opt-in and anonymised. Assume minors: see docs/DECISIONS.md D-07.

## Layout
- `src/CityOfData.Core`: engine-agnostic C# (netstandard2.1, no UnityEngine). All game logic that can live here, does.
- `tests/CityOfData.Core.Tests`: xunit. Run: `dotnet test -c Release`
- `docs/index.html` + `docs/m002.js`: playable web prototype (GitHub Pages, source `/docs`). JS is a *port*; C# is the source of truth. Parity: `node --test tests/web/*.test.js` against `content/fixtures/m002_golden.json` (regenerate only deliberately: `UPDATE_GOLDEN=1 dotnet test -c Release`).
- `content/missions`: mission JSON. Filename == mission id.
- `unity/` (not created yet): thin Unity layer that consumes Core.
- `docs/`: ARCHITECTURE, DECISIONS (ADRs), ROADMAP.

## Skill activation by phase (activate only the listed ones)
| Phase | Active |
|---|---|
| Design/spec | brainstorming, domain-modeling, game-ui-ux, codebase-design |
| Core logic | karpathy-guidelines, code-review |
| Unity layer | using-unity, unity-animation, game-ui-ux |
| Art/anim | character-artist, animation (Blender) |
| Hardening | security-review, code-review |

Dormant for this project: all `trader-*`, SEO/AI-SEO, small-business, moneyprinter, pentest skills. Godot-only skills (terrain3d, godot-voxel, jolt-physics) stay off while the engine is Unity.

## Definition of done for any change
`dotnet test -c Release` and `node --test tests/web/*.test.js` green; new behaviour has a test that fails when the behaviour is broken (mutate to check); docs updated if a decision changed.

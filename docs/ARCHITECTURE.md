# Architecture

```
content/missions/*.json --> MissionLoader --> MissionDefinition --> MissionRun (progress/events)
                                                   |                      ^
                                                   v                      |
                                   mini-game logic in Core (RouteSolver, ...)  <-- engine layer reports player actions
                                                   ^
                          unity/ (thin): input, rendering, NavMesh, Yarn Spinner dialogue, UI
```

Rules:
- **Core never references UnityEngine.** Unity code calls into Core, never the reverse. This is what makes logic testable in CI without an editor.
- **Mini-game = pure function from player input to graded result** (e.g. `RouteSolver.Grade`). The engine layer only collects input and renders.
- **Mission types are data + a grader**, not subclasses per mission. Add a new objective type only when an existing one can't express it.
- **Known portability risk:** Core uses `System.Text.Json`. Unity does not ship it; when `unity/` is added, either vendor the DLL or put parsing behind an interface and use Newtonsoft (`com.unity.nuget.newtonsoft-json`). Decide at the first Unity spike; don't pre-build the abstraction.

## Mission schema (v0)
`id, title_key, district, tier(1-3), concept_tags[] (controlled vocabulary), npc_intro, objectives[{id,type,target,text_key}], learning_check, debrief_key, params{}`.
Text is always a localisation key (English/Hindi/Marathi); no display strings in content or code.

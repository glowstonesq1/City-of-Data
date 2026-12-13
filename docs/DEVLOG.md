# Development log

## Pivot session: "Mumbai Unlocked"
- Inspected repo: C# mission core + a form-based Mission 2 page. Redirected to a Three.js open world (D-10). Old page archived, history untouched.
- Built world, station, trains, weather, character system, controller/camera; verified each with screenshots in headless Chromium (SwiftShader).
- Bugs found by running it (not by reading): head hair hid the eyes; creator buttons below the fold; character spawned inside the station hall; menu camera showed a blank wall; **footpath graph had disconnected islands, so two tiffin stops were unreachable and the planner crashed**; interaction ranges too tight; constable prompt shadowed the signal box. All fixed; the graph one now has a regression test.
- Traffic sim split into a pure module and tested before rendering it: no overlaps, no red-light crossings, never two greens, yields to blockers, adaptive beats fixed on uneven demand (mean stopped delay 5.7 s vs 9.3 s over 6 seeds, 15 simulated minutes each), not much worse on even demand. Mutations (ignore red, drop leader, drop blocker hook, ignore queues, wrong optimum, no crossing penalty, wrong polynomial size) are all caught.
- Playtest script drives real key presses and clicks; uses `__game.fastForward` only to skip waiting in a slow software-GL browser.
- Honest limits: see D-12.

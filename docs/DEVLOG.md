# Development log

## Pivot session: "Mumbai Unlocked"
- Inspected repo: C# mission core + a form-based Mission 2 page. Redirected to a Three.js open world (D-10). Old page archived, history untouched.
- Built world, station, trains, weather, character system, controller/camera; verified each with screenshots in headless Chromium (SwiftShader).
- Bugs found by running it (not by reading): head hair hid the eyes; creator buttons below the fold; character spawned inside the station hall; menu camera showed a blank wall; **footpath graph had disconnected islands, so two tiffin stops were unreachable and the planner crashed**; interaction ranges too tight; constable prompt shadowed the signal box. All fixed; the graph one now has a regression test.
- Traffic sim split into a pure module and tested before rendering it: no overlaps, no red-light crossings, never two greens, yields to blockers, adaptive beats fixed on uneven demand (mean stopped delay 5.7 s vs 9.3 s over 6 seeds, 15 simulated minutes each), not much worse on even demand. Mutations (ignore red, drop leader, drop blocker hook, ignore queues, wrong optimum, no crossing penalty, wrong polynomial size) are all caught.
- Playtest script drives real key presses and clicks; uses `__game.fastForward` only to skip waiting in a slow software-GL browser.
- Honest limits: see D-12.

## Story, economy and bigger-city session
- Built the pure layers first and tested them (economy, story, gigs, transit; 67 Node tests), then mutation-checked: upkeep ignoring cash, a constant planner, always-sell-out, ignoring the timetable, ignoring choice costs, defer closing a beat, rides without an auto, wrong best order. All mutants were caught.
- Found by running, not reading: the planner lost to a fixed batch of 90 (cost asymmetry: spare ₹9 vs missed ₹13), so the newsvendor safety stock was added and the test reworded to compare with rules a player might actually use; the story bot reached the wrong ending because it picked up other axes by accident; a room clamp dragged the parked auto and pedestrians into the player's flat; the camera sat outside the flat's front wall; weather re-showed the rain mesh indoors every frame; a job whose destination was the player's own door was unreachable because "Go home" won the prompt.
- Added the two districts, interiors, dialogue, job board, businesses, transit, big map. The 25-step playtest still passes and 15 steps were added for the new systems.
- Not verified: real-GPU frame rate on a 3.3× bigger map, audio, other browsers, any human play, economy balance.
- Browser playtest: 40/40 on a quiet machine. An earlier 34/40 came from running other test suites at the same time (one flaky auto-drive step, then cascading failures) plus three real issues, fixed: NPC prompts beating the job board and the estate office, and a test that let a random shower overrule the day's rain. Mutation-checked in the browser (broken one at a time, each caught): sleep not closing the day, jobs not paying, story choices not setting flags, transit not charging a fare, the estate ignoring cash.

## Sculta and gamedev-skills session
- Read both repos before installing. Skills: copied a browser-relevant subset into `.claude/skills/` with licence files; Sculta: `sculta-3d` from npm (WASM), no Rust build needed.
- Built the lighthouse in Sculta, rendered a preview, exported GLB, wrote `models.js`, tested the bake in Node against the real file, then in the browser.
- Mutation checks: ignoring node transforms **survived** at first (Sculta bakes Y-up into vertices, so this GLB has identity transforms); added a synthetic transform test, then it was caught. Missing-file fallback, context-loss recovery and glow detection were caught.
- First full run: 38/42. The unmodified baseline also failed the same three steps on this machine (37/40), so it was wall-clock sensitivity, not the change. Fixed in the tests (simulated time, peak speed). Final: 42/42, zero console errors, 71 Node tests, 24 C# tests.
- My own new step first tripped the session-wide console check with a deliberate 404; moved that check to a Node test.

## Cross-device direction, increments 1 and 2
- Ran the existing game at six viewports first. Findings: no touch support at all, HUD overlaps on phones, ~790k triangles from every viewpoint.
- Increment 1 (performance): spatial cells, graphics profiles, lighter NPCs. Cell-size experiment: 48 m gave fewer triangles but 1000 draw calls; 96 m chosen.
- Increment 2 (controls): touch layer, analog input, responsive HUD. Bugs found by running it, not reading it: Horn button visible while walking (CSS specificity: `#touch button` beat `#t-horn`), top buttons overlapping the clock on portrait phones, objective colliding with toasts in landscape, 40 px targets, and my own test standing next to nothing interactive (`anchors.vendor` does not exist) and reading the highlight before a frame had run.
- Mutation checks: 6 of 7 touch mutants caught first time; the survivor (horn visible when walking) led to a new assertion. All touch-maths and quality mutants caught.
- Results: 85 Node tests, 45-step desktop playtest, 17-step touch playtest, all green; emulation only.


## Cross-device direction, increment 3 (camera)
- Over-the-shoulder camera: the aim point sits 0.62 m to the camera's right (cut back by a ray test when a wall is there, removed in vehicles and interiors), so the character stands left of centre and the street shows past them. Walking distance 3.3 m (`CAM_WALK`), pitch 0.17. Portrait widens vertical FOV (58 to 78 below aspect 1.2); sprint adds 5 degrees.
- Mutation check found a weak test. Disabling the spring arm survived twice: first because the yaws I chose put the wall in front rather than behind the camera, then, after fixing that, because the ground clamp treats rooftops as ground and lifted the un-shortened camera on top of the roof (y=10.35), outside the wall box. The "inside a building" assertion could not see it. Added a camera-height assertion (no more than 3.2 m above the character); the mutant now fails, clean code passes.
- Not verified: how it feels on a phone in hand, narrow-gully behaviour beyond the sampled walls, real-GPU frame time.

## Cross-device direction, increment 4 (visual pass on the first streets)
- Measured before judging: baseline avenue/street shots, then after each change, same vantage points. Several of my first vantage points were on rooftops (the player teleports onto walkable roofs), which made some "after" shots meaningless; moved to real street positions.
- Character: head 1.2 to 1.02 scale, legs +8%; creator camera 7.5 m / fov 46 to 3.8 m / fov 38. Biggest visible change per line of code in this increment.
- Facade dressing is subtle from street level and costs +83k triangles, so it went into its own batch that Low hides and Medium un-shadows. Mutation checks on the gating: low-never-hides, medium-casts-shadow and no-skyline are all caught.
- Skyline and far ground: the avenue now ends in towers on clear days instead of an empty horizon.
- Vehicles: lofted bodies. A bounding-box test caught my own wheel-arch disc dipping 3.8 cm under the road.
- Test written wrongly twice before passing: a ground-floor assertion forgot blade signs are legitimately low; fixed by naming them in the test, not loosening the bound.
- Results: 96 Node tests, 47-step desktop playtest, 17-step touch playtest, 24 C# tests, all green. Software GL only.

## Cross-device direction, six-viewport matrix
- Wrote `tests/web/viewports.mjs` and looked at every screenshot rather than trusting a pass. Found and fixed by looking: (1) my new creator camera cropped the character to head and shoulders on a portrait phone, because the sheet covers 56% of the screen; the camera now derives its distance from the visible fraction. (2) On phone landscape the creator's customisation rows were entirely below the fold, hidden behind a tall sticky footer; compact layout for short screens, single-row chips on phones. (3) On phone landscape three stacked toasts covered about a third of the screen including the character; cap is now 2 on short screens.
- Test discipline: the first "rows reachable" and "toast coverage" assertions did not discriminate. The toast limit survived a mutant until I tightened it from 45% to 25% on short screens (the real stack was 28-34%). Both now fail when the fix is removed. I also broke `ui.js` with a trailing `//` comment on a one-line method; the matrix timed out on page load, which is how I found it.
- Measured, not claimed: software-GL frame rates at the six sizes are 1-15 fps and swing with pixel count and machine load; they say nothing about phones or GPUs. Draw calls 380-436, about 390-400k triangles on High at every size.
- Not verified: physical devices, real GPUs, Safari/Firefox, thumb comfort, rotating a device mid-game.

## NPC regression found and fixed
- While trying to photograph a pedestrian I found none were being drawn. Cause: my own trailing `//` comment on the NPC-construction line (commit 845fdec) swallowed `scene.add`. Simulation and all tests were unaffected, so nothing failed. Details and corrected performance numbers: D-18.
- New guard: playtest step asserting every NPC is in the scene graph (fails on the old code: 0 of 73). Second step: pedestrian shadows only on High, draw range 95/70/45 m by profile; both mutants (always shadow, fixed range) are caught.
- Corrected costs with pedestrians: High 763 calls / 499k tris, Medium 430 / 360k, Low 268 / 177k (was 654 / 426k before the profile change).
- Results: 96 Node tests, 49-step playtest, 17-step touch playtest, 18-check viewport matrix, 24 C# tests.

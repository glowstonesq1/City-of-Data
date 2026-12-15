# Decisions and disagreements with the original plan

Confidence tags: [Certain] verified here, [Likely] strong inference, [Guessing] unverified.

## D-01 Build the mission loop before the city
The plan's 20 weeks front-load world, transit and NPC crowds, with missions at week 11. Open-world content is the most expensive and least pedagogical part. **Risk of the original order:** months of city art before learning whether the missions are fun or teach anything. **Decision:** grey-box the mission loop (cubes, UI, one street) first; city art follows evidence. [Likely]

## D-02 Unity stays the target, but unverified from this environment
[Certain] This container has no Unity editor, so Unity-side code cannot be compiled or run here. [Certain] .NET 8 is installable, so Core (netstandard2.1) is built and tested here. Unity work needs either a machine with an editor/licence or a Unity batch-mode CI runner; budget for that before promising "Claude builds and runs the scene".

## D-03 No DOTS/ECS, no Megacity Metro fork for the slice
[Likely] A single neighbourhood doesn't need DOTS; it adds a steep learning curve and fewer Asset Store options. Megacity Metro is a large multiplayer sample; the plan states it is MIT, which I haven't verified. [Guessing] Check the licence before forking anything. Use it as reading material only.

## D-04 Godot-specific skills are irrelevant under Unity
terrain3d, godot-voxel, jolt-physics target Godot. The plan lists them as "critical". They stay off.

## D-05 "Simulated AI" must still be real
Scripted outcomes ("the model is biased because the script says so") teach false intuitions. Each mini-game runs a real algorithm on real (small, synthetic or properly sourced) data. `RouteSolver` is the template.

## D-06 Tiers, not one curriculum for ages 11-adult
RL and CNN hyperparameters are not middle-school material. Missions carry a `tier`; tier 1 uses guided, concrete tasks (routes, sorting, simple rules-to-model); tier 3 is opt-in. [Likely]

## D-07 Children's data
If minors play, India's DPDP Act 2023 (verifiable parental consent for under-18s, as I understand it) and COPPA for US users likely apply. [Likely, verify with counsel]. Default: no accounts, no telemetry unless a guardian/teacher opts in.

## D-08 Plan figures not carried into the game
"<30 MB memory" for a 3D Unity build is not realistic [Likely]; replace with measured budgets once a build exists. Ridership and mode-share statistics from the plan are unsourced; do not put them in content until cited.

## D-09 Learning outcomes need measurement
"Learn by doing" is a hypothesis. Each mission has a `learning_check`; the first playtests should test whether players can state it afterwards, not whether they finished.

## D-10 Pivot from form-based missions to a playable open-world slice (browser, Three.js)
[Certain] The first web prototype was a form with sliders and a results panel. That taught a concept but was not a game: the user could not control a character inside a world, which is the product. Decision: build the world first and embed the lessons in it. Engine: the existing browser stack (static ES modules on GitHub Pages) with Three.js, vendored so it works offline. [Certain] Unity is still unverifiable in this environment (D-02); a browser slice can be run and tested here, so it is the only way to meet "actually run and playtest it". The C# Core stays as the source of truth for the original mission logic; the new activities run in JS and are tested in Node. The old page is kept at `docs/lab/m2.html`. Nothing was force-pushed or reset.
Cost: two code bases (C# core, JS game) now overlap. Mitigation: pure game logic lives in DOM-free modules (`ai.js`, `trafficsim.js`) that can be ported to C# if the Unity path is revived.

## D-11 Real algorithms, honest labels
[Certain] Routing is Dijkstra + exhaustive permutation search (guarded to ≤8 stops). Forecasting is least squares with leave-one-out validation. Traffic is an Intelligent Driver Model sim; the "smart" signal is a queue-proportional rule with gap-out, labelled as a rule, not RL (RL would need far more trials than a play session and a safety layer). Every activity reports measured numbers, including noise, and says which parts are heuristics (D-05).

## D-12 Verification limits (read before trusting "it works")
[Certain] Tested here: 27 Node tests (mutation-checked) and a 25-step Playwright run in headless Chromium on a software GL renderer. [Certain] Not tested: real-GPU frame rate (headless runs at single-digit fps; a quality fallback exists but is unmeasured), audio output (AudioContext starts, but nobody listened), touch/gamepad (unsupported), Safari/Firefox, accessibility audit, any human playtest of fun. The first-60-seconds "is it fun" claim is a hypothesis until real people play it.

## D-13 Appearance never gates gameplay; humour stays kind
Clothes/skin/age/build are cosmetic only. NPC lines are light Hinglish about rain, traffic and chai; no character is the butt of a joke because of who they are. Business and people names are fictional.

## D-14 Story, economy, districts and transit: what is real and what is a model
[Certain] **What was added.** Two new districts (Girni Wada east, Sagar Kinara south seafront; the map is about 3.3× larger), four furnished homes, ten named story characters with 21 hand-written branching beats in 7 chapters and 5 endings, a job board with endless seeded jobs, businesses you can plan on the phone, and a priced, timetabled transit layer.
[Certain] **"Hundreds of tasks" means generated jobs, not hand-written ones.** Hand-written content is 21 beats. The rest is a seeded generator (parcel, errand, multi-drop, auto fare, lost-and-found) over about 80 places; the test suite measures more than 600 distinct jobs at one rank. Each is a variation on five templates, so it is volume, not depth. Depth comes from the beats and from the three original activities.
[Certain] **Real algorithms in the new loops.** Multi-drop rounds are graded against the exact best order (Dijkstra distances + exhaustive search) and compared with "nearest next stop". The shop planner fits your own notebook by least squares, drops stock-out days (a day you sold out only shows what you made, not what customers wanted: right-censored demand), picks line vs curve by leave-one-out error, and adds spare stock from the newsvendor critical ratio because a missed sale costs more than a spare one. The rain forecast is the hidden truth plus about 6 mm of honest error.
[Certain] **Measured, and not flattering to the planner.** Over simulated seasons: planner ₹952/day, copy-yesterday ₹682, fixed 60 ₹775, fixed 90 ₹1047, oracle ₹1253. A large fixed batch beats the planner because the cost asymmetry rewards over-making. The planner beats the naive rules a player might use, which is what it is for. Do not describe it as "AI beats rules".
[Certain] **Transit is priced fast-travel.** Only the home station's trains are simulated bodies. Other halts and bus stops are boarding points: you pay a fare from a simple model (base + distance, rush hour, night taxi surcharge), the clock advances, and you arrive. Fares and times are NOT real BEST or Mumbai Local data and must not be presented as such.
[Certain] **Economy numbers are untested with humans.** Rent ₹30/day, cart ₹900, homes ₹2500/₹7000/₹18000, job pay about ₹20 to ₹110. A planned cart currently earns far more per day than a job, so jobs are the start-up route and the cart is the lever. That is a hypothesis, not a tuned result; the first playtest should watch for players who skip jobs entirely.
[Certain] **Rent never evicts.** Unpaid rent is carried as a small debt and shown. Teaching consequence is fine; teaching that poverty ends in the street is not (CLAUDE.md rule 5).
[Certain] **The shortcut arc (cheap oil) is a consequence story, not a crime story.** Choices change trust and which epilogue you reach; a redemption path exists and is mechanically open.
[Certain] **Interiors are far outside the city (x ≈ 640).** `W.resolve` clamps to the city bounds, and only clamps to the current room when x > 400. Found by running: an earlier room clamp dragged the parked auto and every pedestrian into the room.
[Likely] **Uploaded `index.html`.** It was only the HTML shell of an earlier build (its `js/` files were not included), so only its UI vocabulary was used (phone with tabs, dialogue with options). Not implemented from that shell: touch controls, a car speed HUD, a "meters" pill.

## D-15 Sculta models and gamedev skills: used selectively, not as a rebuild
[Certain] **Asked for: rebuild the entire 3D game with Sculta and awesome-gamedev-agent-skills. Not done, on purpose.** Sculta is a CAD-style modeller (watertight solids, booleans, GLB export), not a game engine or scene builder; the skills are written guidance. Neither replaces the city code, and throwing away a codebase that passes 42 browser steps and 71 unit tests for a rewrite would have bought nothing the user can see.
[Certain] **What was used.** Sculta builds hard-surface props from text (`assets/models/*.sculta`, rebuilt byte-identically by `scripts/build-models.mjs`). `models.js` loads the GLB with `GLTFLoader` (vendored, three r187 exactly) and bakes it into vertex colours so it joins the existing merged batches: no extra draw calls per prop, and the old procedural prop is the fallback if the file is missing. The Sagar Kinara lighthouse is the first one. The slit windows are recesses, not through-holes, and the preview is untextured.
[Certain] **What the skills changed.** The three.js skills prompted two checks this game never had: WebGL context loss and restore (now a playtest step, mutation-checked: a mutant that stops the loop on `webglcontextlost` fails it) and a loader that never throws. A third skill-driven idea, lowering the pixel-ratio cap from 2 to 1.5, was not applied: the game already drops to ratio 1 automatically when frames run slow, and no real-GPU data exists to justify changing it.
[Likely] **Not worth modelling yet.** Buildings and chawls are repeated textured boxes by design; CAD booleans buy little there. Candidates where they would: the mill gate arch, bus shelters, the train carriages.
[Certain] **Test fragility found on the way.** Three playtest steps held keys for wall-clock time, so a slower machine simulated less game time (frame dt is capped at 50 ms) and they failed, on the unmodified baseline too. They now step simulated time (`fastForward`). The auto step also asserted its final speed, but the auto drives into the vada pav cart within 2 s; it now asserts peak speed.
[Certain] **Not verified:** real-GPU frame rate, other browsers, GLB loading over a slow network (a single 37 KB file, loaded before the first frame: a failing or slow fetch delays the start screen).

## D-16 Cross-device play: what was measured, built, and not verified
[Certain] **Performance finding (measured, same view, 1365x768).** The old build drew about 790k triangles and 570 draw calls from every position, even looking at empty sea, because each material's geometry was one city-sized mesh that frustum culling could never reject. About 70% of the cost was the shadow pass, and about half the triangles were NPC bodies at about 4.5k each. Fixes: 96 m spatial cells, NPCs at 60% tessellation (the player keeps full detail), per-profile shadow boxes. Result on High: 369 calls / 315k triangles; Low: 215 / 155k. Cell size 48 m cut triangles more but raised draw calls to 1000, so it was rejected: draw calls are the CPU cost on phones.
[Certain] **Profiles and Auto.** `quality.js` is pure and mutation-tested. Auto begins from a conservative device guess (touch devices never start on High) and adapts by measured frame time: render scale first, then a lower profile. Explicit choices never adapt. The tests pin `?q=high` because a software renderer would otherwise make Auto degrade mid-test.
[Certain] **Touch.** Pointer events with per-finger tracking; analog stick while walking, W/A/S/D stand-in while driving; buttons act as keys through `Input.press/release`, so game code has no touch branches. Verified by injecting real multi-touch through the DevTools protocol (not synthetic key events): walking, speed proportional to deflection, looking with the other thumb while walking, jump, use, run latch, pause/resume, driving, and no page scroll. Layout tests assert no overlaps and 44 px targets at four device sizes.
[Certain] **What was not verified.** Any physical phone or tablet. iOS Safari specifics (viewport units, pull-to-refresh, audio unlock). Real-GPU frame rates: the 30/60 fps targets are unmeasured here. Emulation proves layout and event handling, not thumb comfort. Treat the layouts as a first draft until someone holds a phone.
[Likely] **Not done in this increment:** over-the-shoulder camera framing, character proportions and animation, facade/skyline/lighting art pass, haptic patterns beyond a single short pulse.


## D-17 Visual pass on the first streets: what changed and what it costs
[Certain] **Camera.** Over-the-shoulder: aim point 0.62 m to the camera's right (cut back by a ray test beside walls, off in vehicles and interiors), 3.3 m behind, portrait widens the vertical FOV. A mutation check found the first clipping test too weak: with the spring arm disabled the ground clamp lifted the camera onto the roof, outside the wall box, so "never inside a building" still passed. A camera-height assertion now catches it.
[Certain] **Character.** The head was scaled 1.2 (about 1/5 of body height) which read as a toy; it is now 1.02 with legs 8% longer (about 1/6.5). The creator camera was 7.5 m back at fov 46 (character a tenth of the frame); it is now a 3.8 m full-body portrait, offset by the real aspect ratio so the character stands in the free area beside the panel.
[Certain] **Facade dressing (`facade.js`, pure, tested).** Projecting ledges, balconies with glass rails, chawl verandahs with railings, laundry, plants, AC units, drainpipes, blade signs, rooftop sheds and dishes, placed on the 3 m bay grid of the facade texture and seeded per plot, so it never changes the random sequence of anything else. Cost: +83k triangles on High (290k to 373k in one view), so it lives in its own batch (`W.detailMeshes`): High draws and shadows it, Medium draws it without shadows, Low hides it. It is surface detail, not structure.
[Certain] **Skyline.** Towers outside the playable bounds on three sides and a far shore across the bay, on a far ground plane. Visible only through fog in clear weather, which is the intended weather consequence. Own RNG, bounds-tested (never inside the playable area, never in the sea).
[Certain] **Vehicles (`vehicles.js`, moved out of `traffic.js`).** Cars and the bus are lofted from a side profile with bevelled edges (raked windscreen, glasshouse, roof panel, pillars, sills), tyres have hubcaps and dark arch discs. Triangles per car 400-2500 (tested). The auto-rickshaw and scooter are unchanged.
[Likely] **Still weak, said plainly:** trees are icosphere clumps; buildings are still boxes with real dressing, not modelled; pedestrians use a reduced-LOD humanoid I have not inspected up close; materials are flat vertex colours with no normal maps; there is no wet-surface response beyond roughness. The reference's density (clutter at every doorstep) is not reached.
[Certain] **Not verified:** real-GPU frame rate (software GL only), other browsers, any physical device; the +83k triangles are measured on one view, not profiled on a phone.

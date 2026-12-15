# Mumbai Unlocked

This repository holds two versions of the game.

**The Godot version** (`game/`, `art/`, `tools/`; branch `mumbai-lives`) is where new work happens: a third-person open world in a fictionalised central
Mumbai, with twelve playable people who have lives of their own and three full stories. Needs Godot 4.8: `godot --path game`.
See `docs/status.md` for what works, `docs/design/` for how, and `docs/research/mumbai-lives/` for where the facts come from.

**The earlier browser version** (`docs/index.html`, `docs/game/`) is what GitHub Pages serves. Its description follows unchanged.

---

# Mumbai Unlocked: City of Data

An open-world, third-person game set in a fictional central-Mumbai neighbourhood during the monsoon. You choose a character, then simply live in the place: walk to the station, watch the local arrive, buy chai, drive an auto-rickshaw, climb a chawl roof. Some of the things you meet quietly run real AI algorithms, and an optional phone explains them at three depths (Everyday / Student / Engineer). **The world is the product; the curriculum is a thing you can stumble into.**

**Play it:** `https://glowstonesq1.github.io/City-of-Data/` once GitHub Pages is switched on (Settings → Pages → Deploy from a branch → `claude/wizardly-franklin-vvawbc`, folder `/docs`). Or run it locally, no build step:

```bash
cd docs && python3 -m http.server 8080      # then open http://localhost:8080
```

Needs a desktop browser with WebGL2 and a keyboard + mouse. Phones/tablets and gamepads are not supported yet.

## Controls
`W A S D` move · `Shift` run · `Space` jump · mouse (click to capture) or `←` `→` to look · `E` interact and talk · `P` phone (Learn, Story, Jobs, Wallet, Shop) · `M` map · `Esc` pause.
In the auto-rickshaw: `W/S` throttle and brake, `A/D` steer, `Space` handbrake, `H` horn, `E` get out.

## What is in the vertical slice
- Character creator with five archetypes (college student ×2, office-goer, Mumbai uncle, grandmother) and 12 options: skin, hair, facial hair, clothes, footwear, accessory, build, age. A tailor in the world lets you change clothes; some items cost rupees. Looks never limit what you can do.
- A walkable neighbourhood: railway station with platforms, trains and a footbridge; roads with taxis, autos, buses and scooters; signalised junction, zebra crossings, bus shelters; chawls, shops with fictional names, gullies, a cricket maidan, street dogs, pigeons; rain, puddles, gutter flow, wet reflections, lamps at night.
- About 70 people with routines: pedestrians who cross only when it is safe and run for cover when it pours, vendors, a tapri, a mechanic, a traffic constable who follows the signal, commuters boarding trains, kids playing cricket. Most are not mission-givers.
- Random events: sudden shower, auto-driver argument, a runaway cricket ball, a shopkeeper's lost crate, an elderly woman asking directions.
- **Three connected AI activities, all optional:**
  1. **Tiffin round** (routing): five deliveries across the footpath graph. Your *order* is graded against the true optimum found by Dijkstra + exhaustive search over all 120 orders; the phone's helper is a nearest-neighbour shortcut that is not always best.
  2. **Signal pilot** (control): the junction's real traffic is measured for 80 s under a fixed timer, then 80 s under a queue-based rule. You see actual average waits, including that one trial is noisy. (It is a hand-written rule, not reinforcement learning; the Engineer layer says so.)
  3. **Vada pav stall** (forecasting): fit a line or a curve to the vendor's rain-vs-sales notebook, judged on days the model did not see, then decide how many to make and watch the queue.
  All three share the monsoon: rain changes demand, traffic speed and pedestrians.
- **A bigger city and a life in it** (see D-14 for what is real and what is a model):
  - Three districts: Ranade Nagar (the original), **Girni Wada** (old textile mills, a data co-op, a bus depot, a logistics hub) and **Sagar Kinara** (promenade, fish market, jetty, lighthouse, estate office).
  - **A story with choices**: ten fictional characters, 21 hand-written beats in 7 chapters, four reputation axes (trade, routes, neighbourhood, trust) and five endings. Endings are milestones; you keep playing. A cheap-oil shortcut is tempting, has consequences and can be made right.
  - **Jobs**: a board by the chai tapri offers endless seeded parcels, errands, lost-and-found, auto fares and multi-drop rounds. Multi-drop pay depends on how close your order is to the exact best order (found by trying every order). Over 600 distinct jobs in the generator's tests; this is volume from five templates, not 600 stories.
  - **Money and homes**: rent every night (never an eviction), ranks, and four homes you can furnish in, from a chawl room to a sea-facing flat, bought at the estate office. Sleep at home to close the day.
  - **Businesses**: open a cart on a pitch, plan how many to make from the rain forecast and your own notebook (the planner ignores days you sold out, adds spare stock for the cost of a missed sale, and says what it used), hire helpers, pay fair or cut wages, upgrade to a stall and a shop.
  - **Getting around**: walk, drive the auto, or take a local train, bus or taxi from stations and stops. Public transport is priced and timetabled fast-travel from a simple fare model, not real timetables.
- Save/continue (local storage only), synthesised rain/traffic/train/thunder audio, a minimap.

## Tests
```bash
node --test tests/web/*.test.js          # 85 tests: routing, regression, traffic safety, economy, story, jobs, transit, save migration, GLB model loading, graphics profiles, touch maths (+ Mission 2 parity)
dotnet test -c Release                   # 24 C# core tests (mission schema, RouteSolver, VendorBias)
NODE_PATH=$(npm root -g) node tests/web/playtest.mjs   # 45-step desktop playtest; needs playwright + Chromium. Run it alone: other suites in parallel starve it
NODE_PATH=$(npm root -g) node tests/web/touch.playtest.mjs   # 17-step emulated phone/tablet run: real multi-touch, HUD overlap checks at 4 device sizes
```
The playtest drives the real page: creator, walking, jumping, wall collision, traffic and pedestrians, driving the auto, all three activities, wardrobe, save/continue, story dialogue, jobs, a business day, sleeping, the estate office, transit, a v1→v2 save migration, console errors.

## Devices and graphics
- **Desktop:** WASD, Shift, Space, E, mouse (drag or pointer lock), Esc, P phone, M map.
- **Phones and tablets:** left thumb = floating analog stick (push to the rim to run), right side = drag to look, Jump / Use / Run buttons, Map / Phone / Pause icons, Brake / Horn / Exit while driving. Pointer events, so two thumbs work at once. The page cannot scroll or zoom while playing. Vibration is optional (Pause menu).
- **Graphics:** Auto / High / Medium / Low (Pause menu, or `?q=low` in the URL). Auto starts from a device guess, then lowers the render scale and finally the profile if frames are slow. Static geometry is split into 96 m cells so off-screen city is not drawn. Only pixels and shadows change; gameplay never reads the profile.
- **Camera:** over-the-shoulder third person; the character stands left of centre and the camera is pulled in by walls (spring arm), never inside a building.
- **Look:** facade dressing (ledges, balconies, AC units, laundry, drainpipes) lives in its own batch: drawn with shadows on High, without on Medium, hidden on Low. A distant skyline shows through the fog on clear days.
- **Checks:** `node tests/web/viewports.mjs` runs the six required sizes (1920x1080, 1365x768, 768x1024, 1024x768, 390x844, 844x390): no scroll, canvas fills the screen, the creator is reachable, HUD inside the screen without overlap, toasts never cover more than a quarter of a short screen. It also records frame rate, but that is a software renderer, so it only compares rows, not devices.
- Tested in browser emulation only. No physical phone or tablet has been used.

## Modelled props (Sculta)
Hard-surface props are written as text in `assets/models/*.sculta` and built to `docs/assets/*.glb` with [Sculta](https://github.com/wrong-nebula/sculta) (`node scripts/build-models.mjs`; needs `sculta` on PATH or network for `npx sculta-3d`). The GLBs are committed, so playing the game needs nothing extra. At boot `docs/game/models.js` loads them with the vendored `GLTFLoader` and bakes them into the city's merged vertex-coloured batches. If a GLB fails to load, the old procedural version is used. Only the Sagar Kinara lighthouse is modelled so far.

## Agent skills
`.claude/skills/` holds a selection of [awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) (Apache-2.0, licence in `_licenses/`): the router, the three.js skills, playtesting, camera, game feel, visuals, level design, performance, save systems, dialogue, audio, input, assets, AI, procedural generation, RPG and game-loop skills. Engine skills for Godot, Unity, Unreal and the store-publishing skills were left out on purpose.

## Repo map
`docs/index.html` + `docs/game/*.js` the game (Three.js, vendored in `docs/vendor`, no build). `docs/lab/m2.html` the earlier form-based Mission 2 page, kept as an archive. `src/CityOfData.Core` engine-agnostic C# mission core (future Unity layer). `content/` mission JSON. See `docs/ARCHITECTURE.md`, `docs/DECISIONS.md` (D-10 explains the pivot), `docs/ROADMAP.md`, `docs/DEVLOG.md`.

# Mumbai Unlocked: City of Data

An open-world, third-person game set in a fictional central-Mumbai neighbourhood during the monsoon. You choose a character, then simply live in the place: walk to the station, watch the local arrive, buy chai, drive an auto-rickshaw, climb a chawl roof. Some of the things you meet quietly run real AI algorithms, and an optional phone explains them at three depths (Everyday / Student / Engineer). **The world is the product; the curriculum is a thing you can stumble into.**

**Play it:** `https://glowstonesq1.github.io/City-of-Data/` once GitHub Pages is switched on (Settings → Pages → Deploy from a branch → `claude/wizardly-franklin-vvawbc`, folder `/docs`). Or run it locally, no build step:

```bash
cd docs && python3 -m http.server 8080      # then open http://localhost:8080
```

Needs a desktop browser with WebGL2 and a keyboard + mouse. Phones/tablets and gamepads are not supported yet.

## Controls
`W A S D` move · `Shift` run · `Space` jump · mouse (click to capture) or `←` `→` to look · `E` interact · `P` phone/journal · `Esc` pause.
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
- Save/continue (local storage only), synthesised rain/traffic/train/thunder audio, a minimap.

## Tests
```bash
node --test tests/web/*.test.js          # 27 pure-logic tests: routing, regression, traffic safety (+ Mission 2 parity)
dotnet test -c Release                   # 24 C# core tests (mission schema, RouteSolver, VendorBias)
NODE_PATH=$(npm root -g) node tests/web/playtest.mjs   # 25-step browser playtest; needs playwright + Chromium
```
The playtest drives the real page: creator, walking, jumping, wall collision, traffic and pedestrians, driving the auto, all three activities, wardrobe, save/continue, console errors.

## Repo map
`docs/index.html` + `docs/game/*.js` the game (Three.js, vendored in `docs/vendor`, no build). `docs/lab/m2.html` the earlier form-based Mission 2 page, kept as an archive. `src/CityOfData.Core` engine-agnostic C# mission core (future Unity layer). `content/` mission JSON. See `docs/ARCHITECTURE.md`, `docs/DECISIONS.md` (D-10 explains the pivot), `docs/ROADMAP.md`, `docs/DEVLOG.md`.

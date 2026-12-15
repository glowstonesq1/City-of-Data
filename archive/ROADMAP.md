# Roadmap (revised after the open-world pivot, D-10)

Done: C# mission core (24 tests); playable 3D browser slice with creator, traffic, ~70 NPCs, three AI activities, journal, save; two more districts, homes and days, a 21-beat branching story, a job board, businesses, priced transit (D-14); 67 Node tests + a 40-step browser playtest.

Next, in order. Each step ends with a test run or a recorded playtest, not a demo reel.
0. **Balance the economy with real players** (D-14): watch whether jobs, carts and homes feel earned; tune prices from observed play, not intuition.
1. **Human playtest of the first 60 seconds** (5 people, no instructions, screen-recorded). Questions: did they find something to do without AI knowledge? Did they open the phone? Did anyone pass the `learning_check` of an activity unprompted? Cut or rework what fails.
2. **Real-GPU performance pass.** Measure on a mid laptop and a phone: draw calls (~300 now), NPC count, shadow cost. Instance NPC limbs, merge more static props.
3. **Learning checks inside the world.** Each activity ends with a transfer question ("which model would you trust on a 60 mm day?"); log answers locally, opt-in analytics only (D-07, D-09).
4. **Content depth:** more hand-written beats (21 now), more district-specific jobs, a real timetable for the other halts; Hindi/Marathi text (all strings are inline now; move them to keys as in the mission schema); subtitles/size options.
5. **Input and access:** touch controls (the uploaded shell hinted at them), gamepad, rebindable keys, reduced-motion mode, colour-blind-safe markers.
6. Revisit Unity only if the browser version hits a wall; the pure modules (`ai.js`, `trafficsim.js`) are written to be portable to C#.

# Roadmap (revised)

Done (this repo): Core mission schema/loader/progress, RouteSolver, Mission 2 classifier + subgroup audit, web prototype of Mission 2, 24 C# + 5 JS tests.

Next, in order. Each step ends with a test run or a recorded playtest, not a demo reel.
1. ~~Mission 2 logic in Core~~ done. Findings: a 950/50 mix gives 92% residents / 51% visitors while the headline looks like 91%; reweighting narrows the gap 41->15 points but does not clear the 10-point limit; balanced data (5-point gap) does. Open design question: add a 'collect more data' mechanic with a cost, since that is the fix that works.
1b. **Web prototype of Mission 1** (dabbawala routes) so both missions are playable for feedback.
2. **Unity spike (needs a machine with an editor):** open Core as a package, load `m001` JSON, draw the stops, let a player click a route, show `Grade`. Resolve the System.Text.Json question here.
3. **Grey-box street:** one Colaba street, third-person controller, 3 NPCs with Yarn Spinner dialogue, mission start/debrief flow.
4. **Playtest with 5 learners:** do they pass the `learning_check`? Cut or rework what fails.
5. Only then: transit, crowds, art pass, localisation (en/hi/mr), save system, perf budgets from measurement.

# Roadmap (revised)

Done (this repo): Core mission schema/loader/progress, RouteSolver, 2 missions, 16 tests.

Next, in order. Each step ends with a test run or a recorded playtest, not a demo reel.
1. **Mission 2 logic in Core**: a small real classifier on synthetic customer data + a subgroup-audit function; test that an unbalanced training set measurably hurts the minority group.
2. **Unity spike (needs a machine with an editor):** open Core as a package, load `m001` JSON, draw the stops, let a player click a route, show `Grade`. Resolve the System.Text.Json question here.
3. **Grey-box street:** one Colaba street, third-person controller, 3 NPCs with Yarn Spinner dialogue, mission start/debrief flow.
4. **Playtest with 5 learners:** do they pass the `learning_check`? Cut or rework what fails.
5. Only then: transit, crowds, art pass, localisation (en/hi/mr), save system, perf budgets from measurement.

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

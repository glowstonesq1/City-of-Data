# How Mumbai Lives fits together

```
layout.py ──> city_layout.json ──> Blender streets, city.tscn, TrafficSim, RoutePlanner, Minimap, PLACES
                                                          │
story/lives/*.json ──> LivesSim ──> Crowd (draws people)  │
                          ▲  ▲                            │
PulseSim (clock, rain, tide, water, shops, trains) ───────┤
                          ▲                               │
WorldState (flags, trust) ┴──< Story / Mission / StreetLife  (the only things that change it)
```

| Asked for | Where it is | Note |
|---|---|---|
| CharacterProfile, Schedule, Relationship, Memory | `story/lives/<id>.json` + `LivesSim.Life` | One file per person. `when` conditions: rain, dry, weekend, weekday, any flag, `!flag` |
| StoryArc, StoryChapter, StoryProgress | `stories/<id>_story.gd`, `Game.stories` | A chapter is one function. Progress saves after each |
| MissionDefinition, MissionObjective | `Story.goal()`, `Game.goal` | One persistent goal: text, steps, place, hint |
| DialogueGraph | `story/dialogue/<id>.json` | `"node": [who, text, [[choice, next, tag], ...]]` |
| CityEvent | `PulseSim.call_storm()`, every fourth day or when a story needs it | Same storm for everyone |
| WorldState | `simulation/world_state.gd` | Flags remember the day they were set |
| CityDiscovery | `story/notes.json`, `StreetLife` | Found by standing somewhere |

## The storm, end to end
Rain fills Khadda Chowk faster than its grates empty it, more so at high tide (`PulseSim._water`). Standing water slows vehicles near it, deliveries,
buses, unseen commuters and the player's own legs; walkers route round it; Kaka's customers stop coming. Clearing the five grates
(`drains_clear`) raises the outflow, and every one of those changes follows without further script.

## What learns, and what does not
Learns from data: `demand_model.gd`, `signal_learner.gd`, `move_predictor.gd`, Zoya's bandit in `missions/cricket.gd`.
Exact search: `route_planner.gd`. Plain rules: people, trains, lamps, traffic. Invented statistics: `report_map.gd` and `kirana_sim.gd` are models of
made-up places, built so a known mechanism can be discovered. No generative AI; every line of dialogue was written in advance.

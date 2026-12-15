class_name SignalLearner
extends RefCounted
## Tabular Q-learning for one junction. Small enough to read, real enough to beat a fixed timer.
##
## State:  how many wait on the green road, how many wait on the red road, and how long green has lasted.
## Action: hold or switch. Reward: minus the vehicles left waiting, every second, until the next decision.
## A switch costs an amber and a minimum green before anyone can decide again, so each action carries its own
## duration (a semi-Markov update). Without that the learner thinks switching is free and flickers the light.

const HOLD := 0
const SWITCH := 1
const DECISION := 2.0  ## seconds between decisions while green
const MIN_GREEN := 5.0
const DT := 0.2

var q := {}
var visits := {}
var gamma := 0.97  ## per second
var epsilon := 0.4
var episodes := 0
var rng := RandomNumberGenerator.new()


func _init(seed_value := 5) -> void:
	rng.seed = seed_value


static func bucket(n: int) -> int:
	return n if n <= 3 else (4 if n <= 5 else (5 if n <= 8 else 6))


func state_of(sim: TrafficSim) -> String:
	var other := "EW" if sim.phase == "NS" else "NS"
	return "%d%d%d" % [bucket(sim.queue(sim.phase)), bucket(sim.queue(other)), mini(2, int(sim.phase_time / 9.0))]


func values(state: String) -> Array:
	if not q.has(state):
		q[state] = [0.0, 0.0]
	return q[state]


func best(state: String) -> int:
	var v := values(state)
	return SWITCH if v[SWITCH] > v[HOLD] else HOLD


static func ready(sim: TrafficSim) -> bool:
	return not sim.amber and sim.phase_time >= MIN_GREEN


## One greedy decision during play. Call it as often as you like.
func act(sim: TrafficSim) -> void:
	if ready(sim) and best(state_of(sim)) == SWITCH:
		sim.request_switch()


## Plays simulated traffic and learns from it. Returns mean vehicles waiting.
func train_episode(sim: TrafficSim, seconds := 240.0) -> float:
	sim.manual = true
	var clock := 0.0
	var total := 0.0
	while clock < seconds:
		if not ready(sim):
			sim.step(DT)
			clock += DT
			total += (sim.queue("NS") + sim.queue("EW")) * DT
			continue
		var state := state_of(sim)
		var action := rng.randi_range(0, 1) if rng.randf() < epsilon else best(state)
		if action == SWITCH:
			sim.request_switch()
		var elapsed := 0.0
		var reward := 0.0
		var discount := 1.0
		while elapsed < DECISION or not ready(sim):
			sim.step(DT)
			var waiting := sim.queue("NS") + sim.queue("EW")
			reward -= waiting * DT * discount
			discount *= pow(gamma, DT)
			total += waiting * DT
			elapsed += DT
		clock += elapsed
		var v := values(state)
		var tag := state + str(action)
		visits[tag] = int(visits.get(tag, 0)) + 1
		var next: Array = values(state_of(sim))
		var rate := maxf(0.03, 1.0 / pow(visits[tag], 0.65))
		v[action] += rate * (reward + discount * maxf(next[0], next[1]) - v[action])
	episodes += 1
	epsilon = maxf(0.04, epsilon * 0.95)
	return total / clock


## Mean vehicles waiting under a controller: the fixed timer when learner is null.
static func evaluate(sim: TrafficSim, learner: SignalLearner, seconds := 300.0) -> float:
	sim.manual = learner != null
	var total := 0.0
	var clock := 0.0
	while clock < seconds:
		if learner:
			learner.act(sim)
		for k in 5:
			sim.step(DT)
			total += (sim.queue("NS") + sim.queue("EW")) * DT
		clock += DT * 5
	return total / clock


func to_dict() -> Dictionary:
	return {"q": q, "visits": visits, "episodes": episodes, "epsilon": epsilon}


func from_dict(d: Dictionary) -> void:
	q = d.get("q", {})
	visits = d.get("visits", {})
	episodes = int(d.get("episodes", 0))
	epsilon = float(d.get("epsilon", 0.4))

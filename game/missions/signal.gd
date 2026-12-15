extends Mission
## Take over the main signal by hand, then let a learner practise in a copy of the city and compare on equal terms.

const SHIFT := 70.0

var _clock := 0.0
var _waiting := 0.0
var _running := false
var _button: Interactable


func begin() -> void:
	id = "signal"
	var pick: int = await hud.ask("Havaldar Shinde", "The timer box is older than my son. Same seconds for an empty road and a full one. You try. Seventy seconds. Keep them moving and keep them alive.", ["Give me the switch.", "What do I look at?", "Another time, sir."])
	if pick == 2:
		finish()
		return
	if pick == 1:
		await hud.ask("Havaldar Shinde", "Queues. Who is waiting, how many. But every change costs you an amber, and in an amber nobody moves. So: not too fast, not too slow. Like chai.", ["Got it."])
	var sim: TrafficSim = Game.traffic.sim
	sim.manual = true
	var at := Vector3(-8.4, 0.17, -8.2)
	beacon(at, Look.GREEN, "")
	_button = Interactable.make(world, at, "Change the light", func() -> void:
		if not sim.amber:
			sim.request_switch()
			Sound.play("whistle", at, -6.0)
			player().actor.play_once(&"call", 1.5), 5.0)
	own(_button)
	_running = true
	set_process(true)
	while _clock < SHIFT:
		await get_tree().process_frame
	_running = false
	_button.queue_free()
	var yours := _waiting / SHIFT
	sim.manual = false
	var say := "Hmm. I have seen worse. I have done worse."
	if yours < 2.0:
		say = "Arre wah. Did the department send you?"
	elif yours > 6.0:
		say = "The taxi association would like a word with you."
	await hud.ask("Havaldar Shinde", "%s On average %.1f vehicles standing. Now this new box: they say it teaches itself. In a pretend city, so nobody honks." % [say, yours], ["Show me."])
	await _practise(yours)


func _process(delta: float) -> void:
	if not _running:
		return
	_clock += delta
	var sim: TrafficSim = Game.traffic.sim
	var ns := sim.queue("NS")
	var ew := sim.queue("EW")
	_waiting += (ns + ew) * delta
	if Engine.get_process_frames() % 8 == 0:
		Game.objective_changed.emit("सिग्नल · %d seconds" % int(maxf(0, SHIFT - _clock)), "Gokhale Marg: %d waiting%s\nStation Road: %d waiting%s" % [ns, "   • green" if sim.light_for("NS") == "green" else "", ew, "   • green" if sim.light_for("EW") == "green" else ""])


func _copy(seed_value: int) -> TrafficSim:
	var sim := TrafficSim.new(Game.plan, seed_value, true)
	for car: TrafficSim.Car in Game.traffic.sim.cars.slice(0, 34):  # what usually fills the streets round this signal
		sim.add_car(car.kind, car.length, car.top_speed)
	sim.rain = Game.pulse.rain
	return sim


func _practise(yours: float) -> void:
	Game.discover("reward")
	var learner := Game.learner
	for e in 110:  # one pretend afternoon per frame
		learner.train_episode(_copy(1000 + learner.episodes), 160.0)
		if e % 4 == 0:
			Game.objective_changed.emit("सिग्नल · Practising", "Pretend afternoon %d\nSituations seen: %d\nStill trying random things %d%% of the time" % [learner.episodes, learner.q.size(), int(learner.epsilon * 100)])
		await get_tree().process_frame
	var timer := 0.0
	var learned := 0.0
	for k in 6:  # new traffic, same for both
		timer += SignalLearner.evaluate(_copy(5000 + k), null, 200.0) / 6.0
		learned += SignalLearner.evaluate(_copy(5000 + k), learner, 200.0) / 6.0
		await get_tree().process_frame
	Game.objective_changed.emit("सिग्नल · Vehicles standing, on average", "You  %.1f     Old timer  %.1f     After practice  %.1f" % [yours, timer, learned])
	var line := "After practice it leaves %.1f standing. The old timer leaves %.1f." % [learned, timer]
	line += " And you, %.1f. Don't tell the box." % yours if yours < learned else " You, %.1f. No shame. It practised %d afternoons, you had one." % [yours, learner.episodes]
	var pick: int = await hud.ask("Havaldar Shinde", line, ["Who does the box forget?", "Let it run the crossing.", "Keep the old timer."])
	if pick == 0:
		Game.discover("specification")
		pick = 1 + await hud.ask("Havaldar Shinde", "Good question. It counts cars. It does not count Aaji with two bags. That is why I am still standing here with a whistle.", ["Then both of you, together.", "Keep the old timer."])
	world.use_learned_signal = pick == 1
	Game.warm("shinde", 0.35)
	Game.city.mark("used_signal")
	Game.earn(80, "Traffic duty")
	finish({"yours": yours, "timer": timer, "learned": learned})

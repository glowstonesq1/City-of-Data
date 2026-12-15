extends Story
## THE COLLEGE HUSTLE. One day, two promises for the same hour, and a kabaddi match that has to end before the last train.

const COURT := Vector3(-142, 0.17, 150)
const MAT := Vector3(-24, 0.17, 62)


func _init() -> void:
	who = "aarav"
	chapters = [&"_late", &"_promise", &"_chalk_and_mat", &"_rain_on_the_mat", &"_last_raid", &"_cutting_chai"]


func _late() -> void:
	await pass_time(405.0, "सकाळ  ·  Quarter to seven")
	bring("aaji", Vector3(-31.4, 0.17, -5.9), 1.2, &"talk")
	goal("Aaji is calling from the steps", spot("chawl_steps"))
	await approach("aaji")
	record.haldi = await talk("morning") == "promised"
	give_back("aaji")
	Game.warm("aaji", 0.05 if record.haldi else 0.0)
	var purse := Game.money
	goal("Eat something, then get to college", spot("bus_dadar"), ["Breakfast: chai or a vada pav", "The bus to Vidya Nagar, or any other way north"], "Raju's stall is by the maidan corner. The bus stop is just past it. You can also walk up Gokhale Marg: ten minutes, no fare.")
	var eaten := false
	while here().distance_to(spot("quad")) > 34.0:
		if not eaten and (player().actor.current == &"consume" or Game.money <= purse - 12):
			eaten = true
			tick(0)
		if here().distance_to(spot("bus_campus")) < 12.0:
			tick(1)
			Game.goal.at = spot("quad")
		await get_tree().process_frame
		await go_on()
	record.ate = eaten


func _promise() -> void:
	await pass_time(735.0, "Two lectures later")
	bring("ira", spot("canteen") + Vector3(0.9, 0, -0.6), -0.6, &"talk")
	goal("Find Ira at the canteen", spot("canteen"), [], "The canteen is the row with the striped awnings on the west side of the quad.")
	aside("fed" if record.get("ate") else "hungry")
	await approach("ira")
	bring("ronnie", spot("canteen") + Vector3(0.6, 0, 1.4), -2.2, &"call")
	record.first = await talk("canteen")


func _chalk_and_mat() -> void:
	if record.get("first") == "mat":
		await _practice(3, false)
		await _survey(false)
	else:
		await _survey(true)
		await _practice(1, true)


## Count what is really happening on the road, then hand it in.
func _survey(on_time: bool) -> void:
	await pass_time(890.0 if on_time else 1010.0, "" if on_time else "Ten to five")
	var kerb := Vector3(-8.6, 0.17, -133.5)
	bring("ira", kerb + Vector3(-0.2, 0, 1.3), PI / 2, &"phone")
	goal("Count at the college crossing", kerb, ["Count who crosses off the stripes", "Print the charts", "Give them to Ira"], "The crossing is on Gokhale Marg, outside the college bus stop.")
	await reach(kerb)
	await talk("count_how" if on_time else "count_alone")
	var count := await _count_crossers()
	vars.yours = count[0]
	vars.truth = count[1]
	await talk("count_good" if absi(count[0] - count[1]) <= 1 else "count_bad")
	Game.discover("data")
	tick(0)
	Game.goal.at = spot("xerox")
	await use("Print the charts  ₹6", spot("xerox"))
	await talk("print")
	Game.earn(-6)
	tick(1)
	bring("ira", spot("campus_gate") + Vector3(0, 0, -3.0), 0.0, &"idle")
	Game.goal.at = spot("campus_gate")
	await approach("ira")
	await talk("charts_in" if on_time else "charts_late")
	tick(2)
	record.charts = on_time
	Game.warm("ira", 0.25 if on_time else 0.08)
	if on_time:
		Game.city.mark("ira_comes")
	give_back("ira")


## Thirty seconds at the kerb. Returns [what the player counted, what happened].
func _count_crossers() -> Array:
	var truth := 0
	var mine := 0
	var walkers: Array[Array] = []
	var clock := 0.0
	var next := 0.0
	Game.goal["busy"] = true
	Game.goal.at = null
	if hud.touch:
		hud.touch.playing = true
	while clock < 30.0 or walkers.size():
		var dt := get_process_delta_time()
		clock += dt
		next -= dt
		if next <= 0.0 and clock < 26.0:
			next = randf_range(1.3, 2.6)
			var off := randf() < 0.55
			var z: float = -137.0 + randf_range(-1.1, 1.1) if not off else [-128.5, -146.5, -125.0][randi() % 3] + randf_range(-0.8, 0.8)
			var p := extra(world.crowd.STREET[randi() % 12], Vector3(9.5, 0.17, z), -PI / 2)
			world.crowd.guests.append(p)
			walkers.append([p, off, false])
			truth += 1 if off else 0
		for w: Array in walkers.duplicate():
			var p: Person = w[0]
			p.global_position.x -= 2.3 * dt
			p.global_position.y = 0.0 if absf(p.global_position.x) < 7.0 else 0.17
			p.actor.rotation.y = -PI / 2
			p.actor.locomote(2.1)
			if p.global_position.x < -10.5:
				walkers.erase(w)
				world.crowd.guests.erase(p)
				p.queue_free()
		if Input.is_action_just_pressed("interact"):
			mine += 1
			Sound.play("ui_tick")
		Game.objective_changed.emit("मोजणी · %d seconds" % int(maxf(0.0, 30.0 - clock)), "Off the stripes so far: %d\nPress %s for each one" % [mine, Controls.key_name("interact") if not Controls.touch_mode else "USE"])
		await get_tree().process_frame
		await go_on()
	if hud.touch:
		hud.touch.playing = false
	Game.goal.erase("busy")
	Game.objective_changed.emit("", "")
	return [mine, truth]


func _practice(raids: int, late: bool) -> void:
	await pass_time(960.0 if not late else 985.0, "")
	bring("bhau", MAT + Vector3(-2.0, 0, 7.0), PI, &"fold_arms")
	bring("ronnie", MAT + Vector3(0.4, 0, 6.8), PI, &"talk")
	goal("Practice on the maidan mat", spot("mat"), ["Report to Bhau", "Practice raids"], "The mat is in the south-east corner of the maidan. The bus stops near Raju's stall.")
	await approach("bhau")
	await talk("bhau_late" if late else "bhau_time")
	tick(0)
	if late:
		var corners := [MAT + Vector3(8.2, 0, 6.5), MAT + Vector3(8.2, 0, -6.2), MAT + Vector3(-8.2, 0, -6.2), MAT + Vector3(-8.2, 0, 6.5)]
		for k in 4:
			goal("Two laps, says Bhau. Make it one, quickly", corners[k], [], "Run. He is watching your knees.")
			await reach(corners[k], 2.4)
	await preload("res://missions/kabaddi.gd").explain(hud)
	await go_on()
	var m := await _match(MAT, 0.35, 4)
	for i in raids:
		await m.one_raid(true)
		await go_on()
		if i == 0:
			aside("ronnie_tip")
	_keep_notes(m)
	await _leave(m)
	record.ready = raids >= 3
	await talk("practice_end")
	give_back("bhau")
	give_back("ronnie")


func _match(at: Vector3, skill: float, crowd: int) -> KabaddiMatch:
	await hud.fade(true, "कबड्डी कबड्डी कबड्डी")
	var m := KabaddiMatch.new()
	m.world = world
	m.rival_name = "Ambewadi"
	world.add_child(m)
	m.setup(at, skill, crowd)
	var old: Dictionary = record.get("habits", {})
	for k: String in old:  # they have been watching since practice
		m.sim.predictor.counts[k] = old[k].map(func(n: Variant) -> int: return int(n))
	await hud.fade(false)
	return m


func _leave(m: KabaddiMatch) -> void:
	await hud.fade(true)
	m.close()
	await hud.fade(false)


## What Chintu writes on page nine.
func _keep_notes(m: KabaddiMatch) -> void:
	record.habits = m.sim.predictor.counts.duplicate(true)
	record.hits = int(record.get("hits", 0)) + m.sim.predictor.hits
	record.reads = int(record.get("reads", 0)) + m.sim.predictor.total
	var kept: Array = record.get("raids", [])
	for r in m.log:
		if r.ours:
			kept.append({"home": r.home, "gained": r.gained, "seconds": r.seconds})
	record.raids = kept


func _rain_on_the_mat() -> void:
	Game.pulse.call_storm(16.0)
	await pass_time(1050.0, "संध्याकाळ  ·  Half past five")
	aside("storm")
	var sent: bool = Game.city.has("kaka_lent_umbrellas")
	goal("Get Kaka's plastic sheet to the Wadi court", spot("kirana"), ["Kaka's shop, Station Road", "Across Khadda Chowk", "The Wadi court"], "The shop is in the long chawl past the Irani cafe. Deep water slows you down. Clearing the drains at the chowk lets it out.")
	bring("prakash_kaka", spot("kirana_counter"), 0.0, &"talk")
	await approach("prakash_kaka")
	if sent:
		await talk("sheet_lent")
	else:
		await talk("sheet")
	give_back("prakash_kaka")
	tick(0)
	var stranded := Vector3(-69.4, 0.17, 7.2)
	bring("aaji", stranded, -PI / 2, &"idle")
	Game.goal.at = spot("khadda")
	await until(func() -> bool: return here().distance_to(stranded) < 13.0 or here().distance_to(COURT) < 45.0)
	if here().distance_to(stranded) < 14.0:
		await approach("aaji")
		if await talk("aaji_stuck") == "help":
			follow("aaji", 1.1)
			var steps := Vector3(-52.0, 0.17, 8.6)
			goal("Walk Aaji to the dry side", steps, [], "She is holding your arm. Go round the deep part if you can.")
			await reach(steps, 2.6)
			await talk("aaji_home")
			Game.city.mark("helped_aaji")
			Game.warm("aaji", 0.3)
			Game.note("bowl")
			record.helped = true
	give_back("aaji")
	goal("Get to the Wadi court", COURT + Vector3(6.6, 0, 0), ["Through the bazaar or round by the mill"], "Chawl Wadi is south-west: past the bazaar, over the road. A parked vehicle is quicker, if you can live with the shouting.")
	await reach(COURT + Vector3(8.2, 0, 0), 5.0)


func _last_raid() -> void:
	await pass_time(1125.0, "Quarter to seven, and a gap in the rain")
	Game.pulse.rain = minf(Game.pulse.rain, 0.12)
	Game.pulse.weather_locked = true
	bring("bhau", COURT + Vector3(8.6, 0, 1.8), -PI / 2, &"fold_arms")
	bring("ronnie", COURT + Vector3(8.4, 0, -1.4), -PI / 2, &"talk")
	if Game.city.has("ira_comes"):
		bring("ira", COURT + Vector3(8.2, 0, 3.6), -PI / 2, &"phone")
	if record.get("helped"):
		bring("aaji", COURT + Vector3(8.4, 0, -3.4), -PI / 2, &"idle")
	goal("The match", COURT + Vector3(8.2, 0, 0), [], "Talk to Bhau when you are ready.")
	await approach("bhau")
	await talk("court_dry")
	await talk("rivals")
	if Game.city.has("ira_comes"):
		await talk("scout")
	var m := await _match(COURT, 0.55 if record.get("ready") else 0.65, 16)
	m.raids_total = 5
	if Game.city.has("ira_comes"):
		m.shown = "Ira: they lean the way you usually go"
	for i in 4:
		await m.one_raid(i % 2 == 0)
		await go_on()
	await talk("one_left")
	var ahead: bool = m.sim.score[0] > m.sim.score[1]
	Game.toast.emit("The last raid. %s" % ("They need it. Stop him." if ahead else "You need %d." % (m.sim.score[1] - m.sim.score[0] + 1)))
	await m.one_raid(not ahead)
	_keep_notes(m)
	var won: bool = m.sim.score[0] > m.sim.score[1]
	vars.us = m.sim.score[0]
	vars.them = m.sim.score[1]
	record.us = vars.us
	record.them = vars.them
	record.won = won
	await _leave(m)
	Game.city.clear("aarav_match_lost" if won else "aarav_match_won")
	Game.city.mark("aarav_match_won" if won else "aarav_match_lost")
	Game.pulse.weather_locked = false
	await talk("won" if won else "lost")
	Game.earn(100 if won else 30, "From the mandal's tin box")
	Game.warm("ronnie", 0.3)
	Game.warm("bhau", 0.2)
	Game.note("kabaddi")


func _cutting_chai() -> void:
	await pass_time(1270.0, "Ten past nine. The stall is still open")
	var table := spot("chai")
	bring("ronnie", table + Vector3(-1.5, 0, 0.4), PI / 2, &"talk")
	bring("chintu", table + Vector3(-0.6, 0, 1.5), PI, &"idle")
	bring("ira", table + Vector3(0.9, 0, 1.3), -2.4, &"idle")
	bring("raju", spot("chai_counter"), PI, &"interact")
	goal("Cutting chai with everyone", table, [], "Raju's stall, by the maidan corner.")
	await approach("ronnie")
	await talk("chai_all")
	await talk("notebook")
	Game.discover("analytics")
	var reads := maxi(1, int(record.get("reads", 1)))
	vars.read = int(100.0 * int(record.get("hits", 0)) / reads)
	var choice := await talk("read_high" if vars.read >= 40 else "read_low")
	Game.discover("prediction")
	if choice == "again":
		goal("One more raid. Be somebody else", spot("mat"), ["Break your own habit"], "Look at which way you went last time. Do something else. Not always the opposite: that is a habit too.")
		await reach(spot("mat"))
		var m := await _match(MAT, 0.5, 3)
		m.shown = "They are standing where the old you would go"
		await m.one_raid(true)
		vars.before = vars.read
		vars.after = int(m.sim.predictor.accuracy() * 100.0)
		var moved := m.sim.predictor.total >= 3
		await _leave(m)
		bring("ira", MAT + Vector3(-3.4, 0, 7.2), PI, &"idle")
		bring("ronnie", MAT + Vector3(-5.0, 0, 7.0), PI, &"fold_arms")
		await talk("again_better" if moved and vars.after < vars.before else "again_same")
		Game.discover("explore")
	for p: String in ["ronnie", "chintu", "ira", "raju"]:
		give_back(p)
	bring("aaji", Vector3(-31.4, 0.17, -5.9), 0.6, &"idle")
	goal("Home", spot("chawl_steps"))
	await approach("aaji")
	await talk("home_haldi" if record.get("haldi") else "home_plain")
	Game.warm("aaji", 0.2)
	give_back("aaji")
	Game.toast.emit("The College Hustle: done. The road will be talking about it tomorrow.")

extends Story
## THE WAY HOME. Ira notices. Meera decides. Then a map that looks clever, and a lamp that works.

const STOP := Vector3(-8.6, 0.17, -139.0)
const DOOR := Vector3(58.5, 0.17, -85.6)
const POLES: Array[Vector3] = [Vector3(28, 0.17, -118.6), Vector3(45, 0.17, -124.6), Vector3(64.4, 0.17, -140)]

var _road: PackedVector3Array = []
var _light := 0.0
var _company := 0.0
var _steps := 0


func _init() -> void:
	who = "ira"
	chapters = [&"_four_oclock_light", &"_the_stop", &"_her_way", &"_the_booth", &"_a_map_of_feelings", &"_what_changed"]


func _four_oclock_light() -> void:
	await pass_time(965.0, "Five past four")
	await talk("club")
	var left := {"s_canteen": ["The canteen", spot("canteen")], "s_stop": ["The bus stop", STOP], "s_band": ["Baug Circle, across the road", spot("garden")]}
	goal("Three sketches before club", spot("canteen"), left.values().map(func(v: Array) -> String: return v[0]), "Any order. The bandstand is inside the garden on the far side of Gokhale Marg.")
	var marks := {}
	var got := []
	for k: String in left:
		var ring := beacon(left[k][1], Look.MARIGOLD)
		marks[k] = ring
		own(Interactable.make(ring, left[k][1], "Sketch this", func() -> void: got.append(k), 3.0, func() -> bool: return k not in got))
	var seen := 0
	while seen < 3:
		await until(func() -> bool: return got.size() > seen)
		var k: String = got[seen]
		seen += 1
		marks[k].visible = false
		await act(&"phone", 1.4)
		aside(k)
		tick(left.keys().find(k))
		for other: String in left:
			if other not in got:
				Game.goal.at = left[other][1]
	for r: Node3D in marks.values():
		douse(r)
	await wait(4.0)
	Game.note("heat")
	goal("Coding club", spot("lecture"), [], "The lecture hall is under the clock tower.")
	await reach(spot("lecture"), 5.0)


func _the_stop() -> void:
	await pass_time(1128.0, "Club ran late  ·  6:48")
	var meera := bring("meera", STOP + Vector3(-0.5, 0, 3.0), PI / 2, &"phone")
	var man := extra("bystander", STOP + Vector3(-0.4, 0, 1.7), 0.2, &"idle")
	extra("x_clerk", STOP + Vector3(-0.4, 0, -2.2), PI / 2, &"phone")
	extra("x_student", STOP + Vector3(-0.5, 0, -3.4), PI / 2, &"phone")
	goal("Home, on the 169", STOP)
	await until(func() -> bool: return here().distance_to(STOP) < 15.0)
	aside("notice")
	meera.post(STOP + Vector3(-0.5, 0, 4.3), PI / 2, &"idle")
	man.post(STOP + Vector3(-0.4, 0, 3.2), 0.2, &"talk")
	await reach(STOP + Vector3(0, 0, 1.0), 4.5, false)
	var choice := await talk("stop")
	record.first = choice
	if choice == "booth":
		goal("Tell the bus controller", spot("booth"), [], "The booth is down Gokhale Marg, before the next junction. It has a light on.")
		bring("kadam", spot("booth"), PI / 2, &"idle")
		await approach("kadam")
		await talk("kadam_call")
		follow("kadam", 1.6)
		goal("Back to the stop, together", STOP)
		await reach(STOP + Vector3(0, 0, 2.0), 5.0, false)
		_walk_off(man)
		await talk("after_booth")
	else:
		_walk_off(man)
	record.offer = choice


## Three people are looking at him now. He discovers that he is somewhere else.
func _walk_off(man: Person) -> void:
	aside("leaves")
	var away := create_tween()
	man.actor.rotation.y = PI
	man.actor.locomote(1.5)
	away.tween_property(man, "global_position", STOP + Vector3(0.0, 0, -42.0), 28.0)
	away.tween_callback(man.queue_free)


func _her_way() -> void:
	if here().distance_to(STOP) > 30.0:  # picked up again later
		put_player(STOP, PI)
	bring("meera", STOP + Vector3(-0.5, 0, 4.3), PI / 2, &"idle")
	bring("kadam", spot("booth"), PI / 2, &"idle")
	await talk("routes")
	var quick := _path([STOP, Vector3(27, 0, -120), DOOR])
	_road = _path([STOP, spot("booth"), DOOR])
	hud.map.routes = [{"points": quick, "color": Color(Look.RED, 0.8), "width": 3.0}, {"points": _road, "color": Look.GREEN, "width": 4.0}]
	follow("meera", 1.2)
	goal("Walk with Meera to the booth", spot("booth"), ["The way she wants to go"], "Down Gokhale Marg. The green line on the map. The red one is the phone's idea.")
	var asked := false
	var talked := 0
	while here().distance_to(spot("booth")) > 4.0:
		_measure()
		if not asked and here().x > 17.0 and here().z < -96.0:
			asked = true
			record.lane = await talk("lane")
			goal("Back to the road, with Meera", spot("booth"), ["The way she wants to go"], "The booth, on Gokhale Marg.")
		if talked == 0 and here().distance_to(STOP) > 14.0:
			talked = 1
			aside("walk1")
		elif talked == 1 and here().distance_to(STOP) > 30.0:
			talked = 2
			aside("walk2")
		await get_tree().process_frame
		await go_on()
	tick(0)


func _path(stops: Array) -> PackedVector3Array:
	var out := PackedVector3Array()
	for i in stops.size() - 1:
		out.append_array(Game.planner.path(stops[i], stops[i + 1]))
	return out


## What the walk was like: how near the closest working lamp was, and how many other people were about.
func _measure() -> void:
	if Engine.get_process_frames() % 30:
		return
	_steps += 1
	var lamp := INF
	for l: Array in Game.plan.lamps:
		lamp = minf(lamp, Vector2(l[0] - here().x, l[1] - here().z).length())
	_light += 1.0 if lamp < 15.0 else 0.0
	_company += world.crowd.strangers.filter(func(p: Person) -> bool: return p.global_position.distance_to(here()) < 25.0).size()


func _the_booth() -> void:
	if here().distance_to(spot("booth")) > 30.0:
		put_player(spot("booth") + Vector3(1.0, 0, 2.0))
	bring("meera", spot("booth") + Vector3(0.4, 0, 2.0), PI, &"idle")
	bring("kadam", spot("booth") + Vector3(0.3, 0, 0.3), 0.6, &"talk")
	goal("Kadam Madam's booth", spot("booth"))
	await approach("kadam")
	await talk("booth")
	record.report = await talk("booth2")
	Game.city.mark("met_meera")
	give_back("kadam")
	follow("meera", 1.2)
	goal("See Meera home", DOOR, [], "Along the front of the block. Lights all the way.")
	while here().distance_to(DOOR) > 3.4:
		_measure()
		await get_tree().process_frame
		await go_on()
	bring("meera", DOOR + Vector3(0.6, 0, -0.5), 0.0, &"idle")
	await talk("home")
	record.light = _light / maxf(1.0, _steps)
	record.company = _company / maxf(1.0, _steps)
	give_back("meera")
	await wait(1.0)
	aside("think")
	Game.warm("meera", 0.4)
	Game.warm("kadam", 0.2)
	Game.discover("routes")
	Game.toast.emit("That walk: a working lamp nearby %d%% of the way, about %d other people around." % [int(record.light * 100.0), roundi(record.company)])
	await wait(4.0)


func _a_map_of_feelings() -> void:
	await pass_time(960.0, "Next day  ·  four o'clock", 1)
	var table := spot("quad")
	bring("aarav", table + Vector3(-1.2, 0, 0.6), 1.2, &"talk")
	bring("meera", table + Vector3(1.2, 0, 0.8), -1.4, &"idle")
	goal("Coding club, in the quad today", table)
	await approach("aarav")
	await talk("club2")
	await talk("open")
	var lab := MapLab.new()
	lab.data = ReportMap.new(Game.plan, Game.city.has("lane_lights"))
	Game.goal["busy"] = true
	player().mode = Player.Mode.BUSY
	world.add_child(lab)
	own(lab)
	record.map = await lab.closed
	player().mode = Player.Mode.WALK
	Game.goal.erase("busy")
	await go_on()
	Game.discover("bias")
	var m: Dictionary = record.map
	if m.blur:
		await talk("lab_blur")
	else:
		await talk("lab_noblur")
		m.blur = true
	Game.discover("consent")
	give_back("aarav")
	bring("kadam", spot("booth"), PI / 2, &"talk")
	bring("sunita_tai", spot("booth") + Vector3(0.7, 0, 1.6), PI, &"talk")
	goal("Show the map to the people on it", spot("booth"), [], "Kadam Madam's booth, down Gokhale Marg.")
	await approach("kadam")
	var honest: bool = m.lamps and (m.people or m.reports)
	if m.reports and not m.lamps and not m.people:
		await talk("lab_reports")
	elif honest:
		await talk("lab_good")
	else:
		await talk("lab_mixed")
	record.honest = honest


func _what_changed() -> void:
	bring("sunita_tai", spot("society_gate"), PI, &"talk")
	var officer := extra("x_clerk", spot("society_gate") + Vector3(1.4, 0, -0.6), -2.0, &"fold_arms")
	officer.display = "Ward officer"
	goal("Sunita Tai's meeting", spot("society_gate"), [], "Saraswati Society, on the north side of the old block.")
	await approach("sunita_tai")
	var ask := await talk("meeting")
	give_back("sunita_tai")
	if ask == "lamps":
		await _pole_numbers()
		await _lights_on()
	else:
		Game.city.mark("app_only")
		await pass_time(1170.0, "That evening")
		bring("meera", Vector3(29.0, 0.17, -86.4), 0.0, &"phone")
		goal("Meera is at the top of the lane", Vector3(29.0, 0.17, -86.4))
		await approach("meera")
		await talk("dark")
		if await talk("dark2") == "fix":
			await talk("dark_fix")
			Game.city.clear("app_only")
			await _pole_numbers()
			await _lights_on()
		else:
			aside("end_app")
			give_back("meera")
	Game.discover("tools")
	await wait(5.0)
	Game.toast.emit("The Way Home: done. The garden lane is %s." % ("lit" if Game.city.has("lane_lights") else "still dark. Sunita Tai has a tenth letter if you want it"))


func _pole_numbers() -> void:
	aside("poles")
	goal("Read the numbers off the dead lamps", POLES[0], ["Garden gate", "North path", "Back road"], "They are stencilled on the poles round Baug Circle, inside the lane.")
	for i in 3:
		Game.goal.at = POLES[i]
		await use("Read the pole number", POLES[i], 2.6, &"phone")
		Game.toast.emit("Pole %s" % ["BC/114", "BC/117", "BC/121"][i])
		tick(i)


func _lights_on() -> void:
	await pass_time(1172.0, "Four days and eleven phone calls later", 4)
	Game.city.mark("lane_lights")
	Game.city.regard(0.1)
	bring("meera", spot("garden") + Vector3(0.8, 0, 0.4), 0.3, &"idle")
	extra("x_worker", spot("garden") + Vector3(4.0, 0, 2.0), -1.2, &"interact")
	extra("x_elder", spot("garden") + Vector3(-3.4, 0, 1.4), 1.0, &"talk")
	extra("x_aunty", spot("garden") + Vector3(-2.6, 0, 2.4), -2.2, &"talk")
	goal("Walk the garden lane", spot("garden"), [], "Into Baug Circle. You will see it from the road.")
	await reach(spot("garden"), 4.0)
	await talk("lit")
	aside("lit2")
	await wait(4.0)
	aside("end")
	give_back("meera")
	var before := ReportMap.new(Game.plan)
	var after := ReportMap.new(Game.plan, true)
	var lane := ReportMap.cell_at(45, -126)
	record.before = before.cells[lane].truth
	record.after = after.cells[lane].truth

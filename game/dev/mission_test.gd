extends Node
## Plays every mission start to finish in the real world scene, through the real prompts and choices.
## godot --path game -- --missions=/abs/dir

var dir := ""
var world: Node3D
var hud: Hud
var p: Player
var _failures := 0


func _ready() -> void:
	_run.call_deferred()


func check(ok: bool, what: String) -> void:
	print("  ", "ok   " if ok else "FAIL ", what)
	_failures += 0 if ok else 1


func wait(s: float) -> void:
	await get_tree().create_timer(s).timeout


func shot(label: String) -> void:
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png("%s/mission_%s.png" % [dir, label])


func press(action: String) -> void:
	for down: bool in [true, false]:
		var e := InputEventAction.new()
		e.action = action
		e.pressed = down
		Input.parse_input_event(e)
		await wait(0.06)


## Wait for a question, then answer it. Returns false if nobody asked.
func answer(i: int, patience := 20.0) -> bool:
	var t := 0.0
	while not hud.busy():
		await get_tree().process_frame
		t += get_process_delta_time()
		if t > patience:
			return false
	await wait(0.15)
	hud.chosen.emit(i)
	await wait(0.1)
	return true


func go(at: Vector3) -> void:
	p.global_position = at + Vector3.UP * 0.15
	p.velocity = Vector3.ZERO
	await wait(0.35)


## Stand beside someone and press the interact key, as a player would.
func greet(id: String) -> bool:
	var who: Person = world.crowd.named[id]
	for side: Vector3 in [Vector3(0, 0, 1.5), Vector3(1.5, 0, 0), Vector3(-1.5, 0, 0), Vector3(0, 0, -1.5)]:
		await go(who.global_position + side)
		if p.target and p.target.label.ends_with(who.display):
			await press("interact")
			return true
	print("    could not reach ", id, ", prompt was ", p.target.label if p.target else "none")
	return false


func use(label: String) -> bool:
	for k in 30:
		if p.target and p.target.label.begins_with(label):
			await press("interact")
			return true
		await wait(0.05)
	print("    wanted '", label, "', prompt was ", p.target.label if p.target else "none", ", player ", p.global_position.snapped(Vector3.ONE * 0.1), " mode ", p.mode)
	for i: Interactable in get_tree().get_nodes_in_group(&"interactables"):
		if i.label.begins_with(label):
			print("      one is at ", i.global_position.snapped(Vector3.ONE * 0.1), " radius ", i.radius, " usable ", i.can_use())
	return false


func until(test: Callable, patience: float) -> bool:
	var t := 0.0
	while not test.call():
		await get_tree().process_frame
		t += get_process_delta_time()
		if t > patience:
			return false
	return true


func _run() -> void:
	DirAccess.make_dir_recursive_absolute(dir)
	await wait(1.5)
	Game.cast_id = "aarav"
	Game.missions.clear()
	Game.concepts.clear()
	if get_tree().current_scene.has_method(&"_go"):  # a stray key press may have started the game already
		get_tree().current_scene._go(false)
	await wait(3.0)
	world = get_tree().current_scene
	hud = world.hud
	p = Game.player
	Game.pulse.weather_locked = true
	Game.pulse.rain = 0.0
	Game.pulse.minute = 1000.0
	if "--street" in OS.get_cmdline_user_args():
		await _living_street()
		print("FAILED: %d" % _failures if _failures else "ALL PASSED")
		get_tree().quit(1 if _failures else 0)
		return
	await _small_things()
	await _dabba()
	await _signal()
	await _cricket()
	await _vadapav()
	await _saving()
	print("FAILED: %d" % _failures if _failures else "ALL PASSED")
	get_tree().quit(1 if _failures else 0)


## Everything the open world offers outside missions. `--missions=/abs/dir --street`
func _living_street() -> void:
	print("people have days")
	Game.pulse.weather_locked = true
	Game.pulse.rain = 0.0
	var found := {}
	for hour: float in [7.2, 12.4, 17.9, 20.2]:
		Game.skip_to(hour * 60.0)
		await wait(0.4)
		for id: String in ["ronnie", "ira", "kabir", "aaji", "zoya", "prakash_kaka", "chintu"]:
			found.get_or_add(id, {})[Game.lives.where(id)] = true
		for spot: String in {7.2: ["chai"], 12.4: ["canteen"], 17.9: ["katta"], 20.2: ["promenade"]}[hour]:
			var at := Game.place(spot)
			await go(at + Vector3(2.6, 0.1, 2.6))
			p.rig.yaw = 0.75
			await wait(1.4)
			var here: Array = world.crowd.named.values().filter(func(q: Person) -> bool: return q.visible and q.global_position.distance_to(at) < 7.0).map(func(q: Person) -> String: return q.display)
			print("     %s at %s: %s" % [Game.plan.places[spot][0], Game.pulse.clock_text(), ", ".join(here)])
			await shot("day_%02d_%s" % [int(hour), spot])
	check(found.values().all(func(v: Dictionary) -> bool: return v.size() >= 2), "everyone checked was in at least two places")
	print("city notes")
	Game.notes.clear()
	await go(Game.place("koli_lane") + Vector3(0.5, 0, 0))
	await wait(1.2)
	check(Game.notes.has("koli"), "standing in Koliwada finds its note")
	await shot("koliwada")
	print("drains")
	for g: Vector3 in StreetLife.GRATES:
		await go(g + Vector3(0.7, 0, 0.4))
		await use("Clear the drain")
		await wait(0.2)
		await until(func() -> bool: return p.mode == Player.Mode.WALK, 5.0)
	check(Game.city.has("drains_clear") and Game.pulse.drains == 1.0, "five grates cleared, and the simulation knows")
	print("bus")
	await go(Game.place("bus_dadar"))
	var purse := Game.money
	var clock := Game.pulse.day * 1440.0 + Game.pulse.minute
	check(await use("Wait for a bus"), "the stop offers a bus")
	await answer(1)
	await wait(3.5)
	check(p.global_position.distance_to(Game.place("bus_sea")) < 5.0 and Game.money == purse - 6, "six rupees to the sea face")
	check(Game.pulse.day * 1440.0 + Game.pulse.minute > clock + 10.0, "and it took some of the day")
	print("somebody else's auto")
	var trust := Game.city.trust
	for back: bool in [false, true]:
		var at := Vector3(85.7, 0.3, 15.5) if back else Vector3(85.7, 0.3, 12.0)
		await go(at + Vector3(-1.6, 0, 0))
		await wait(0.4)
		if p.near_vehicle:
			p.enter_vehicle(p.near_vehicle)
		await wait(0.6)
		check(not world.street._ride.is_empty(), "the owner notices")
		if not back:
			await shot("joyride")
			p.vehicle.global_position += Vector3(0, 0, -70)
		await wait(0.3)
		p.vehicle.velocity = Vector3.ZERO
		p.vehicle.speed = 0.0
		p.leave_vehicle()
		if back:
			await wait(0.6)
			check(Game.city.has("returned_auto"), "bringing it back is remembered")
		else:
			await wait(16.0)
			check(Game.city.has("helped_joyride") and Game.city.trust < trust, "dumping it costs trust and a fine")
	print("lost property")
	world.street._lose_something()
	if world.street._lost == null:
		world.street._lose_something()
	if world.street._lost:
		await go(world.street._lost.global_position + Vector3(0.5, 0, 0.3))
		await use("Somebody dropped")
		await wait(1.0)
		var owner_id: String = StreetLife.LOST[world.street._carrying][0]
		check(world.street._carrying >= 0, "picked up something of %s's" % owner_id)
		Game.skip_to(1030.0)
		await wait(0.5)
		if not world.crowd.named[owner_id].gone:
			var warm := float(Game.friends.get(owner_id, 0.0))
			await greet(owner_id)
			await answer(0)
			check(world.street._carrying < 0 and float(Game.friends[owner_id]) > warm, "and gave it back")
	print("terrace, photograph, home")
	await go(Vector3(8.6, 0.2, 30.6))
	check(await use("Up to the terrace"), "the stairs are open")
	await wait(2.0)
	check(p.global_position.y > 20.0 and p.is_on_floor() and Game.notes.has("terrace"), "standing on a roof (%.1f m up)" % p.global_position.y)
	p.rig.yaw = 1.9
	await wait(0.5)
	await shot("terrace")
	var snaps := [0]
	world.street.photographed.connect(func(_s: Array) -> void: snaps[0] += 1)
	await press("photo")
	await wait(0.6)
	check(snaps[0] == 1 and world.hud._root.visible, "a photograph, and the screen comes back")
	await use("Back down")
	await wait(1.5)
	await go(Game.place("chawl_steps") + Vector3(0.2, 0, 0.5))
	world.street._indoors()
	await answer(0)
	await wait(2.5)
	check(absf(Game.pulse.minute - 390.0) < 12.0, "slept till half past six (%s)" % Game.pulse.clock_text())
	print("other lives")
	for id: String in ["zoya", "aaji", "aarav"]:
		await world.become(id)
		await wait(0.6)
		check(Game.cast_id == id and p.actor.cast_id == id and not world.crowd.named.has(id) and p.is_on_floor(), "lived a moment as %s, at %s" % [id, p.global_position.snapped(Vector3.ONE)])


func _small_things() -> void:
	print("street life")
	check(await greet("raju"), "can greet Raju")
	check(await answer(0), "he talks")
	await answer(0)
	await wait(0.3)
	check(p.mode == Player.Mode.WALK, "conversation lets go of the player")
	var money := Game.money
	await go(Vector3(-14.4, 0.17, 5.3))
	check(await use("Cutting chai"), "chai is for sale")
	await wait(0.5)
	check(Game.money == money - 12, "and costs twelve rupees")
	await until(func() -> bool: return p.mode == Player.Mode.WALK, 6.0)
	await go(Vector3(9.4, 0.17, -5.2))
	check(await use("Eat a vada pav"), "vada pav is for sale")
	await wait(0.5)
	await until(func() -> bool: return p.mode == Player.Mode.WALK, 6.0)
	await go(Vector3(-28.0, 0.17, 8.0))
	if await use("Sit"):
		await wait(1.5)
		await shot("katta")
		Controls.stick = Vector2(0, 1)
		await wait(0.5)
		Controls.stick = Vector2.ZERO
	check(p.mode == Player.Mode.WALK, "can sit on the katta and get up")
	await go(Vector3(-50.6, 0.2, 62.0))
	var ball := get_tree().get_first_node_in_group(&"football") as RigidBody3D
	ball.global_position = Vector3(-31.0, 0.4, 64.0)
	ball.linear_velocity = Vector3.ZERO
	await wait(0.6)
	await go(Vector3(-32.0, 0.2, 64.0))
	p.actor.rotation.y = PI / 2
	money = Game.money
	await press("kick")
	await wait(2.0)
	check(Game.money > money, "a kicked ball scores in the goal (ball at %s)" % ball.global_position.snapped(Vector3.ONE * 0.1))


func _dabba() -> void:
	print("dabba run")
	if not await greet("vitthal"):
		check(false, "can greet Vitthal")
		return
	await answer(0)
	check(await answer(0), "he offers the tray")
	await wait(0.6)
	check(world.mission != null and p.carrying != null, "player is carrying the tray")
	var m: Node = world.mission
	await shot("dabba")
	for i in range(1, 7):
		await go(m.stops[i] + Vector3(0.5, 0, 0.5))
		check(await use("Deliver"), "door %d takes its lunch" % i)
	await wait(1.0)
	check(p.carrying == null, "tray is handed back")
	await shot("dabba_result")
	check(await until(func() -> bool: return Game.missions.has("dabba"), 20.0), "run is recorded")
	var r: Dictionary = Game.missions.get("dabba", {})
	check(r.get("best", 9e9) <= r.get("yours", 0.0) + 0.1, "shortest route is no longer than the player's (%.0f, %.0f)" % [r.get("best", 0), r.get("yours", 0)])


func _signal() -> void:
	print("signal")
	if not await greet("shinde"):
		check(false, "can greet Shinde")
		return
	await answer(0)
	check(await answer(0), "he hands over the switch")
	await go(Vector3(-8.6, 0.17, -8.6))
	var before: String = Game.traffic.sim.phase
	check(await use("Change the light"), "the switch is there")
	await wait(3.5)
	check(Game.traffic.sim.phase != before, "pressing it changes who has green")
	await shot("signal")
	for k in 5:
		await wait(11.0)
		await press("interact")
	check(await answer(0, 40.0), "shift ends")
	check(await answer(0, 90.0), "the box finishes practising")
	check(await answer(0), "he answers who the box forgets")
	check(await until(func() -> bool: return Game.missions.has("signal"), 5.0), "result is recorded")
	var r: Dictionary = Game.missions.get("signal", {})
	check(r.get("learned", 9.0) < r.get("timer", 0.0), "learned control beats the timer here too (%.2f, %.2f)" % [r.get("learned", 0), r.get("timer", 0)])
	await shot("signal_result")
	check(world.use_learned_signal, "and now runs the real crossing")


func _cricket() -> void:
	print("cricket")
	if not await greet("chintu"):
		check(false, "can greet Chintu")
		return
	await answer(0)
	check(await answer(0), "captain agrees")
	await wait(2.2)
	var m: Node = world.mission
	check(m != null and p.rig.overriding, "camera moves behind the batter")
	await shot("cricket")
	var swings := 0
	var snapped := false
	while is_instance_valid(m) and not hud.busy():
		if m._ball and is_instance_valid(m._ball) and m._ball.visible and not m._swung:
			var z: float = m._ball.global_position.z - 36.0
			Controls.stick = Vector2(clampf(-(m._ball.global_position.x + 40.0 - m._side + 0.3), -1, 1), 0)
			if z < -6.6:
				swings += 1
				await press("jump" if swings % 2 else "interact")
				if not snapped:
					snapped = true
					await wait(0.12)
					await shot("cricket_shot")
		await get_tree().process_frame
	Controls.stick = Vector2.ZERO
	check(swings > 0, "player faced and swung at %d balls" % swings)
	check(await answer(0), "Zoya has the last word")
	check(await until(func() -> bool: return Game.missions.has("cricket"), 5.0), "score is recorded: %s" % Game.missions.get("cricket"))
	await wait(0.3)
	check(p.mode == Player.Mode.WALK and not p.rig.overriding, "player gets the camera back")


func _vadapav() -> void:
	print("vada pav")
	if not await greet("anand"):
		check(false, "can greet Anand")
		return
	await answer(0)
	check(await answer(0), "he agrees to a split")
	for day in 3:
		if day == 1:
			check(await answer(0, 30.0), "the ledger is offered on day two")
		var ok := await until(func() -> bool: return world.mission != null and is_instance_valid(world.mission._tub) and world.mission._tub.is_inside_tree(), 25.0)
		if not ok:
			check(false, "trays appear on day %d" % (day + 1))
			return
		var tub: Interactable = world.mission._tub
		await go(tub.global_position + Vector3(0.2, 0, 0.6))
		var want := 8 if day == 0 else clampi(roundi(Game.demand.predict({"rain": Game.pulse._mean(Game.pulse.forecast, 16, 21), "match": 1.0 if Game.pulse.has_match(Game.pulse.day) else 0.0, "weekend": 1.0 if Game.pulse.is_weekend() else 0.0}) / 40.0), 1, 20)
		for k in want:
			await use("Add a tray")
		check(world.mission.trays == want, "loaded %d trays on day %d" % [want, day + 1])
		if day == 1:
			await wait(2.0)
			await shot("vadapav")
		await go(world.mission._bell.global_position + Vector3(-0.3, 0, 0.6))
		check(await use("Open the stall"), "opens the stall on day %d" % (day + 1))
		check(await answer(0, 40.0), "day %d is sold through" % (day + 1))
	check(await answer(0, 20.0), "Anand settles up")
	check(await until(func() -> bool: return Game.missions.has("vadapav"), 10.0), "ledger is recorded")
	for r: Dictionary in Game.missions.get("vadapav", {}).get("rounds", []):
		print("    made %d wanted %d ledger %d profit %d" % [r.made, r.wanted, r.guess, r.profit])


func _saving() -> void:
	print("saving")
	await go(Vector3(20, 0.17, -6.5))
	check(Game.save_game(), "saves")
	var money := Game.money
	var known := Game.concepts.size()
	Game.money = 0
	Game.concepts = {}
	var at: Variant = Game.load_game()
	check(at is Vector3 and (at as Vector3).distance_to(p.global_position) < 0.6, "comes back to the same spot")
	check(Game.money == money and Game.concepts.size() == known and known >= 8, "with the same rupees and %d discoveries" % known)
	world.phone.toggle("journal")
	await get_tree().create_timer(0.4, true).timeout
	await shot("journal")
	for id: String in ["optimise", "reward"]:
		world.phone._open_concept = id
		world.phone._draw_tab()
		await get_tree().create_timer(0.3, true).timeout
		await shot("journal_" + id)
	for tab: String in ["pulse", "map", "settings"]:
		world.phone._open_concept = ""
		world.phone._tab = tab
		world.phone._draw_tab()
		await get_tree().create_timer(0.3, true).timeout
		await shot("phone_" + tab)
	world.phone.toggle()

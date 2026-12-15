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
	get_tree().current_scene._go(false)
	await wait(3.0)
	world = get_tree().current_scene
	hud = world.hud
	p = Game.player
	Game.pulse.weather_locked = true
	Game.pulse.rain = 0.0
	Game.pulse.minute = 1000.0
	await _small_things()
	await _dabba()
	await _signal()
	await _cricket()
	await _vadapav()
	await _saving()
	print("FAILED: %d" % _failures if _failures else "ALL PASSED")
	get_tree().quit(1 if _failures else 0)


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

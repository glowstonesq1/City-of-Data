class_name KabaddiMatch
extends Node3D
## Puts KabaddiSim on a real court: bodies, camera, breath, crowd. `await match.play(6)` or `await match.one_raid(true)`.

const TEAM := ["", "x_student", "x_worker", "x_clerk", "x_boy"]  ## the first is the player
const RIVALS := ["x_worker", "x_clerk", "x_student", "x_worker", "x_student"]

var sim := KabaddiSim.new()
var world: Node3D
var centre := Vector3.ZERO
var rival_name := "Them"
var mates: Array = TEAM.duplicate()
var shown := ""  ## extra line under the score, such as a scouting tip
var raids_done := 0
var raids_total := 0
var log: Array[Dictionary] = []
var _us: Array[Actor] = []
var _them: Array[Actor] = []
var _crowd: Array[Actor] = []
var _act: StringName = &""
var _chant := 0.0
var _word := Label3D.new()
var _running := false
var _height := 0.24


func setup(where: Vector3, skill: float, spectators := 8) -> void:
	centre = Vector3(where.x, 0.0, where.z)
	sim.skill = skill
	world.crowd.kabaddi_paused = true
	var p := _player()
	p.put_down()
	p.mode = Player.Mode.BUSY
	p.set_physics_process(false)
	for i in KabaddiSim.PLAYERS:
		_us.append(p.actor if i == 0 else _body(mates[i], Color(1.0, 0.72, 0.42)))
		_them.append(_body(RIVALS[i], Color(0.50, 0.68, 1.0)))
	for k in spectators:
		var a := _body(["x_student", "x_girl", "x_boy", "x_elder", "x_aunty", "x_worker", "x_clerk", "x_nurse"][k % 8], Color.WHITE)
		var s := 1.0 if k % 2 else -1.0
		a.position = centre + Vector3(-5.6 + (k / 2) * 1.5 + randf() * 0.4, 0.17, s * (5.9 + randf() * 0.5))
		a.rotation.y = PI if s > 0 else 0.0
		_crowd.append(a)
	_word.text = "कबड्डी"
	_word.font = Look.bold()
	_word.font_size = 64
	_word.pixel_size = 0.005
	_word.outline_size = 16
	_word.modulate = Look.MARIGOLD
	_word.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	add_child(_word)
	_word.visible = false
	p.rig.overriding = true
	if world.hud.touch:
		world.hud.touch.playing = true
	Game.goal["busy"] = true
	sim.start_raid(true)
	sim.live = false
	_pose(0.0)
	p.rig.camera.global_transform = p.rig.override_view


func _player() -> Player:
	return Game.player as Player


func _body(cast: String, tint: Color) -> Actor:
	var a := Actor.new()
	a.cast_id = cast
	add_child(a)
	if tint != Color.WHITE:
		a.tint_outfit(tint)
	return a


func close() -> void:
	var p := _player()
	p.rig.overriding = false
	p.actor.position = Vector3.ZERO
	p.global_position = centre + Vector3(-5.4, 0.3, 0)
	p.velocity = Vector3.ZERO
	p.set_physics_process(true)
	p.mode = Player.Mode.WALK
	world.crowd.kabaddi_paused = false
	if world.hud.touch:
		world.hud.touch.playing = false
	Game.goal.erase("busy")
	Game.objective_changed.emit("", "")
	queue_free()


## Alternate raids, ours first.
func play(raids: int) -> void:
	raids_total = raids
	for i in raids:
		await one_raid(i % 2 == 0)


func one_raid(ours: bool) -> Dictionary:
	raids_done += 1
	sim.start_raid(ours)
	sim.live = false
	for i in 25:  # everyone walks to their place
		_pose(get_process_delta_time())
		await get_tree().process_frame
	Sound.play("whistle", centre, -4.0)
	Game.toast.emit("Your raid. Touch someone and get home." if ours else "%s raid. Catch him before he gets back." % rival_name)
	await get_tree().create_timer(0.5, false).timeout
	_act = &""
	sim.live = true
	_running = true
	while sim.live:
		await get_tree().process_frame
	_running = false
	_word.visible = false
	log.append(sim.last)
	var line := _verdict()
	Game.objective_changed.emit("कबड्डी · %d – %d" % sim.score, line)
	Sound.play("whistle", centre, -2.0, 1.1)
	var good: bool = (sim.last.gained > 0) == ours if sim.last.home else not ours
	if good:
		Sound.play("cheer", centre, 2.0)
	for a in _crowd:
		a.play(&"cheer" if good and randf() < 0.8 else &"idle", 0.2, randf_range(0.9, 1.2))
	for a in (_us if good else _them):
		a.play(&"cheer", 0.2)
	await get_tree().create_timer(2.0, false).timeout
	return sim.last


func _verdict() -> String:
	var l := sim.last
	var name_of := "You" if l.ours else "Their raider"
	if not l.home:
		return "%s %s. %s" % [name_of, {"held": "could not get away", "out of breath": "ran out of breath", "stepped out": "stepped out", "never crossed the baulk line": "never crossed the baulk line"}[l.why], "Point to them." if l.ours else "Point to you!"]
	if l.gained == 0:
		return "Home, and nothing to show for it."
	return "%s got home with %d%s." % [name_of, l.gained, ", bonus line included" if l.bonus else ""]


func _unhandled_input(event: InputEvent) -> void:
	if not _running:
		return
	if event.is_action_pressed("interact"):
		_act = &"hand"
		get_viewport().set_input_as_handled()
	elif event.is_action_pressed("jump"):
		_act = &"foot"
		get_viewport().set_input_as_handled()


func _process(delta: float) -> void:
	if _running:
		var stick := Controls.move()
		sim.step(minf(delta, 0.05), Vector2(-stick.y, stick.x), _act, Controls.held("sprint"))
		_act = &""
		_listen()
		_chant -= delta
		if _chant <= 0.0 and sim.raider.pos.x * sim.side > 0.0:
			_chant = 0.40
			Sound.play("voice_%d" % (int(sim.clock * 2.5) % 2), _at(sim.raider), -11.0, 1.25)
			_word.visible = not _word.visible
		if Engine.get_process_frames() % 6 == 0:
			_board()
	_pose(delta)


func _board() -> void:
	var full := int(ceilf(sim.clock / KabaddiSim.BREATH * 12.0))
	var state := "%d holding you: push for the line, keep tapping!" % sim.holders() if sim.holders() and sim.side == 1 else ("%d holding. Hang on!" % sim.holders() if sim.holders() else ("%d touched. Get home!" % sim.tags() if sim.tags() and sim.side == 1 else ("Cross the baulk line (first white line)" if sim.side == 1 and not sim.crossed else "")))
	Game.objective_changed.emit("कबड्डी · %d – %d%s" % [sim.score[0], sim.score[1], "    raid %d of %d" % [raids_done, raids_total] if raids_total else ""], "Breath  %s%s\n%s%s" % ["|".repeat(full * 2), "·".repeat(12 - full), state, "\n" + shown if shown and sim.side == 1 else ""])


func _listen() -> void:
	for e: Array in sim.events:
		match e[0]:
			"reach":
				_actor_of(sim.raider).play_once(&"slide" if e[1] else &"interact", 2.4)
			"touch":
				Sound.play("kick", _at(e[1]), -2.0, 1.4)
				_player().rig.shake = 0.25
			"grab":
				Sound.play("thud", _at(sim.raider), -3.0)
				_player().rig.shake = 0.5
			"struggle":
				Sound.play("step_1", _at(sim.raider), -6.0, 0.8)
			"bonus":
				Game.toast.emit("Bonus line! One extra if you get home." if sim.side == 1 else "He has the bonus line.")
			"all_out":
				Game.toast.emit("ALL OUT! Two extra points.")
	sim.events.clear()


func _at(b: KabaddiSim.Body) -> Vector3:
	return centre + Vector3(b.pos.x, _height, b.pos.y)


func _actor_of(b: KabaddiSim.Body) -> Actor:
	var i := sim.us.find(b)
	return _us[i] if i >= 0 else _them[sim.them.find(b)]


func _pose(delta: float) -> void:
	for t in 2:
		var team: Array = [sim.us, sim.them][t]
		var actors: Array[Actor] = [_us, _them][t]
		for i in team.size():
			var b: KabaddiSim.Body = team[i]
			var a := actors[i]
			var at := _at(b)
			if b.out:  # sit out beside the end line
				at = centre + Vector3((-7.6 if t == 0 else 7.6), 0.17, -2.4 + i * 1.2)
			if t == 0 and i == 0:
				_player().global_position = _player().global_position.lerp(at, 1.0 if _running else 1.0 - exp(-6.0 * delta)) if delta > 0.0 else at
				a.position = Vector3.ZERO
			else:
				a.position = a.position.lerp(at, 1.0 if _running and not b.out else 1.0 - exp(-6.0 * delta)) if delta > 0.0 else at
			a.rotation.y = lerp_angle(a.rotation.y, (PI / 2 - b.face) if not b.out else (PI / 2 if t == 0 else -PI / 2), 0.3)
			if not _running:
				continue
			if b.out:
				a.play(&"idle")
			elif b.holding:
				a.play(&"push", 0.1, 1.4)
			elif b.lunge > 0.0:
				a.play(&"slide", 0.08, 1.6)
			elif b.reach <= 0.0:
				var v := b.vel.length()
				if v > 2.4:
					a.locomote(v)
				else:
					a.play(&"crouch", 0.18, 1.0 + v * 0.4)
	_word.position = _at(sim.raider) + Vector3.UP * 2.15
	var look_x := clampf((sim.raider.pos.x if sim.side == 1 else sim.chosen.pos.x), -5.0, 5.0)
	var eye := centre + Vector3(look_x - 5.0, 3.5, clampf(sim.raider.pos.y, -4, 4) * 0.55)
	_player().rig.override_view = Transform3D(Basis(), eye).looking_at(centre + Vector3(look_x + 1.9, 0.6, sim.raider.pos.y * 0.65), Vector3.UP)

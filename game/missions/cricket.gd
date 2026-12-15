extends Mission
## Six balls against Zoya. Move across the crease, time the shot. She is a bandit learner: she finds what troubles you.

const CENTRE := Vector3(-40, 0.18, 36)
const CREASE := Vector3(-0.05, 0, -8.9)
const KINDS := {  # flight seconds, bounce point z, height at the bat, name
	"yorker": [0.95, -7.9, 0.14, "full and straight"], "length": [1.12, -4.4, 0.62, "good length"], "bouncer": [0.98, -1.2, 1.45, "short and rising"]}

var value := {"yorker": 0.4, "length": 0.4, "bouncer": 0.4}  ## Zoya's estimate of how well each ball works on you
var epsilon := 0.30
var runs := 0
var balls := 0
var target := 0
var out := false
var _ball: Node3D
var _batter: Player
var _bowler: Actor
var _bat: BoneAttachment3D
var _side := 0.0
var _swung := false
var _swing_time := -9.0
var _swing_dir := Vector2.ZERO
var _lofted := false
var _field: Array[Actor] = []
var _log: Array[String] = []


func begin() -> void:
	id = "cricket"
	if Game.pulse.rain > 0.35:
		Game.say("Chintu", "Pitch is a swimming pool. Football?")
		finish()
		return
	target = randi_range(9, 15)
	var pick: int = await hud.ask("Chintu", "Six balls, need %d. Rules: one tip one hand out. Wall is four. Over the wall is six and you fetch it." % target, ["I'm in.", "How do I bat?", "Maybe later, captain."])
	if pick == 2:
		finish()
		return
	if pick == 1:
		var how := "Left thumb moves you. USE hits along the ground, JUMP lifts it." if Controls.touch_mode else "Slide with %s and %s. %s hits along the ground, %s lifts it. Aim with the same keys as you swing." % [Controls.key_name("left"), Controls.key_name("right"), Controls.key_name("interact"), Controls.key_name("jump")]
		await hud.ask("Chintu", how + " Swing when the ball reaches you, not before.", ["Ready."])
	await _set_field()
	while balls < 6 and not out and runs < target:
		await _delivery()
	await _result()


func _set_field() -> void:
	await hud.fade(true, "दादर प्रीमियर लीग")
	world.crowd.sport_paused = true
	_batter = player()
	_batter.mode = Player.Mode.BUSY
	_batter.put_down()
	_batter.set_physics_process(false)
	_batter.global_position = CENTRE + CREASE
	_batter.actor.rotation.y = 0.35
	var bat: Node3D = load("res://props/street/kit/bat.glb").instantiate()
	bat.rotation_degrees = Vector3(0, 0, 180)
	_bat = _batter.actor.hold(bat)
	own(_bat)
	_bowler = _actor("zoya" if Game.cast_id != "zoya" else "chintu", Vector3(0.4, 0, 17), PI)
	for f: Array in [["chintu", Vector3(0.2, 0, -12.8), 0.0], ["ronnie", Vector3(13, 0, 2), -1.6], ["aarav", Vector3(-13, 0, 4), 1.6], ["kabir", Vector3(8, 0, 13), PI + 0.6], ["raju", Vector3(-8, 0, 14), PI - 0.6]]:
		if f[0] != Game.cast_id:
			_field.append(_actor(f[0], f[1], f[2]))
	_ball = own(load("res://props/street/kit/ball.glb").instantiate())
	world.add_child(_ball)
	_ball.scale = Vector3.ONE * 1.25
	_ball.visible = false
	var rig := _batter.rig
	rig.override_view = Transform3D(Basis(), CENTRE + Vector3(1.35, 2.05, -12.6)).looking_at(CENTRE + Vector3(0, 0.8, 6), Vector3.UP)
	rig.overriding = true
	if hud.touch:
		hud.touch.playing = true
	rig.camera.global_transform = rig.override_view
	_score()
	await hud.fade(false)


func _actor(cast: String, at: Vector3, yaw: float) -> Actor:
	var a := Actor.new()
	a.cast_id = cast
	world.add_child(a)
	a.global_position = CENTRE + at
	a.rotation.y = yaw
	own(a)
	return a


func _score() -> void:
	Game.objective_changed.emit("क्रिकेट · %d / %d" % [runs, target], "Ball %d of 6   %s" % [mini(6, balls + 1), "  ".join(_log)])


func _process(delta: float) -> void:
	if _batter and _batter.rig.overriding:
		_side = clampf(_side + Controls.move().x * -delta * 1.7, -0.55, 0.55)
		_batter.global_position = CENTRE + CREASE + Vector3(_side, 0, 0)


func _unhandled_input(event: InputEvent) -> void:
	if _batter and not _swung and (event.is_action_pressed("interact") or event.is_action_pressed("jump")) and not hud.busy():
		_swung = true
		_swing_time = Time.get_ticks_msec() / 1000.0
		_swing_dir = Controls.move()
		_lofted = event.is_action_pressed("jump")
		_batter.actor.play_once(&"swing", 1.7)
		get_viewport().set_input_as_handled()


## Epsilon-greedy: mostly the delivery that has troubled you most, sometimes something else to check.
func _choose() -> String:
	if randf() < epsilon:
		return KINDS.keys()[randi() % 3]
	var best := "length"
	for k: String in value:
		if value[k] > value[best] + randf() * 0.02:
			best = k
	return best


func _delivery() -> void:
	balls += 1
	var kind := _choose()
	var k: Array = KINDS[kind]
	_ball.visible = false
	_swung = true
	await get_tree().create_timer(0.7).timeout
	_bowler.global_position = CENTRE + Vector3(0.4, 0, 17)
	_bowler.play(&"jog", 0.2, 1.3)
	var t := 0.0
	while t < 1.35:
		t += get_process_delta_time()
		_bowler.global_position = CENTRE + Vector3(0.4, 0, lerpf(17.0, 11.4, t / 1.35))
		await get_tree().process_frame
	_bowler.play(&"throw", 0.08, 1.7)
	await get_tree().create_timer(0.46).timeout
	_swung = false
	_ball.visible = true
	var line := randf_range(-0.30, 0.30)
	var release := CENTRE + Vector3(0.25, 2.0, 10.4)
	var bounce := CENTRE + Vector3(line * 0.6, 0.05, k[1])
	var arrive := CENTRE + Vector3(line, k[2], CREASE.z + 0.35)
	var started := Time.get_ticks_msec() / 1000.0
	var due: float = started + k[0]
	var bounced := false
	var hit := false
	var first: float = k[0] * release.distance_to(bounce) / (release.distance_to(bounce) + bounce.distance_to(arrive) * 1.15)
	while true:
		var now := Time.get_ticks_msec() / 1000.0
		var u := now - started
		if u < first:
			var f := u / first
			_ball.global_position = release.lerp(bounce, f) + Vector3.UP * sin(f * PI) * 0.35
		else:
			if not bounced:
				bounced = true
				Sound.play("bounce", bounce, -4.0)
			_ball.global_position = bounce.lerp(arrive, (u - first) / (k[0] - first)) if u < k[0] else arrive + Vector3(0, 0, -(u - k[0]) * 11.0)
		_ball.rotate_x(0.4)
		if _swung and not hit and absf(now - _swing_time) < 0.05 + get_process_delta_time():
			var early := due - _swing_time
			var reach := absf(line - _side + 0.30)
			if absf(early) < 0.17 and reach < 0.62 and not (kind == "yorker" and _lofted and absf(early) > 0.07):
				hit = true
				break
		if u > k[0] + 0.22:
			break
		await get_tree().process_frame
	if hit:
		await _shot(due - _swing_time, kind)
	else:
		await _missed(line, kind)
	_score()


func _missed(line: float, kind: String) -> void:
	var bowled := absf(line) < 0.16 and kind != "bouncer"
	_learn(kind, 1.0 if bowled else 0.75)
	if bowled:
		out = true
		_log.append("W")
		Sound.play("stumps", CENTRE + Vector3(0, 0.4, -10.06))
		Sound.play("cheer", CENTRE, -2.0)
		_bowler.play_once(&"cheer")
		Game.say("Zoya", "Off stump. I told you I was studying it.", 3.5)
	else:
		_log.append("·")
		Game.say("Chintu", ["Swing at the ball, not at the memory of the ball!", "So close! To what, I don't know.", "Leave. Good leave. Was that a leave?"][randi() % 3], 2.6)
	await get_tree().create_timer(2.0).timeout


func _shot(early: float, kind: String) -> void:
	var quality := clampf(1.0 - absf(early) / 0.17, 0.0, 1.0)
	Sound.play("bat_hit", _ball.global_position, lerpf(-10.0, 2.0, quality), lerpf(0.85, 1.1, quality))
	_batter.rig.shake = 0.35 * quality
	var angle := clampf(-_swing_dir.x * 0.95 + early * 4.0, -1.35, 1.35)  # early drags it to leg, late slices it away
	var power := lerpf(5.0, 21.0, pow(quality, 1.3))
	var lift := (lerpf(0.20, 0.62, quality) if _lofted else lerpf(0.02, 0.10, randf())) + (0.10 if kind == "bouncer" else 0.0)
	var v := Vector3(sin(angle) * cos(lift), sin(lift), cos(angle) * cos(lift)) * power
	var p := _ball.global_position
	var bounces := 0
	var t := 0.0
	var caught := false
	var scored := -1
	var nearest: Actor = null
	while t < 5.0 and scored < 0:
		var dt := get_process_delta_time()
		t += dt
		v.y -= 9.8 * dt
		p += v * dt
		if p.y < 0.23 and v.y < 0.0:
			p.y = 0.23
			v.y = -v.y * 0.48 if absf(v.y) > 1.2 else 0.0
			v.x *= 0.80 if v.y != 0.0 else 1.0 - 0.55 * dt
			v.z *= 0.80 if v.y != 0.0 else 1.0 - 0.55 * dt
			if v.y != 0.0:
				bounces += 1
				Sound.play("bounce", p, -12.0)
		_ball.global_position = p
		var flat := Vector2(p.x - CENTRE.x, p.z - CENTRE.z)
		if flat.x > 25.5 or flat.x < -25.5 or flat.y > 31.0 or flat.y < -26.0:  # the low wall round the maidan
			scored = 6 if bounces == 0 else 4
			break
		nearest = null
		var near := INF
		for f in _field:
			var d := Vector2(f.global_position.x - p.x, f.global_position.z - p.z).length()
			if d < near:
				near = d
				nearest = f
		if nearest and t > 0.25:
			var goal := Vector3(p.x, nearest.global_position.y, p.z) + Vector3(v.x, 0, v.z) * 0.35
			var to := goal - nearest.global_position
			to.y = 0
			if to.length() > 0.4:
				nearest.global_position += to.normalized() * minf(to.length(), 5.4 * dt)
				nearest.rotation.y = atan2(to.x, to.z)
				nearest.locomote(5.4)
			if near < 1.0 and p.y < 2.3:
				caught = bounces == 0 and randf() < 0.80 or (bounces == 1 and p.y < 1.5 and randf() < 0.28)
				break
		if Vector2(v.x, v.z).length() < 0.5:
			break
		await get_tree().process_frame
	if nearest:
		nearest.play(&"idle")
	if caught:
		out = true
		_log.append("W")
		_learn(kind, 1.0)
		Sound.play("cheer", CENTRE)
		Game.say("Chintu", "One tip one hand! OUT! I don't make the rules! I do make the rules!" if bounces == 1 else "CAUGHT! Pavilion is that way. It's a bench.", 3.5)
	else:
		if scored < 0:
			scored = clampi(int(t / 1.25), 0, 3)
		runs += scored
		_log.append(str(scored) if scored else "·")
		_learn(kind, 0.55 if scored == 0 else (0.30 if scored < 4 else 0.0))
		if scored >= 4:
			Sound.play("cheer", CENTRE, 1.0)
			Game.say("Chintu", "SIX! That's the society's tank! RUN!" if scored == 6 else "FOUR! Off the wall! Write it down, somebody write it down!", 3.0)
	_ball.visible = scored < 4
	await get_tree().create_timer(1.6).timeout


## Constant step size, so old evidence fades. You are allowed to improve.
func _learn(kind: String, reward: float) -> void:
	value[kind] += 0.35 * (reward - value[kind])


func _result() -> void:
	var won := runs >= target
	if won:
		_batter.actor.play_once(&"cheer")
		Sound.play("cheer", CENTRE, 3.0)
	var worst: String = value.keys().reduce(func(a: String, b: String) -> String: return a if value[a] > value[b] else b)
	Game.earn(50 if won else 10, "Match fee, eleven-rupee fund notwithstanding" if won else "For turning up")
	Game.warm("zoya", 0.3)
	Game.warm("chintu", 0.3)
	await hud.ask("Zoya", "%s By the end I was giving you %s. Guess why." % ["Fine. You won." if won else "%d short. Come back tomorrow." % (target - runs), KINDS[worst][3]], ["You were learning me."])
	Game.discover("bandit")
	_batter.rig.overriding = false
	if hud.touch:
		hud.touch.playing = false
	_batter.set_physics_process(true)
	_batter.mode = Player.Mode.WALK
	_batter.actor.rotation.y = 0
	world.crowd.sport_paused = false
	finish({"runs": runs, "target": target, "won": won})

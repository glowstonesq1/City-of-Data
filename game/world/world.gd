extends Node3D
## The running game: city, weather, people, traffic, the local train, conversations and missions.

const JOBS := {"vitthal": preload("res://missions/dabba.gd"), "anand": preload("res://missions/vadapav.gd"), "shinde": preload("res://missions/signal.gd"), "chintu": preload("res://missions/cricket.gd"), "zoya": preload("res://missions/cricket.gd")}

const STORIES := {"aarav": preload("res://stories/aarav_story.gd"), "ira": preload("res://stories/ira_story.gd"), "prakash_kaka": preload("res://stories/kaka_story.gd")}
const STARTS := {"aarav": "chawl_steps", "ira": "quad", "prakash_kaka": "kirana"}

var mission: Mission
var story: Story
var street := StreetLife.new()
var _door: Interactable  ## where the player's own story begins
var use_learned_signal := false
var _train: Node3D
var _train_z := 400.0
var _train_speed := 0.0
var _train_wait := 0.0
var _trains_seen := 0
var _chai := 0.0

@onready var air: Atmosphere = $Atmosphere
@onready var crowd: Node3D = $Crowd
@onready var hud: Hud = $Hud
@onready var phone: Phone = $Phone
@onready var player: Player = $Player


func _ready() -> void:
	hud.map.add_to_group(&"hud_map")
	air.add_to_group(&"atmosphere")
	Quality.apply()
	CityPaint.apply(get_tree())
	_make_train()
	_places()
	player.prompt_changed.connect(hud.show_prompt)
	street.world = self
	add_child(street)
	for p: Person in crowd.named.values():
		_greetable(p)
	var at: Variant = get_meta("start") if has_meta("start") else null
	player.global_position = at + Vector3.UP * 0.2 if at is Vector3 else _front_door()
	player.rig.snap(0.0)
	air.set_now(Game.pulse.hour(), Game.pulse.rain, Game.pulse.cloud, Game.pulse.rain)
	if not Controls.touch_mode and DisplayServer.get_name() != "headless":
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	Game.pulse.happened.connect(_noticed)
	_offer_story()
	var autosave := Timer.new()  # a closed browser tab never says goodbye
	autosave.wait_time = 60.0
	autosave.autostart = true
	autosave.timeout.connect(func() -> void: if player.mode == Player.Mode.WALK and mission == null: Game.save_game())
	add_child(autosave)


func _front_door() -> Vector3:
	if Game.cast_id == "aarav":
		return Vector3(-15.6, 0.4, 11.5)
	return Game.place(STARTS.get(Game.cast_id, StreetLife.HOMES.get(Game.cast_id, "chai"))) + Vector3(0.9, 0.2, 0.9)


# ---------------------------------------------------------------- stories


func start_story() -> void:
	if story or mission or not STORIES.has(Game.cast_id) or not _on_foot():
		return
	_door_shut()
	story = STORIES[Game.cast_id].new()
	story.world = self
	story.hud = hud
	add_child(story)
	story.ended.connect(func(_r: Dictionary) -> void:
		story = null
		_offer_story())
	story.begin()


## The player's own story waits at a place, like everything else here. Nothing starts until they go.
func _offer_story() -> void:
	_door_shut()
	if not STORIES.has(Game.cast_id) or story:
		return
	var saved: Dictionary = Game.stories.get(Game.cast_id, {})
	if saved.get("done", false):
		return
	var arc: Dictionary = Game.lives.lives[Game.cast_id].profile.arc
	var chapter := int(saved.get("chapter", 0))
	var at := Game.place(STARTS[Game.cast_id])
	_door = Interactable.make(self, at, "%s: %s" % [arc.title, arc.chapters[chapter]], start_story, 2.6, func() -> bool: return story == null and mission == null)
	_door.pull = 3.0
	Game.set_goal({"who": Game.lives.lives[Game.cast_id].profile.name, "title": arc.title, "text": "Whenever you like: %s" % Game.plan.places[STARTS[Game.cast_id]][0], "at": at, "steps": [], "hint": "This is your own story. There is no hurry. The phone (%s) has it too." % Controls.key_name("phone")})


func _door_shut() -> void:
	if is_instance_valid(_door):
		_door.queue_free()
	_door = null


## The phone opens anywhere, including on a bench or at the wheel, where changing who you are would leave you in two places.
func _on_foot() -> bool:
	if player.mode != Player.Mode.WALK:
		Game.toast.emit("Stand on your own two feet first.")
	return player.mode == Player.Mode.WALK


## Live someone else's day. The person you were goes back to their own.
func become(id: String) -> void:
	if id == Game.cast_id or mission or not _on_foot():
		return
	if story:
		story.put_aside()
	await hud.fade(true, Game.lives.lives[id].profile.name)
	var before := Game.cast_id
	var l: LivesSim.Life = Game.lives.lives[id]
	var at: Vector3 = crowd.named[id].global_position
	Game.styles[before] = Game.style.duplicate()
	Game.cast_id = id
	Game.style = Game.styles.get(id, {"outfit": 0, "skin": 0, "hair": 0, "height": 0}).duplicate()
	if l.state == "in":
		at = _front_door()
	var old_at := player.global_position
	crowd.remove_resident(id)
	Game.lives.release(before, old_at)
	_greetable(crowd.add_resident(before))
	player.dress()
	player.global_position = at + Vector3.UP * 0.2
	player.velocity = Vector3.ZERO
	street.move_home()
	_offer_story()
	Game.save_game()
	await hud.fade(false)


func _greetable(p: Person) -> void:
	var label := func() -> String: return "%s %s" % [Words.t("talk"), p.display]
	var i := Interactable.make(p, p.global_position, label.call(), func() -> void: _talk(p), 2.5, func() -> bool: return not p.gone and mission == null and not (Game.lives.lives.has(p.id) and Game.lives.lives[p.id].held))
	i.position = Vector3.ZERO


func _places() -> void:
	var stall := get_tree().get_first_node_in_group(&"chai_stall") as Node3D
	Interactable.make(stall, stall.global_position + Vector3(0.9, 0, 1.6) * Vector3(1, 1, -1), "Cutting chai  ₹12", _drink_chai, 2.2, func() -> bool: return mission == null)
	var vada := get_tree().get_first_node_in_group(&"vadapav_stall") as Node3D
	Interactable.make(vada, vada.global_position + Vector3(-0.8, 0, 1.6), "Eat a vada pav  ₹20", _eat, 1.5, func() -> bool: return mission == null and Game.pulse.shops.vadapav.stock >= 1.0)
	for bench: Node3D in get_tree().get_nodes_in_group(&"katta"):
		var seat := bench.find_child("Seat1", true, false) as Node3D
		Interactable.make(bench, bench.global_position, "Sit on the katta", func() -> void: _sit(bench, seat), 1.8)
	var bell := get_tree().get_first_node_in_group(&"building_temple") as Node3D
	Interactable.make(bell, bell.global_transform * Vector3(0, 0.6, -2.2), "Ring the bell", func() -> void:
		Sound.play("temple_bell", bell.global_position + Vector3.UP * 2.5, 3.0)
		player.actor.play_once(&"interact", 1.4), 2.2)
	var pump := get_tree().get_first_node_in_group(&"handpump") as Node3D
	Interactable.make(pump, pump.global_position, "Work the hand pump", func() -> void:
		Sound.play("chai_pour", pump.global_position)
		player.actor.play_once(&"interact", 1.2), 1.8)


func _talk(p: Person) -> void:
	if await street.hand_back(p.id):
		return
	p.talking_to_player = true
	player.mode = Player.Mode.BUSY
	var before := p.activity
	var seated := str(before).begins_with("sit")
	var id := p.id
	var line := Lines.pick(id)
	if not seated:
		p.actor.play(&"talk")
	p.actor.talking = true
	p.actor.set_smile(0.5)
	Sound.play("voice_%d" % (2 + randi() % 2 if id in ["ira", "sunita_tai", "aaji", "zoya"] else randi() % 2), p.global_position, -6.0, 1.5 if id == "chintu" else 1.0)
	Game.warm(id, 0.06)
	var t := create_tween()
	t.tween_method(func(_x: float) -> void:
		if not seated:
			p.face(player.global_position, get_process_delta_time(), 9.0)
		var to := p.global_position - player.global_position
		player.actor.rotation.y = lerp_angle(player.actor.rotation.y, atan2(to.x, to.z), 0.2), 0.0, 1.0, 0.4)
	var job: bool = JOBS.has(id)
	var options: Array = ["Tell me more.", "See you."]
	if job:
		options = [{"vitthal": "Need a hand with the dabbas?", "anand": "How's business?", "shinde": "Can I try the signal?", "chintu": "Room for one more batter?", "zoya": "Bowl to me."}[id], "See you."]
	elif id == "ira":
		options = ["What changed in five minutes?", "See you."]
	var pick: int = await hud.ask(p.display, line, options)
	if pick == 0 and job:
		_release(p, before, seated)
		_start(JOBS[id])
		return
	if pick == 0 and id == "ira":
		_ira_explains()
	elif pick == 0:
		await hud.ask(p.display, Lines.pick(id), ["Ha. See you."])
		Game.warm(id, 0.06)
	_release(p, before, seated)
	player.mode = Player.Mode.WALK


func _release(p: Person, clip: StringName, seated: bool) -> void:
	p.talking_to_player = false
	p.actor.talking = false
	p.actor.set_smile(0.0)
	p.actor.play(clip)
	if not seated:
		create_tween().tween_property(p.actor, "rotation:y", p.home_yaw, 0.6)


func _ira_explains() -> void:
	var f := Game.pulse.feed
	var recent: String = f[0].text if f.size() else "Nothing yet. That's an answer too."
	Game.say("Ira", "Last thing that happened: \"%s\" Now follow it. Who does that push, and who do they push?" % recent, 9.0)
	Game.discover("ai")


func _start(script: GDScript) -> void:
	mission = script.new()
	mission.world = self
	mission.hud = hud
	add_child(mission)
	player.mode = Player.Mode.WALK
	mission.ended.connect(func(_r: Dictionary) -> void: mission = null)
	mission.begin()


func play_at(court: Vector3) -> void:
	mission = preload("res://missions/kabaddi.gd").new()
	mission.court = court
	mission.world = self
	mission.hud = hud
	add_child(mission)
	mission.ended.connect(func(_r: Dictionary) -> void: mission = null)
	mission.begin()


func _drink_chai() -> void:
	var shop: PulseSim.Shop = Game.pulse.shops.chai
	if Game.money < 12 or shop.stock < 1.0:
		Game.say("Raju", "Kettle's empty, boss. Milk is stuck at the signal." if shop.stock < 1.0 else "Pay tomorrow. I write everything down. In my heart.")
		return
	Game.earn(-12)
	shop.stock -= 1.0
	shop.sold_today += 1.0
	var glass: Node3D = load("res://props/street/kit/chai_glass.glb").instantiate()
	player.hold_in_hand(glass)
	Sound.play("chai_pour", player.global_position)
	player.mode = Player.Mode.BUSY
	await player.actor.play_once(&"consume", 0.7)
	player.mode = Player.Mode.WALK
	player.empty_hand()
	_chai = 45.0
	Game.warm("raju", 0.05)
	if shop.demand_now > 34.0:
		Game.say("Raju", "See this crowd? One late train. I should send the railways a thank-you card.")
		Game.discover("cause")


func _eat() -> void:
	if Game.money < 20:
		Game.say("Anand", "No cash? Wash two plates.")
		return
	Game.earn(-20)
	Game.pulse.shops.vadapav.stock -= 1.0
	Game.pulse.shops.vadapav.sold_today += 1.0
	player.hold_in_hand(load("res://props/street/kit/vadapav.glb").instantiate())
	player.mode = Player.Mode.BUSY
	await player.actor.play_once(&"consume", 0.7)
	player.mode = Player.Mode.WALK
	player.empty_hand()
	Game.say("Anand", "Loud, no?")


func _sit(bench: Node3D, seat: Node3D) -> void:
	player.mode = Player.Mode.BUSY
	var back := player.global_position
	player.global_position = seat.global_position - Vector3.UP * 0.46 + bench.global_basis.z * 0.10
	player.set_physics_process(false)
	player.actor.global_rotation.y = bench.global_rotation.y
	player.actor.play(&"sit", 0.3)
	Game.toast.emit("Watching the street. Move to get up.")
	await get_tree().create_timer(0.6).timeout
	while Controls.move().length() < 0.3:
		await get_tree().process_frame
	player.global_position = back
	player.set_physics_process(true)
	player.mode = Player.Mode.WALK


func _noticed(kind: StringName, _text: String) -> void:
	if kind == &"train":
		Game.discover("cause")


# ---------------------------------------------------------------- the local


func _make_train() -> void:
	_train = Node3D.new()
	add_child(_train)
	for i in 5:
		var coach: Node3D = load("res://vehicles/train_coach.glb").instantiate()
		_train.add_child(coach)
		coach.position = Vector3(0, 0.02, (i - 2) * 20.5)
	_train.position = Vector3(116.2, 0.16 + 0.0, 400)
	_trains_seen = Game.pulse.trains_run


func _move_train(delta: float) -> void:
	if _train_z >= 399.0 and Game.pulse.next_train - Game.pulse.minute < 9.0 and _trains_seen == Game.pulse.trains_run:
		_train_z = 290.0
		_train_speed = 24.0
		_trains_seen = Game.pulse.trains_run + 1
		Sound.play("station_chime", Vector3(110, 4, 0), 2.0)
		Sound.play("train_horn", Vector3(116, 3, 120), 4.0)
	if _train_z < 399.0:
		if _train_wait > 0.0:
			_train_wait -= delta
			if _train_wait <= 0.0:
				_train_speed = 0.6
		else:
			var stopping := _train_z > 0.0
			if stopping:
				_train_speed = minf(24.0, sqrt(maxf(0.04, 2.0 * 1.15 * maxf(_train_z, 0.0)) + 0.02))
			else:
				_train_speed = minf(22.0, _train_speed + 1.3 * delta)
			var before := _train_z
			_train_z -= _train_speed * delta
			if before > 0.0 and _train_z <= 0.05:
				_train_z = -0.01
				_train_wait = 14.0
		if _train_z < -300.0:
			_train_z = 400.0
	_train.position.z = _train_z
	_train.visible = _train_z < 399.0
	var near := clampf(1.0 - absf(player.global_position.x - 116.0) / 75.0, 0.0, 1.0) * clampf(1.0 - maxf(0.0, absf(_train_z) - 40.0) / 160.0, 0.0, 1.0) * clampf(_train_speed / 10.0, 0.0, 1.0)
	Sound.rail(near if _train_wait <= 0.0 and _train.visible else 0.0, delta)


func _process(delta: float) -> void:
	air.follow(Game.pulse.hour(), Game.pulse.rain, Game.pulse.cloud, delta * (1.0 if Game.minutes_per_second < 5.0 else 40.0))
	_move_train(delta)
	_chai = maxf(0.0, _chai - delta)
	if use_learned_signal and Game.traffic:
		Game.traffic.sim.manual = true
		Game.learner.act(Game.traffic.sim)
	_kick_ball()


func _kick_ball() -> void:
	var ball := get_tree().get_first_node_in_group(&"football") as RigidBody3D
	if ball == null or player.mode != Player.Mode.WALK:
		return
	var to := ball.global_position - player.global_position
	to.y = 0
	var hard := Input.is_action_just_pressed("kick")
	if to.length() < (1.3 if hard else 0.5) and (hard or player.velocity.length() > 0.6):
		var dir := (player.actor.global_basis.z * (1.0 if hard else 0.5) + to.normalized() * 0.5).normalized()
		ball.linear_velocity = dir * (13.0 if hard else player.velocity.length() * 1.35) + Vector3.UP * (4.2 if hard else 0.3)
		if hard:
			Sound.play("kick", ball.global_position)
	if ball.global_position.y < -2.0 or ball.global_position.distance_to(Vector3(-44, 0, 50)) > 70.0:
		ball.global_position = Vector3(-52, 1, 62)
		ball.linear_velocity = Vector3.ZERO
	for goal: Node3D in get_tree().get_nodes_in_group(&"goalpost"):
		var local := goal.global_transform.affine_inverse() * ball.global_position
		if absf(local.x) < 2.4 and local.y < 2.1 and local.z < -0.15 and local.z > -1.3 and not ball.has_meta("scored"):
			ball.set_meta("scored", true)
			Sound.play("cheer", ball.global_position)
			Game.earn(5, "GOAL!")
			get_tree().create_timer(2.0).timeout.connect(func() -> void:
				ball.remove_meta("scored")
				ball.global_position = Vector3(-46, 1, 62)
				ball.linear_velocity = Vector3.ZERO)


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("phone") and not hud.busy():
		phone.toggle()
	elif event.is_action_pressed("pause") and not hud.busy():
		phone.toggle("settings")
	elif event is InputEventMouseButton and event.pressed and not Controls.touch_mode and not hud.busy() and Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED


func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_CLOSE_REQUEST or what == NOTIFICATION_APPLICATION_PAUSED:
		if player:
			Game.save_game()

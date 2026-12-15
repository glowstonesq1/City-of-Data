extends Node3D
## Who is on the street right now, and why. Reads the Pulse (hour, rain, trains, match) and posts or routes people.

const NAMES := {"aarav": "Aarav", "ira": "Ira", "ronnie": "Ronnie", "prakash_kaka": "Prakash Kaka", "sunita_tai": "Sunita Tai", "aaji": "Aaji", "kabir": "Kabir", "vitthal": "Vitthal", "raju": "Raju", "shinde": "Havaldar Shinde", "zoya": "Zoya", "chintu": "Chintu"}
const TINTS: Array[Color] = [Color.WHITE, Color(1, 0.72, 0.60), Color(0.65, 0.85, 1.0), Color(0.75, 1.0, 0.72), Color(1.0, 0.92, 0.58), Color(0.85, 0.72, 1.0), Color(0.62, 0.62, 0.68), Color(1.0, 0.65, 0.78)]
const CROWD_CAST := ["kabir", "ira", "sunita_tai", "aarav", "prakash_kaka", "raju", "ronnie", "aaji", "kabir", "ira", "vitthal", "sunita_tai"]
## id: [[from hour, spot or position, yaw degrees, clip], ...]
const ROUTINES := {
	"prakash_kaka": [[6.0, Vector3(-28.6, 0.63, 8.86), 180.0, "sit_talk"], [9.0, Vector3(61.5, 0.17, 6.5), 180.0, "talk"], [18.0, Vector3(-15.9, 0.17, 9.4), 90.0, "talk"], [22.5, null, 0.0, ""]],
	"sunita_tai": [[7.0, Vector3(44.2, 0.17, 73.4), 180.0, "idle"], [9.5, Vector3(41.0, 0.17, 29.2), 20.0, "talk"], [17.0, Vector3(43.4, 0.17, 72.6), 160.0, "talk"], [21.5, null, 0.0, ""]],
	"aaji": [[5.5, Vector3(-39.4, 0.17, -31.6), 90.0, "idle"], [11.0, Vector3(-40.9, 0.17, -29.0), 20.0, "idle"], [22.0, null, 0.0, ""]],
	"ronnie": [[10.0, Vector3(34.0, 0.17, -5.6), 10.0, "fold_arms"], [23.0, null, 0.0, ""]],
	"kabir": [[7.5, Vector3(8.5, 0.17, -18.2), -90.0, "phone"], [10.0, null, 0.0, ""], [18.2, Vector3(84.6, 0.17, -6.9), 90.0, "phone"], [22.0, null, 0.0, ""]],
	"vitthal": [[8.0, Vector3(92.4, 0.17, 5.6), -90.0, "idle"], [20.0, null, 0.0, ""]],
	"raju": [[5.0, Vector3(-13.5, 0.17, 7.75), 180.0, "interact"], [23.5, null, 0.0, ""]],
	"shinde": [[7.0, Vector3(-8.6, 0.17, -7.2), 45.0, "call"], [22.0, null, 0.0, ""]],
	"zoya": [[6.0, Vector3(-36.8, 0.18, 48.0), 170.0, "fold_arms"], [20.0, null, 0.0, ""]],
	"chintu": [[7.0, Vector3(-43.2, 0.18, 26.8), 0.0, "bat_idle"], [20.0, null, 0.0, ""]],
	"ira": [[8.0, Vector3(-40.6, 0.63, 8.86), 180.0, "sit"], [21.0, null, 0.0, ""]],
}

var named := {}
var strangers: Array[Person] = []
var limit := 34
var _tick := 0.0
var _surge_seen := 0
var _posts: Array[Person] = []
var _players: Array[Person] = []
var _sport_time := 0.0
var _ball: Node3D
var _football: RigidBody3D
var sport_paused := false


func _ready() -> void:
	add_to_group(&"crowd")
	limit = {"low": 12, "medium": 22}.get(Quality.level(), 34)
	for id: String in ROUTINES:
		if id == Game.cast_id:
			continue
		var p := _make(id)
		p.id = id
		p.display = NAMES[id]
		p.role = "named"
		named[id] = p
	_vendors()
	_sports()
	for i in limit:
		_stranger(false)
	_routines(true)


func _make(cast: String, tint := Color.WHITE) -> Person:
	var p := Person.new()
	add_child(p)
	p.setup(cast, tint)
	return p


func _vendors() -> void:
	var cast := ["raju", "sunita_tai", "vitthal", "prakash_kaka"]
	var i := 0
	for kind: StringName in [&"vadapav_stall", &"fruit_cart", &"veg_cart", &"cloth_cart", &"flower_stall"]:
		for stall: Node3D in get_tree().get_nodes_in_group(kind):
			if kind != &"vadapav_stall" and i > limit * 0.5:
				break
			var mark := stall.find_child("Vendor", true, false) as Node3D
			if mark == null:
				continue
			var p := _make(cast[i % 4], TINTS[(i * 3 + 1) % TINTS.size()])
			p.role = "vendor"
			p.post(mark.global_position, stall.global_rotation.y, [&"idle", &"interact", &"talk"][i % 3])
			if kind == &"vadapav_stall":
				p.id = "anand"
				p.display = "Anand"
				named["anand"] = p
			_posts.append(p)
			i += 1


## Cricket in the middle, kabaddi on the mat, a football kickabout by the goal.
func _sports() -> void:
	var c := Vector3(-40, 0.18, 36)
	for s: Array in [["bowler", "zoya", Vector3(0.4, 0, 12.5), 180.0], ["keeper", "chintu", Vector3(0.2, 0, -12.6), 0.0], ["fielder", "aarav", Vector3(13, 0, 4), -100.0], ["fielder", "ronnie", Vector3(-12, 0, 7), 110.0], ["fielder", "chintu", Vector3(10, 0, -9), -60.0], ["batter", "aarav", Vector3(-0.35, 0, -9.3), 0.0]]:
		if s[1] == Game.cast_id and s[0] != "fielder":
			s[1] = "chintu"
		var p := _make(s[1], Color(0.75, 0.86, 1.0) if s[0] != "batter" else Color(1, 0.9, 0.6))
		p.role = s[0]
		p.post(c + s[2], deg_to_rad(s[3]), &"idle")
		p.set_meta("home", c + s[2])
		_players.append(p)
		if s[0] == "batter":
			var bat: Node3D = load("res://props/street/kit/bat.glb").instantiate()
			bat.rotation_degrees = Vector3(0, 0, 180)
			p.actor.hold(bat)
	_ball = load("res://props/street/kit/ball.glb").instantiate()
	add_child(_ball)
	_ball.visible = false
	for end: float in [-10.06, 10.06]:
		var w: Node3D = load("res://props/street/kit/stumps.glb").instantiate()
		w.add_to_group(&"stumps")
		add_child(w)
		w.global_position = c + Vector3(0, 0, end)
	var k := Vector3(-24, 0.24, 62)
	for i in 5:
		var p := _make(["ronnie", "kabir", "raju", "aarav", "kabir"][i], TINTS[2] if i else TINTS[1])
		p.role = "raider" if i == 0 else "defender"
		p.post(k + (Vector3(1.2, 0, 0) if i == 0 else Vector3(-3.4 + absf(i - 2.5) * 0.5, 0, (i - 2.5) * 1.9)), PI / 2 * (-1.0 if i == 0 else 1.0), &"crouch")
		p.set_meta("home", p.global_position)
		_players.append(p)
	_football = RigidBody3D.new()
	_football.mass = 0.43
	_football.collision_layer = 4
	_football.collision_mask = 1 | 2 | 4
	_football.physics_material_override = PhysicsMaterial.new()
	_football.physics_material_override.bounce = 0.62
	_football.linear_damp = 0.35
	_football.angular_damp = 0.9
	var shape := CollisionShape3D.new()
	var sphere := SphereShape3D.new()
	sphere.radius = 0.11
	shape.shape = sphere
	_football.add_child(shape)
	_football.add_child(load("res://props/street/kit/football.glb").instantiate())
	add_child(_football)
	_football.global_position = Vector3(-52, 0.6, 62)
	_football.add_to_group(&"football")


func _stranger(from_train: bool) -> void:
	var cast: String = CROWD_CAST[randi() % CROWD_CAST.size()]
	var p := _make(cast, TINTS[randi() % TINTS.size()])
	p.base_pace = randf_range(1.05, 1.55) * (0.72 if cast == "aaji" else 1.0)
	p.pace = p.base_pace
	p.role = ["shopper", "commuter", "student", "walker"][randi() % 4]
	var at := Vector3(94, 0.17, randf_range(-12, 12)) if from_train else Game.planner.graph.get_point_position(randi() % Game.planner.graph.get_point_count())
	p.global_position = at
	_send(p)
	if not from_train and not p.path.is_empty():
		p.step = randi() % p.path.size()
		p.global_position = p.path[p.step]
	strangers.append(p)


func _send(p: Person) -> void:
	var goal := Vector3.ZERO
	match p.role:
		"shopper":
			goal = Game.spot("market") + Vector3(randf_range(-14, 14), 0, randf_range(-10, 12))
		"commuter":
			goal = Game.spot("station") if randf() < 0.5 else Vector3(randf_range(-70, 80), 0, randf_range(-70, 70))
		"student":
			goal = [Game.spot("chai"), Game.spot("vadapav"), Game.spot("maidan"), Game.spot("cafe")][randi() % 4]
		_:
			goal = Vector3(randf_range(-70, 80), 0, randf_range(-70, 70))
	var ids := Game.planner.ids(p.global_position, goal)
	p.travel(Game.planner.graph.get_point_path(ids[0], ids[-1]) if ids.size() else PackedVector3Array(), ids)


func in_the_road() -> Array[Vector3]:
	var out: Array[Vector3] = []
	for p in strangers:
		if p.in_road:
			out.append(p.global_position)
	return out


func hear_horn(at: Vector3) -> void:
	for p in strangers:
		if p.global_position.distance_to(at) < 9.0:
			p.pace = 2.9
			get_tree().create_timer(1.6).timeout.connect(func() -> void: if is_instance_valid(p): p.pace = p.base_pace)


func _process(delta: float) -> void:
	var viewer := Game.player.global_position if Game.player else Vector3.ZERO
	var rain := Game.pulse.rain
	for p in strangers:
		_walk(p, delta, viewer, rain)
	_play_sports(delta, viewer)
	_tick -= delta
	if _tick > 0.0:
		return
	_tick = 0.5
	for p: Person in named.values():
		if p.talking_to_player:
			continue
		p.actor.animate(p.global_position.distance_to(viewer) < 70.0)
		p.actor.set_detail(p.global_position.distance_to(viewer) < 16.0)
	for p in _posts:
		p.actor.animate(p.global_position.distance_to(viewer) < 45.0)
		p.actor.set_detail(p.global_position.distance_to(viewer) < 12.0)
	_routines(false)
	_population(viewer, rain)


func _walk(p: Person, delta: float, viewer: Vector3, rain: float) -> void:
	var d := p.global_position.distance_to(viewer)
	var hold := false
	p.in_road = false
	if p.step < p.ids.size() and p.step > 0:
		var kind: int = Game.planner.crossings.get(RoutePlanner.key(p.ids[p.step - 1], p.ids[p.step]), 0)
		if kind > 0:
			var a := p.path[p.step - 1]
			var b := p.path[p.step]
			var t := clampf((p.global_position - a).dot((b - a).normalized()) / a.distance_to(b), 0.0, 1.0)
			p.in_road = t > 0.14 and t < 0.86
			if kind == 1 and t < 0.14:  # wait until the traffic we cross is held
				var crossing_ns := absf(b.x - a.x) > absf(b.z - a.z)
				hold = Game.traffic != null and Game.traffic.sim.light_for("NS" if crossing_ns else "EW") != "red"
	if p.pause > 0.0:
		p.pause -= delta
		return
	if d < 1.0 and not hold:  # step round the player instead of through them
		var away := (p.global_position - viewer)
		away.y = 0
		p.global_position += away.normalized() * delta * 1.2
	p.pace = move_toward(p.pace, p.base_pace * (1.0 + 0.55 * rain), delta)
	if not p.walk(delta, hold) and p.arrived():
		p.pause = randf_range(4.0, 14.0)
		p.actor.play([&"idle", &"talk", &"phone", &"idle"][randi() % 4], 0.3)
		_send(p)


func _population(viewer: Vector3, rain: float) -> void:
	var h := Game.pulse.hour()
	var want := int(limit * clampf(sin((h - 4.5) / 19.0 * PI), 0.12, 1.0) * lerpf(1.0, 0.55, rain))
	if Game.pulse.trains_run != _surge_seen:
		_surge_seen = Game.pulse.trains_run
		for i in int(6 * Game.pulse.surge):
			if strangers.size() < limit + 8:
				_stranger(true)
	for p in strangers:
		var d := p.global_position.distance_to(viewer)
		p.visible = d < 110.0
		p.actor.animate(d < 60.0)
		p.actor.set_detail(d < 12.0)
		p.set_umbrella(rain > 0.25 and p.get_instance_id() % 5 < 3)
	if strangers.size() < want:
		_stranger(false)
	elif strangers.size() > want:
		for p: Person in strangers:
			if p.global_position.distance_to(viewer) > 55.0:
				strangers.erase(p)
				p.queue_free()
				break


func _routines(force: bool) -> void:
	var h := Game.pulse.hour()
	for id: String in named:
		if not ROUTINES.has(id):
			continue
		var p: Person = named[id]
		var now: Array = ROUTINES[id][-1]
		for entry: Array in ROUTINES[id]:
			if h >= entry[0]:
				now = entry
		if now[1] == null:
			p.visible = false
			p.gone = true
			p.global_position = Vector3(0, -20, 0)
			p.set_meta("slot", -1)
			continue
		p.gone = false
		if p.get_meta("slot", -2) != now[0] or force:
			p.set_meta("slot", now[0])
			p.visible = true
			var clip := StringName(now[3])
			p.post(now[1] - (Vector3.UP * 0.47 if str(clip).begins_with("sit") else Vector3.ZERO), deg_to_rad(now[2]), clip)


## A loop of small plays: run-up, ball, shot, chase; raid and retreat.
func _play_sports(delta: float, viewer: Vector3) -> void:
	var near := viewer.distance_to(Vector3(-38, 0, 45)) < 75.0
	var on := Game.pulse.rain < 0.35 and Game.pulse.hour() > 6.5 and Game.pulse.hour() < 19.2
	for p in _players:
		p.visible = on and near and not (sport_paused and p.role in ["bowler", "keeper", "fielder", "batter"])
	_ball.visible = _ball.visible and on and near and not sport_paused
	if not (on and near):
		return
	_sport_time += delta
	var t := fmod(_sport_time, 9.0)
	var c := Vector3(-40, 0.18, 36)
	if not sport_paused:
		for p in _players:
			var home: Vector3 = p.get_meta("home")
			match p.role:
				"bowler":
					if t < 2.2:
						p.global_position = home + Vector3(0, 0, 7.0 - t * 3.1)
						p.actor.rotation.y = PI
						p.actor.locomote(3.1)
					elif t < 3.5:
						p.actor.play(&"throw", 0.1, 1.5)
					else:
						p.global_position = p.global_position.move_toward(home + Vector3(0, 0, 7.0), delta * 1.4)
						p.actor.locomote(1.4 if p.global_position.distance_to(home + Vector3(0, 0, 7.0)) > 0.2 else 0.0)
						if p.global_position.distance_to(home + Vector3(0, 0, 7.0)) > 0.2:
							p.face(home + Vector3(0, 0, 9), delta)
				"batter":
					p.actor.play(&"bat_idle" if t < 3.25 or t > 4.6 else &"swing_big", 0.12, 1.3)
				"keeper":
					p.actor.play(&"crouch")
				"fielder":
					if t > 3.6 and t < 6.5 and home.x > c.x:
						var at := Vector3(_ball.global_position.x, home.y, _ball.global_position.z)
						p.face(at, delta)
						if p.global_position.distance_to(at) > 1.0:
							p.global_position = p.global_position.move_toward(at, delta * 4.2)
							p.actor.locomote(4.2)
						else:
							p.actor.locomote(0)
					else:
						var away := p.global_position.distance_to(home)
						if away > 0.3:
							p.face(home, delta)
							p.global_position = p.global_position.move_toward(home, delta * 2.0)
						p.actor.locomote(2.0 if away > 0.3 else 0.0)
		var release := c + Vector3(0.2, 1.9, 10.0)
		var pitch := c + Vector3(0, 0.05, -4.5)
		var bat := c + Vector3(-0.1, 0.75, -8.9)
		if t > 2.75 and t < 3.45:
			var u := (t - 2.75) / 0.70
			_ball.visible = true
			_ball.global_position = release.lerp(pitch, u / 0.72) + Vector3.UP * sin(u / 0.72 * PI) * 0.25 if u < 0.72 else pitch.lerp(bat, (u - 0.72) / 0.28)
		elif t >= 3.45 and t < 6.5:
			if t - delta < 3.45:
				Sound.play("bat_hit", bat, -4.0)
			var u := (t - 3.45) / 3.05
			var away := Vector3(17, 0, 9) if int(_sport_time / 9.0) % 2 else Vector3(15, 0, -4)
			_ball.global_position = bat + away * (1.0 - pow(1.0 - u, 2.2)) + Vector3.UP * (absf(sin(u * PI * 2.5)) * 2.4 * (1.0 - u) - 0.68 * u)
	var raid := fmod(_sport_time * 0.5, TAU)
	for p in _players:
		var home: Vector3 = p.get_meta("home")
		if p.role == "raider":
			p.global_position = home + Vector3(-2.2 - sin(raid) * 2.0, 0, sin(raid * 2.3) * 2.2)
			p.actor.rotation.y = -PI / 2 + sin(raid * 3.0) * 0.5
			p.actor.play(&"crouch", 0.2, 1.6)
		elif p.role == "defender":
			p.global_position = home + Vector3(sin(raid) * 0.7, 0, sin(raid * 2.3) * 0.6)
			p.actor.play(&"crouch", 0.2, 1.3)

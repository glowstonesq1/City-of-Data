extends Node3D
## Who is on the street right now, and why. Reads the Pulse (hour, rain, trains, match) and posts or routes people.

const NAMES := {"aarav": "Aarav", "ira": "Ira", "ronnie": "Ronnie", "prakash_kaka": "Prakash Kaka", "sunita_tai": "Sunita Tai", "aaji": "Aaji", "kabir": "Kabir", "vitthal": "Vitthal", "raju": "Raju", "shinde": "Havaldar Shinde", "zoya": "Zoya", "chintu": "Chintu"}
const TINTS: Array[Color] = [Color.WHITE, Color(1, 0.72, 0.60), Color(0.65, 0.85, 1.0), Color(0.75, 1.0, 0.72), Color(1.0, 0.92, 0.58), Color(0.85, 0.72, 1.0), Color(0.62, 0.62, 0.68), Color(1.0, 0.65, 0.78)]
const STREET := ["x_student", "x_clerk", "x_elder", "x_worker", "x_girl", "x_aunty", "x_nurse", "x_student", "x_clerk", "x_worker", "x_girl", "x_boy"]  ## faces that belong to nobody with a name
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
var kabaddi_paused := false
var guests: Array[Person] = []  ## people a story has put in the road, so drivers brake for them too


func _ready() -> void:
	add_to_group(&"crowd")
	limit = {"low": 14, "medium": 24}.get(Quality.level(), 36)
	for id: String in Game.lives.lives:
		if id != Game.cast_id:
			add_resident(id)
	Game.lives.met.connect(_overhear)
	_vendors()
	_sports()
	for i in limit:
		_stranger(false)


func add_resident(id: String) -> Person:
	var p := _make(id)
	p.id = id
	p.display = Game.lives.lives[id].profile.name
	p.role = "named"
	named[id] = p
	p.global_position = Game.lives.lives[id].pos
	if Game.styles.get(id) is Dictionary:
		p.actor.apply_style(Game.styles[id])
	return p


func remove_resident(id: String) -> void:
	if named.has(id):
		named[id].queue_free()
		named.erase(id)


func _make(cast: String, tint := Color.WHITE) -> Person:
	var p := Person.new()
	add_child(p)
	p.setup(cast, tint)
	return p


func _vendors() -> void:
	var cast := ["x_worker", "x_aunty", "x_clerk", "x_elder"]
	var i := 0
	for kind: StringName in [&"vadapav_stall", &"bhel_cart", &"flower_stall", &"cloth_cart", &"veg_cart", &"fruit_cart"]:
		for stall: Node3D in get_tree().get_nodes_in_group(kind):
			if kind != &"vadapav_stall" and i > limit:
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
	for s: Array in [["bowler", "x_student", Vector3(0.4, 0, 12.5), 180.0], ["keeper", "x_boy", Vector3(0.2, 0, -12.6), 0.0], ["fielder", "x_worker", Vector3(13, 0, 4), -100.0], ["fielder", "x_student", Vector3(-12, 0, 7), 110.0], ["fielder", "x_boy", Vector3(10, 0, -9), -60.0], ["batter", "x_student", Vector3(-0.35, 0, -9.3), 0.0]]:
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
		var p := _make(["x_worker", "x_student", "x_clerk", "x_worker", "x_student"][i], TINTS[2] if i else TINTS[1])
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
	var cast: String = STREET[randi() % STREET.size()]
	var p := _make(cast, TINTS[randi() % TINTS.size()])
	p.base_pace = randf_range(1.05, 1.55) * (0.72 if cast == "x_elder" else 1.0)
	p.pace = p.base_pace
	p.role = ["shopper", "commuter", "student", "walker"][randi() % 4]
	var at := Vector3(94, 0.17, randf_range(-12, 12)) if from_train else _corner(_viewer(), 30.0, 85.0)
	p.global_position = at
	_send(p)
	if not from_train and not p.path.is_empty():
		p.step = randi() % p.path.size()
		p.global_position = p.path[p.step]
	strangers.append(p)


func _viewer() -> Vector3:
	return Game.player.global_position if Game.player else Vector3(-15, 0, 11)


## A footpath corner between these distances from a point. The city is large, so strangers live near the camera.
func _corner(from: Vector3, near: float, far: float) -> Vector3:
	var g := Game.planner.graph
	for k in 24:
		var at := g.get_point_position(randi() % g.get_point_count())
		var d := at.distance_to(from)
		if d > near and d < far:
			return at
	return g.get_point_position(g.get_closest_point(from + Vector3(near, 0, 0)))


func _send(p: Person) -> void:
	var goal := _corner(p.global_position, 20.0, 90.0)
	if randf() < 0.45:  # somewhere worth going: a stall, a stop, a temple
		var best := INF
		for id: String in Game.plan.places:
			var d := Game.place(id).distance_to(p.global_position) * randf_range(0.6, 1.6)
			if d > 14.0 and d < best and id not in ["kirana_counter", "chai_counter", "signal"]:
				best = d
				goal = Game.place(id)
	var ids := Game.planner.ids(p.global_position, goal)
	p.travel(Game.planner.graph.get_point_path(ids[0], ids[-1]) if ids.size() else PackedVector3Array(), ids)


func in_the_road() -> Array[Vector3]:
	var out: Array[Vector3] = []
	for p in strangers:
		if p.in_road:
			out.append(p.global_position)
	for p in guests:
		if is_instance_valid(p) and absf(p.global_position.x) < 8.5:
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
	_residents(delta, viewer)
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
		p.visible = p.global_position.distance_to(viewer) < 80.0
		p.actor.animate(p.global_position.distance_to(viewer) < 45.0)
		p.actor.set_detail(p.global_position.distance_to(viewer) < 12.0)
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
				_drop(p)
				break
	for p: Person in strangers.duplicate():  # left behind: someone else turns up nearer
		if p.global_position.distance_to(viewer) > 115.0:
			_drop(p)


func _drop(p: Person) -> void:
	strangers.erase(p)
	p.visible = false
	get_tree().create_timer(0.3).timeout.connect(p.queue_free)  # not in the frame that hid it: the renderer objects


## Draw the Lives simulation: walk people who are walking, stand people where they stand.
func _residents(delta: float, viewer: Vector3) -> void:
	for id: String in named:
		if not Game.lives.lives.has(id):
			continue
		var p: Person = named[id]
		var l: LivesSim.Life = Game.lives.lives[id]
		if l.held or p.talking_to_player:
			continue
		p.gone = l.state == "in"
		var near := l.pos.distance_to(viewer) < 110.0
		p.visible = near and not p.gone
		if not p.visible:
			p.global_position = l.pos
			p.set_meta("post", "")
			continue
		if l.state == "going":
			p.set_meta("post", "")
			_step_to(p, l.pos, delta)
			continue
		var mates := Game.lives.company(l.place)
		var slot := mates.find(id)
		var key := "%s %s %d %d" % [l.place, l.entry.clip, slot, mates.size()]
		if p.get_meta("post", "") == key:
			continue
		var spot: Array = Game.plan.places[l.place]
		var yaw := deg_to_rad(spot[3])
		var seated := str(l.entry.clip).begins_with("sit")
		var at := l.pos
		if seated:
			at += Vector3(cos(yaw), 0, -sin(yaw)) * [0.0, 0.62, -0.62, 1.2][slot % 4]
		elif mates.size() > 1:
			var a := TAU * slot / mates.size() + 0.7
			var r := clampf(0.45 * mates.size(), 0.6, 1.5)
			at += Vector3(sin(a), 0, cos(a)) * r
			yaw = a + PI  # talk to the middle of the group
		elif float(spot[4]) > 0.0:
			at += Vector3(randf_range(-0.4, 0.4), 0, randf_range(-0.4, 0.4))
		if p.global_position.distance_to(at) > 0.35 and p.global_position.distance_to(at) < 9.0:
			_step_to(p, at, delta)
			p.set_meta("aim", at)
			if p.global_position.distance_to(at) > 0.35:
				continue
		p.set_meta("post", key)
		p.post(at, yaw, StringName(l.entry.clip))  # the sitting clips already sit at bench height


func _step_to(p: Person, at: Vector3, delta: float) -> void:
	var to := at - p.global_position
	to.y = 0.0
	if to.length() > 12.0:
		p.global_position = at
		return
	var v := clampf(to.length() * 1.6, 0.0, 2.2)
	if to.length() > 0.12:
		p.face(at, delta, 8.0)
		p.global_position += to.normalized() * minf(v * delta, to.length())
	p.global_position.y = 0.17
	p.actor.locomote(v if to.length() > 0.12 else 0.0)


## Two friends met and the player is near enough to catch it.
func _overhear(a: String, b: String, place: String) -> void:
	var chats: Dictionary = Lines.chats()
	var key := LivesSim.pair(a, b)
	if not chats.has(key) or Game.cast_id in [a, b] or _viewer().distance_to(Game.place(place)) > 13.0 or Game.goal.get("busy", false):
		return
	for line: Array in chats[key]:
		if _viewer().distance_to(Game.place(place)) > 16.0 or Game.goal.get("busy", false):
			return  # out of earshot
		Game.say(line[0], line[1])
		await get_tree().create_timer(1.6 + str(line[1]).length() * 0.055, false).timeout


## A loop of small plays: run-up, ball, shot, chase; raid and retreat.
func _play_sports(delta: float, viewer: Vector3) -> void:
	var near := viewer.distance_to(Vector3(-38, 0, 45)) < 75.0
	var on := Game.pulse.rain < 0.35 and Game.pulse.hour() > 6.5 and Game.pulse.hour() < 19.2
	for p in _players:
		p.visible = on and near and not (sport_paused and p.role in ["bowler", "keeper", "fielder", "batter"]) and not (kabaddi_paused and p.role in ["raider", "defender"])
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

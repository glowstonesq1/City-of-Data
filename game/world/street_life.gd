class_name StreetLife
extends Node3D
## What the street offers when nobody has asked you for anything: buses, a bed, a roof, blocked drains, lost things,
## photographs, notes about the city, and an unattended auto-rickshaw with the key in it.

signal photographed(near: Array)  ## place ids and people in the frame

const HOMES := {"aarav": "chawl_steps", "ira": "udupi", "ronnie": "court", "kabir": "bus_sea", "prakash_kaka": "society_gate", "sunita_tai": "society_gate", "aaji": "courtyard", "vitthal": "temple", "raju": "chai", "zoya": "koli_lane", "chintu": "chawl_steps", "shinde": "signal"}
const GRATES: Array[Vector3] = [Vector3(-70.4, 0.17, -6.0), Vector3(-79.8, 0.17, -5.8), Vector3(-79.9, 0.17, 6.0), Vector3(-70.2, 0.17, 6.2), Vector3(-69.9, 0.17, 12.5)]
const LOST := [["prakash_kaka", "a pair of spectacles", "My specs! I have been agreeing with everyone since morning."], ["chintu", "one cricket glove", "The left one! I have been captaining right-handed."], ["sunita_tai", "a bunch of forty-two keys", "The whole society was about to become one big family. Thank you."],
	["kabir", "an office ID card", "They let me in anyway. That's worse, somehow."], ["zoya", "a brass net needle", "My grandfather's. He'd have thrown me in after it."], ["raju", "the chai strainer", "I was using my gamcha. Nobody noticed. Forget I said that."], ["aaji", "a radio battery", "Now I can hear the news. Now I can disagree with it."]]

var world: Node3D
var _tick := 0.0
var _flood: MeshInstance3D
var _grates: Array[Node3D] = []
var _lost: Node3D
var _carrying := -1
var _lost_wait := 60.0
var _ride := {}  ## the vehicle that is not yours
var _chaser: Person


func _ready() -> void:
	_puddle()
	_lane_lamps()
	Game.city.changed.connect(func(flag: String) -> void: if flag == "lane_lights": _lane_lamps())
	_buses()
	_home()
	_terrace()
	_drains()
	for stall: Node3D in get_tree().get_nodes_in_group(&"bhel_cart"):
		Interactable.make(stall, stall.global_transform * Vector3(0, 0, 1.4), "Bhel, medium spicy  ₹30", _bhel, 1.7, _free)


	for mat: String in ["mat", "court"]:
		var at := Vector3(-24, 0.17, 62) if mat == "mat" else Vector3(-142, 0.17, 150)
		Interactable.make(self, Game.place(mat) + (Vector3(0, 0, -1.2) if mat == "mat" else Vector3(-1.6, 0, 0)), "Join the kabaddi", func() -> void:
			world.play_at(at), 2.6, func() -> bool: return _free() and Game.pulse.hour() > 6.5 and Game.pulse.hour() < 22.0)


func _free() -> bool:
	return world.mission == null and not Game.goal.get("busy", false)


func player() -> Player:
	return Game.player as Player


## Stand still and do it.
func _act(clip: StringName, speed := 1.2) -> void:
	player().mode = Player.Mode.BUSY
	await player().actor.play_once(clip, speed)
	player().mode = Player.Mode.WALK


func _bhel() -> void:
	if Game.money < 30:
		Game.say("Bhelwala", "Thirty. The sunset is free, the bhel is not.")
		return
	Game.earn(-30)
	await _act(&"consume", 0.8)
	Game.say("Bhelwala", "Medium spicy means your medium or my medium? ...Too late.")


# ---------------------------------------------------------------- buses


func _buses() -> void:
	for stop: String in Game.plan.stops:
		var at := Game.place(Game.plan.stops[stop])
		Interactable.make(self, at, "Wait for a bus", func() -> void: _ride_bus(stop), 2.4, _free)


## The fare is fixed. The journey is as long as the roads are today.
func bus_minutes(from: Vector3, to: Vector3) -> float:
	var p := Game.pulse
	return Game.planner.distance(from, to) / 11.0 * (1.0 + 1.6 * p.congestion + 0.6 * p.rain + 2.5 * p.water)


func _ride_bus(from: String) -> void:
	var here := Game.place(Game.plan.stops[from])
	var ids: Array = Game.plan.stops.keys().filter(func(s: String) -> bool: return s != from)
	var labels: Array = ids.map(func(s: String) -> String: return "%s   ₹6,  about %d min" % [Game.plan.districts[s][0], int(bus_minutes(here, Game.place(Game.plan.stops[s])))])
	labels.append("Walk instead")
	var mood := "Standing room only, and not much of that." if Game.pulse.surge > 0.5 else ("The road is a river. The bus is optimistic." if Game.pulse.water > 0.35 else "Here it comes. Nobody believes it yet.")
	var pick: int = await world.hud.ask("Bus stop", mood, labels)
	if pick >= ids.size():
		return
	if Game.money < 6:
		Game.say("Conductor", "Six rupees. No? Then legs.")
		return
	Game.earn(-6)
	var to := Game.place(Game.plan.stops[ids[pick]])
	var took := bus_minutes(here, to)
	player().mode = Player.Mode.BUSY
	await world.hud.fade(true, "%s  »  %s" % [Game.plan.districts[from][1], Game.plan.districts[ids[pick]][1]])
	Game.pulse.advance(took)
	player().global_position = to + Vector3(0, 0.2, 0.8)
	player().velocity = Vector3.ZERO
	player().rig.snap(deg_to_rad(Game.plan.places[Game.plan.stops[ids[pick]]][3]) + PI)
	await get_tree().create_timer(0.8).timeout
	await world.hud.fade(false)
	player().mode = Player.Mode.WALK
	Game.toast.emit("%d minutes on the 169." % int(took))


# ---------------------------------------------------------------- home


func _home() -> void:
	var at := Game.place(HOMES.get(Game.cast_id, "chawl_steps"))
	var door := Interactable.make(self, at, "Go home for a bit", _indoors, 2.2, _free)
	door.name = "Home"


func move_home() -> void:
	(get_node("Home") as Node3D).global_position = Game.place(HOMES.get(Game.cast_id, "chawl_steps"))


func _indoors() -> void:
	var pick: int = await world.hud.ask(Game.lives.lives[Game.cast_id].profile.name, "Home. It smells of dal and somebody else's radio.", ["Sleep till morning", "Rest till evening", "Change clothes", "Back out"])
	match pick:
		0: await _rest(390.0, "Sleeping.")
		1: await _rest(1050.0, "Ten minutes, which became an afternoon.")
		2:
			Game.style.outfit = int(Game.style.outfit) + 1
			Game.styles[Game.cast_id] = Game.style.duplicate()
			player().actor.apply_style(Game.style)
			Sound.play("ui_tick")
			_indoors()


func _rest(minute: float, caption: String) -> void:
	player().mode = Player.Mode.BUSY
	await world.hud.fade(true, caption)
	Game.skip_to(minute)
	world.air.set_now(Game.pulse.hour(), Game.pulse.rain, Game.pulse.cloud, minf(1.0, Game.pulse.rain * 2.0))
	await get_tree().create_timer(0.8).timeout
	await world.hud.fade(false)
	player().mode = Player.Mode.WALK
	Game.save_game()


# ---------------------------------------------------------------- the terrace


func _terrace() -> void:
	var roof := Vector3(18.0, 24.35, 30.6)
	var door := Vector3(9.3, 0.17, 30.6)
	Interactable.make(self, door, "Up to the terrace", func() -> void: _lift(roof + Vector3(-5.5, 0.2, 5), PI / 2), 2.0, func() -> bool: return _free() and player().global_position.y < 5.0)
	Interactable.make(self, roof + Vector3(-5.5, 0, 5), "Back down to the street", func() -> void: _lift(door + Vector3(-0.8, 0.2, 0), -PI / 2), 2.2, func() -> bool: return player().global_position.y > 5.0)
	var rail := StaticBody3D.new()  # the parapet is drawn already; this stops anyone stepping over it
	add_child(rail)
	for w: Array in [[Vector3(0, 1, -9.9), Vector3(15, 4, 0.3)], [Vector3(0, 1, 9.9), Vector3(15, 4, 0.3)], [Vector3(-7.4, 1, 0), Vector3(0.3, 4, 20)], [Vector3(7.4, 1, 0), Vector3(0.3, 4, 20)]]:
		var c := CollisionShape3D.new()
		var b := BoxShape3D.new()
		b.size = w[1]
		c.shape = b
		rail.add_child(c)
		c.position = roof + w[0]


func _lift(to: Vector3, yaw: float) -> void:
	player().mode = Player.Mode.BUSY
	await world.hud.fade(true, "Seven floors. The lift is resting.")
	player().global_position = to
	player().velocity = Vector3.ZERO
	player().rig.snap(yaw)
	await world.hud.fade(false)
	player().mode = Player.Mode.WALK
	if to.y > 5.0:
		Game.note("terrace")


## The garden lane's lamps join the working ones when somebody gets them mended.
func _lane_lamps() -> void:
	if Game.city.has("lane_lights"):
		for lamp: StreetLamp in get_tree().get_nodes_in_group(&"dead_lamps"):
			lamp.remove_from_group(&"dead_lamps")
			lamp.add_to_group(&"street_lamps")
			lamp.lit = world.air.night > 0.4


# ---------------------------------------------------------------- water and drains


func _puddle() -> void:
	_flood = MeshInstance3D.new()
	var disc := CylinderMesh.new()
	disc.top_radius = Game.plan.flood[2]
	disc.bottom_radius = disc.top_radius
	disc.height = 0.02
	disc.radial_segments = 48
	_flood.mesh = disc
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0.20, 0.17, 0.12, 0.80)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.roughness = 0.04
	m.metallic_specular = 0.7
	m.normal_enabled = true
	var waves := NoiseTexture2D.new()
	waves.noise = FastNoiseLite.new()
	waves.as_normal_map = true
	waves.seamless = true
	m.normal_texture = waves
	m.normal_scale = 0.25
	m.uv1_scale = Vector3(14, 14, 1)
	_flood.material_override = m
	_flood.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(_flood)
	_flood.position = Vector3(Game.plan.flood[0], -0.1, Game.plan.flood[1])


func _drains() -> void:
	for g in GRATES:
		var litter := Node3D.new()
		add_child(litter)
		litter.global_position = g
		for k in 3:
			var bit: Node3D = load("res://props/cc0/%s.glb" % ["trashbag", "plastic_bottle_gallon", "cardboard_box_01"][k]).instantiate()
			litter.add_child(bit)
			bit.position = Vector3(k * 0.42 - 0.4, 0, (k % 2) * 0.3)
			bit.scale = Vector3.ONE * [0.7, 0.8, 0.6][k]
		Interactable.make(litter, g, "Clear the drain", func() -> void: _clear(litter), 1.8, func() -> bool: return _free() and litter.visible)
		_grates.append(litter)
	refresh_drains()


func refresh_drains() -> void:
	for g in _grates:
		g.visible = not Game.city.has("drains_clear")


func _clear(litter: Node3D) -> void:
	await _act(&"pickup", 1.2)
	litter.visible = false
	Sound.play("splash_1", litter.global_position)
	var left := _grates.filter(func(g: Node3D) -> bool: return g.visible).size()
	if left > 0:
		Game.toast.emit("Khadda Chowk: %d of %d drains clear" % [_grates.size() - left, _grates.size()])
		return
	Game.city.mark("drains_clear")
	Game.city.regard(0.12)
	Game.note("bowl")
	Sound.play("cheer", litter.global_position, -6.0)
	Game.toast.emit("All five drains clear. Next time it pours, watch this corner.")


# ---------------------------------------------------------------- lost property


func _lose_something() -> void:
	var i := randi() % LOST.size()
	if LOST[i][0] == Game.cast_id:
		return
	_lost = Node3D.new()
	add_child(_lost)
	_lost.global_position = world.crowd._corner(player().global_position, 18.0, 60.0)
	_lost.add_child(load("res://props/cc0/cardboard_box_01.glb").instantiate())
	_lost.get_child(0).scale = Vector3.ONE * 0.42
	var light := OmniLight3D.new()
	light.light_color = Look.MARIGOLD
	light.omni_range = 1.6
	light.position.y = 0.5
	_lost.add_child(light)
	Interactable.make(_lost, _lost.global_position, "Somebody dropped this", func() -> void:
		_carrying = i
		_lost.queue_free()
		_lost = null
		await _act(&"pickup", 1.4)
		var who: String = LOST[i][0]
		Game.toast.emit("It's %s. %s's, by the look of it. Try %s." % [LOST[i][1], Game.lives.lives[who].profile.name, Game.lives.where(who)]), 1.7, _free)


## Called when the player greets someone. True if that settled it.
func hand_back(id: String) -> bool:
	if _carrying < 0 or LOST[_carrying][0] != id:
		return false
	var line: String = LOST[_carrying][2]
	_carrying = -1
	_lost_wait = 150.0
	Game.warm(id, 0.2)
	Game.city.regard(0.05)
	Game.earn(10, "Found and returned")
	await world.hud.ask(Game.lives.lives[id].profile.name, line, ["Keep it on a string."])
	return true


# ---------------------------------------------------------------- photographs


func snap_photo() -> void:
	var p := player()
	if p == null or world.hud.busy():
		return
	world.hud.set_shown(false)
	await RenderingServer.frame_post_draw
	await RenderingServer.frame_post_draw
	var image := get_viewport().get_texture().get_image()
	world.hud.set_shown(true)
	Sound.play("ui_tick")
	if not OS.has_feature("web"):
		DirAccess.make_dir_recursive_absolute("user://photos")
		image.save_jpg("user://photos/day%d_%04d.jpg" % [Game.pulse.day, int(Game.pulse.minute)], 0.9)
	var cam := get_viewport().get_camera_3d()
	var seen: Array = []
	for id: String in Game.plan.places:
		if _framed(cam, Game.place(id) + Vector3.UP * 1.4, 32.0):
			seen.append(id)
	for id: String in world.crowd.named:
		if world.crowd.named[id].visible and _framed(cam, world.crowd.named[id].global_position + Vector3.UP * 1.4, 18.0):
			seen.append(id)
	photographed.emit(seen)
	Game.toast.emit("Click." if OS.has_feature("web") else "Click. Saved to your photos.")


func _framed(cam: Camera3D, at: Vector3, reach: float) -> bool:
	return cam.global_position.distance_to(at) < reach and cam.is_position_in_frustum(at)


# ---------------------------------------------------------------- somebody else's auto


func _joyride(delta: float) -> void:
	var p := player()
	var v := p.vehicle
	if _ride.is_empty():
		if v == null or v.has_meta("settled"):
			return
		_ride = {"vehicle": v, "from": v.global_position, "score": 0, "combo": 0, "cool": 0.0, "left": 0.0, "kind": v.kind}
		Game.city.regard(-0.05)
		_chaser = Person.new()
		world.add_child(_chaser)
		_chaser.setup("x_worker")
		_chaser.global_position = v.global_position + Vector3(2.4, 0.1, -3.0)
		Game.say("Owner", {"auto": "ARRE! That's my auto! I went for ONE chai!", "bicycle": "My cycle! It doesn't even have brakes! I'm telling you as a friend!"}.get(v.kind, "Hello? HELLO? That is not your %s!" % str(v.kind).replace("car_", "").replace("hatch", "car").replace("sedan", "car")))
		return
	if not is_instance_valid(_ride.vehicle):
		_end_ride()
		return
	var car: Drivable = _ride.vehicle
	var home: float = car.global_position.distance_to(_ride.from)
	if is_instance_valid(_chaser):  # runs until out of breath, then waits at the spot
		var to := car.global_position - _chaser.global_position
		to.y = 0
		if home < 55.0 and to.length() > 3.0 and p.vehicle == car:
			_chaser.face(car.global_position, delta, 9.0)
			_chaser.global_position += to.normalized() * 5.2 * delta
			_chaser.actor.locomote(5.2)
		else:
			_chaser.actor.play(&"call")
	if p.vehicle == car:
		_ride.left = 0.0
		_ride.cool -= delta
		if car.velocity.length() > 7.0 and _ride.cool <= 0.0 and _near_miss(car):
			_ride.cool = 1.1
			_ride.combo += 1
			_ride.score += 10 * _ride.combo
			Game.toast.emit("Close!  x%d" % _ride.combo if _ride.combo < 4 else "Gutter ballet!  x%d" % _ride.combo)
		if Engine.get_process_frames() % 30 == 0 and world.mission == null:
			Game.objective_changed.emit("उधार · Not exactly yours", "Style: %d\nBring it back to where you found it: %d m" % [_ride.score, int(home)])
		return
	_ride.left += delta
	if home < 12.0:
		Game.city.regard(0.07)
		Game.city.mark("returned_auto")
		Game.earn(mini(60, int(_ride.score / 4.0)), "Owner's tip, for style") if _ride.score > 30 else null
		Game.say("Owner", "...You brought it BACK? And filled the tank? No? Still. Nobody brings it back." if _ride.score < 60 else "I saw that turn. My brother saw that turn. Do NOT do it again. Teach me.")
		_end_ride()
	elif _ride.left > 14.0:
		Game.city.regard(-0.10)
		Game.city.mark("helped_joyride")
		Game.earn(-mini(Game.money, 60), "Fine, and a lecture")
		Game.say("Havaldar Shinde", "Abandoned vehicle, obstructing a goat. That was you. Sixty rupees. And say sorry to the goat.")
		_end_ride()


func _near_miss(car: Drivable) -> bool:
	for other: TrafficSim.Car in Game.traffic.sim.cars:
		var pose: Vector3 = Game.traffic.sim.pose(other)
		var d := Vector2(pose.x - car.global_position.x, pose.y - car.global_position.z).length()
		if d < 2.9 and d > 1.0:
			return true
	return false


func _end_ride() -> void:
	if is_instance_valid(_ride.get("vehicle")):
		_ride.vehicle.set_meta("settled", true)  # the owner has given up being surprised by you
	if is_instance_valid(_chaser):
		_chaser.queue_free()
	_ride = {}
	if world.mission == null:
		Game.objective_changed.emit("", "")


# ---------------------------------------------------------------- every moment


func _process(delta: float) -> void:
	var p := player()
	if p == null:
		return
	var depth := Game.pulse.water
	_flood.visible = depth > 0.04
	_flood.position.y = -0.03 + depth * 0.34
	(_flood.material_override as StandardMaterial3D).uv1_offset.x += delta * 0.01
	if Input.is_action_just_pressed("photo"):
		snap_photo()
	_joyride(delta)
	_tick -= delta
	if _tick > 0.0:
		return
	_tick = 0.7
	if Game.city.days_since("drains_clear") > 8:  # plastic comes back. It always comes back
		Game.city.clear("drains_clear")
		refresh_drains()
	for id: String in CityNotes.all():
		if not Game.notes.has(id) and p.mode == Player.Mode.WALK and not world.hud.busy():
			for place: String in CityNotes.all()[id].places:
				if Game.plan.places.has(place) and Game.place(place).distance_to(p.global_position) < 5.0:
					Game.note(id)
	if _lost == null and _carrying < 0 and world.mission == null:
		_lost_wait -= 0.7
		if _lost_wait <= 0.0:
			_lost_wait = 90.0
			_lose_something()

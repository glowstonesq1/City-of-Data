extends Node3D
## Draws TrafficSim. The simulation decides where vehicles are; this places bodies, wheels, drivers and horns there.

const FLEET := [["auto", 2.7, 8.4], ["taxi", 4.0, 10.0], ["auto", 2.7, 8.8], ["car_hatch", 3.7, 10.5], ["scooter", 1.95, 10.0], ["taxi", 4.0, 9.6], ["bus", 10.5, 8.0], ["car_sedan", 4.3, 10.8], ["auto", 2.7, 8.2], ["motorbike", 2.0, 11.5]]
const DRIVERS := {"auto": ["raju", "vitthal"], "scooter": ["kabir", "ira", "sunita_tai"], "motorbike": ["ronnie", "aarav"], "taxi": ["prakash_kaka"], "bus": ["shinde"], "car_hatch": ["kabir"], "car_sedan": ["prakash_kaka"]}
const PAINT: Array[Color] = [Color(0.72, 0.74, 0.76), Color(0.16, 0.24, 0.42), Color(0.55, 0.10, 0.10), Color(0.90, 0.89, 0.85), Color(0.10, 0.11, 0.12), Color(0.35, 0.42, 0.38)]

var sim: TrafficSim
var views := {}  ## car id -> Node3D
var _honk := 0.0


func _ready() -> void:
	sim = TrafficSim.new(Game.plan, 7)
	Game.traffic = self
	var count := {"low": 16, "medium": 24}.get(Quality.level(), 32) as int
	for i in count:
		var f: Array = FLEET[i % FLEET.size()]
		var car := sim.add_car(f[0], f[1], f[2])
		if car:
			_spawn(car, i)
	for i in 100:
		sim.step(0.1)


func _spawn(car: TrafficSim.Car, i: int) -> void:
	var view := Node3D.new()
	var model: Node3D = load("res://vehicles/%s.glb" % car.kind).instantiate()
	view.add_child(model)
	add_child(view)
	for body: StaticBody3D in model.find_children("*", "StaticBody3D", true, false):
		body.collision_layer = 4
		body.collision_mask = 0
	var wheels: Array[Node3D] = []
	wheels.assign(model.find_children("Wheel*", "Node3D", true, false))
	view.set_meta("wheels", wheels)
	view.set_meta("y", 0.0)
	var pool: Array = DRIVERS.get(car.kind, [])
	var seat := model.find_child("Driver", true, false) as Node3D
	if pool and seat:
		var who := Actor.new()
		who.cast_id = pool[i % pool.size()]
		view.add_child(who)
		who.position = seat.position - Vector3.UP * 0.50
		who.play(&"drive", 0.0)
		who.set_detail(false)
		who.pose_only()
	views[car.id] = view


func _physics_process(delta: float) -> void:
	sim.rain = Game.pulse.rain
	sim.obstacles.clear()
	var p := Game.player as Player
	if p:
		sim.obstacles.append(Vector3(p.global_position.x, p.global_position.z, 1.1 if p.vehicle else 0.35))
	for d: Node in get_tree().get_nodes_in_group(&"parked"):
		if d is Drivable:
			sim.obstacles.append(Vector3(d.global_position.x, d.global_position.z, 0.9))
	for w: Vector3 in get_tree().get_first_node_in_group(&"crowd").in_the_road() if get_tree().has_group(&"crowd") else []:
		sim.obstacles.append(Vector3(w.x, w.z, 0.35))
	sim.step(delta)
	_honk -= delta
	for car in sim.cars:
		var view: Node3D = views[car.id]
		var pose := sim.pose(car)
		view.position = Vector3(pose.x, 0, pose.y)
		view.rotation.y = PI / 2 - pose.z
		for w: Node3D in view.get_meta("wheels"):
			w.rotate_object_local(Vector3.RIGHT, car.v * delta / 0.28)
		if car.honk and _honk <= 0.0 and p and view.global_position.distance_to(p.global_position) < 45.0:
			_honk = randf_range(0.8, 2.6)
			Sound.play("horn_" + ("auto" if car.kind == "auto" else ("bus" if car.kind == "bus" else ("bike" if car.kind in ["scooter", "motorbike"] else "car"))), view.global_position)
	for s: Node3D in get_tree().get_nodes_in_group(&"signals"):
		_light(s, sim.light_for(s.get_meta("axis")))


func _light(mast: Node3D, state: String) -> void:
	if mast.get_meta("shown", "") == state:
		return
	mast.set_meta("shown", state)
	for pair: Array in [["Lamp_red", "red", Color(1.0, 0.10, 0.06)], ["Lamp_amber", "amber", Color(1.0, 0.62, 0.08)], ["Lamp_green", "green", Color(0.10, 1.0, 0.45)]]:
		var lens := mast.find_child(pair[0], true, false) as MeshInstance3D
		if lens == null:
			continue
		var on: bool = state == pair[1]
		var m := StandardMaterial3D.new()
		m.albedo_color = pair[2] * (1.0 if on else 0.14)
		m.emission_enabled = on
		m.emission = pair[2]
		m.emission_energy_multiplier = 5.0
		lens.material_override = m

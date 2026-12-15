class_name Drivable
extends CharacterBody3D
## Arcade handling for anything with wheels, tuned per vehicle. Built around a kit model with Wheel_* and Steer parts.

const TUNING := {  # top m/s, acceleration, brake, turn radius factor, lean, half extents
	"auto": [13.0, 4.2, 9.0, 0.62, 0.05, Vector3(0.64, 0.75, 1.28)],
	"taxi": [19.0, 5.2, 11.0, 0.50, 0.035, Vector3(0.80, 0.65, 1.95)],
	"car_hatch": [20.0, 5.6, 11.0, 0.52, 0.035, Vector3(0.80, 0.70, 1.80)],
	"car_sedan": [23.0, 6.0, 12.0, 0.48, 0.030, Vector3(0.86, 0.68, 2.10)],
	"scooter": [15.0, 5.6, 9.0, 0.82, -0.30, Vector3(0.32, 0.55, 0.85)],
	"motorbike": [21.0, 7.4, 10.0, 0.76, -0.36, Vector3(0.32, 0.55, 0.95)],
	"bicycle": [7.5, 2.8, 6.0, 0.90, -0.22, Vector3(0.25, 0.55, 0.85)],
	"bus": [15.0, 2.6, 7.0, 0.30, 0.02, Vector3(1.25, 1.40, 5.20)],
}

var kind := "auto"
var driver: Player
var speed := 0.0
var steer := 0.0
var odometer := 0.0
var _model: Node3D
var _wheels: Array[Node3D] = []
var _front: Array[Node3D] = []
var _bar: Node3D
var _seat: Node3D
var _lean := 0.0
var _engine: AudioStreamPlayer3D


## Turn a parked scenery vehicle into a live one in the same place.
static func claim(parked: Node3D) -> Drivable:
	var d := Drivable.new()
	d.kind = parked.scene_file_path.get_file().get_basename()
	if not TUNING.has(d.kind):
		d.kind = "auto"
	parked.get_tree().current_scene.add_child(d)
	d.global_position = parked.global_position + Vector3.UP * 0.05
	d.global_rotation.y = parked.global_rotation.y
	parked.queue_free()
	return d


func _ready() -> void:
	collision_layer = 4
	collision_mask = 1 | 4
	floor_snap_length = 0.4
	_model = load("res://vehicles/%s.glb" % kind).instantiate()
	for body in _model.find_children("*", "StaticBody3D", true, false):
		body.free()
	add_child(_model)
	for n: Node3D in _model.find_children("Wheel*", "Node3D", true, false):
		_wheels.append(n)
		if n.name.begins_with("Wheel_f") and kind not in ["scooter", "motorbike", "bicycle", "auto"]:
			_front.append(n)
	_bar = _model.find_child("Steer", true, false)
	if _bar:
		var wheel := _model.find_child("Wheel_f", true, false) as Node3D
		if wheel:
			wheel.reparent(_bar)
	_seat = _model.find_child("Driver", true, false)
	var half: Vector3 = TUNING[kind][5]
	var shape := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = half * 2.0 - Vector3(0, 0.36, 0)
	shape.shape = box
	shape.position.y = half.y + 0.22
	add_child(shape)
	for end: float in [-0.72, 0.72]:  # suspension feelers, so kerbs are bumps rather than walls
		var foot := CollisionShape3D.new()
		var ray := SeparationRayShape3D.new()
		ray.length = 0.42
		foot.shape = ray
		foot.rotation_degrees.x = 90
		foot.position = Vector3(0, 0.42, half.z * end)
		add_child(foot)
	_engine = Sound.engine(self, kind)


func seat_position() -> Vector3:
	var base := _seat.global_position if _seat else global_position + Vector3.UP * 0.6
	return base - Vector3.UP * 0.50  # the drive pose sits half a metre above its origin


func exit_position() -> Vector3:
	var half: Vector3 = TUNING[kind][5]
	for side: float in [-1.0, 1.0]:  # kerb side first
		var at := global_position + global_basis.x * side * -(half.x + 0.75) + Vector3.UP * 0.3
		var q := PhysicsRayQueryParameters3D.create(global_position + Vector3.UP, at + Vector3.UP, 1, [get_rid()])
		if get_world_3d().direct_space_state.intersect_ray(q).is_empty():
			return at
	return global_position - global_basis.z * (half.z + 1.0) + Vector3.UP * 0.3


func _physics_process(delta: float) -> void:
	var t: Array = TUNING[kind]
	var gas := 0.0
	var turn := 0.0
	var hand := false
	if driver:
		var m := Controls.move()
		gas = -m.y
		turn = -m.x
		hand = Controls.held("jump")
		if Input.is_action_just_pressed("horn"):
			Sound.play("horn_" + ("auto" if kind == "auto" else ("bike" if kind in ["scooter", "motorbike"] else ("bell" if kind == "bicycle" else "car"))), global_position)
			get_tree().call_group(&"crowd", &"hear_horn", global_position)
	var wet := Game.pulse.rain
	if gas > 0.05:
		speed = move_toward(speed, t[0] * gas, (t[1] if speed >= 0 else t[2]) * delta)
	elif gas < -0.05:
		speed = move_toward(speed, -3.5 if speed <= 0.2 else 0.0, (t[2] * lerpf(1.0, 0.6, wet) if speed > 0.2 else t[1] * 0.7) * delta)
	else:
		speed = move_toward(speed, 0.0, 1.6 * delta)
	if hand:
		speed = move_toward(speed, 0.0, t[2] * 1.2 * delta)
	steer = lerpf(steer, turn, 1.0 - exp(-7.0 * delta))
	var grip := clampf(absf(speed) / 4.0, 0.0, 1.0) / (1.0 + absf(speed) * 0.075)
	rotate_y(steer * t[3] * 2.6 * grip * signf(speed) * delta)
	var fwd := global_basis.z
	var side_slip := lerpf(0.0, 0.10, wet) * steer * absf(speed)
	velocity.x = fwd.x * speed + global_basis.x.x * -side_slip
	velocity.z = fwd.z * speed + global_basis.x.z * -side_slip
	velocity.y = -1.5 if is_on_floor() else velocity.y - 16.0 * delta
	var before := speed
	move_and_slide()
	var real := Vector3(get_real_velocity().x, 0, get_real_velocity().z).dot(fwd)
	if absf(real) < absf(speed) * 0.55 and absf(before) > 2.0 and get_slide_collision_count() > 0:
		for i in get_slide_collision_count():
			if absf(get_slide_collision(i).get_normal().y) < 0.5:
				if absf(before) > 5.0:
					Sound.play("thud", global_position)
					if driver:
						driver.rig.shake = minf(1.0, absf(before) / 14.0)
				speed = real * 0.4
				break
	odometer += absf(speed) * delta
	for w in _wheels:
		w.rotate_object_local(Vector3.RIGHT, speed * delta / 0.28)
	for w in _front:
		w.rotation.y = 0.0
	if _bar:
		_bar.rotation.y = steer * 0.55
	_lean = lerpf(_lean, steer * clampf(speed / 9.0, -1.0, 1.0) * t[4], 1.0 - exp(-6.0 * delta))
	_model.rotation.z = _lean
	_model.rotation.x = lerpf(_model.rotation.x, clampf((before - speed) * 0.0 - gas * 0.018, -0.03, 0.03), 1.0 - exp(-5.0 * delta))
	if driver:
		driver.actor.rotation.z = _lean
	if _engine:
		_engine.pitch_scale = 0.75 + absf(speed) / t[0] * 1.05 + absf(gas) * 0.12
		_engine.volume_db = lerpf(_engine.volume_db, (-13.0 if driver else -80.0), 1.0 - exp(-5.0 * delta))

class_name CameraRig
extends Node3D
## Over-the-shoulder orbit with wall push-in. Runs on its own branch so it never inherits body jitter.

const SHOULDER := 0.46
const DISTANCES: Array[float] = [2.7, 3.8, 5.6]

var yaw := 0.0
var pitch := -0.12
var zoom := 0
var shake := 0.0
var override_view: Transform3D  ## cutscenes and minigames take the camera by setting this
var overriding := false
var _vehicle: Drivable
var _focus := Vector3.ZERO
var _distance := 2.7
var _idle_look := 0.0
var _noise := FastNoiseLite.new()
var _time := 0.0

@onready var camera := Camera3D.new()


func _ready() -> void:
	top_level = true
	add_child(camera)
	camera.fov = 64.0
	camera.near = 0.08
	camera.far = 700.0
	camera.make_current()
	_focus = _anchor()


func snap(to_yaw: float) -> void:
	yaw = to_yaw
	_focus = _anchor()


func follow_vehicle(v: Drivable) -> void:
	_vehicle = v


func _anchor() -> Vector3:
	if _vehicle:
		return _vehicle.get_global_transform_interpolated().origin + Vector3.UP * 1.55
	return get_parent().get_global_transform_interpolated().origin + Vector3.UP * 1.50


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		_turn(event.screen_relative * 0.0026)
	elif event.is_action_pressed("camera"):
		zoom = (zoom + 1) % DISTANCES.size()


func _turn(by: Vector2) -> void:
	by *= float(Game.settings.sensitivity)
	yaw = wrapf(yaw - by.x, -PI, PI)
	pitch = clampf(pitch - by.y * (-1.0 if Game.settings.invert_y else 1.0), -1.15, 0.62)
	_idle_look = 0.0


func _process(delta: float) -> void:
	_time += delta
	_idle_look += delta
	var pad := Controls.take_look(delta)
	if pad != Vector2.ZERO:
		_turn(pad * 0.0030)
	if overriding:
		camera.global_transform = camera.global_transform.interpolate_with(override_view, 1.0 - exp(-5.0 * delta))
		return
	var goal := _anchor()
	_focus = _focus.lerp(goal, 1.0 - exp(-16.0 * delta))
	if _focus.distance_to(goal) > 8.0:
		_focus = goal
	var want := DISTANCES[zoom]
	var side := SHOULDER
	if _vehicle:
		want = 5.4 + 1.6 * zoom + _vehicle.velocity.length() * 0.10
		side = 0.0
		if _idle_look > 1.1 and _vehicle.velocity.length() > 2.0:  # drift back behind the vehicle
			yaw = lerp_angle(yaw, _vehicle.global_rotation.y + PI, 1.0 - exp(-2.2 * delta))
			pitch = lerpf(pitch, -0.20, 1.0 - exp(-1.5 * delta))
	var basis_now := Basis.from_euler(Vector3(pitch, yaw, 0))
	var pivot := _focus + basis_now.x * side
	var space := get_world_3d().direct_space_state
	var probe := SphereShape3D.new()
	probe.radius = 0.18
	var q := PhysicsShapeQueryParameters3D.new()
	q.shape = probe
	q.collision_mask = 1
	if _vehicle:
		q.exclude = [_vehicle.get_rid()]
	q.transform.origin = _focus  # first out to the shoulder, then back along the arm
	q.motion = pivot - _focus
	pivot = _focus + q.motion * space.cast_motion(q)[0]
	q.transform.origin = pivot
	q.motion = basis_now.z * want
	var clear := want * space.cast_motion(q)[0]
	_distance = clear if clear < _distance else lerpf(_distance, clear, 1.0 - exp(-4.0 * delta))
	shake = maxf(0.0, shake - delta * 1.6)
	var s: float = shake * shake * float(Game.settings.camera_motion)
	var jitter := Vector3(_noise.get_noise_2d(_time * 900, 0), _noise.get_noise_2d(0, _time * 900), 0) * s * 0.30
	camera.global_transform = Transform3D(basis_now, pivot + basis_now.z * _distance + basis_now * jitter)
	var speed := _vehicle.velocity.length() if _vehicle else 0.0
	camera.fov = lerpf(camera.fov, 64.0 + minf(12.0, speed * 0.7) * float(Game.settings.camera_motion), 1.0 - exp(-3.0 * delta))

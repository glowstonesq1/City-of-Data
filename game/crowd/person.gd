class_name Person
extends Node3D
## One resident: identity, role, where they are going and what they are doing. Walks the footpath graph.

var id := ""  ## set for named characters
var display := ""
var role := "commuter"
var cast_id := "kabir"
var actor: Actor
var path: PackedVector3Array = []
var ids: PackedInt64Array = []
var step := 0
var pace := 1.3
var base_pace := 1.3
var pause := 0.0
var activity: StringName = &"idle"
var fixed := false  ## posted somewhere: vendors, players, sitters
var gone := false
var in_road := false
var talking_to_player := false
var home_yaw := 0.0
var _offset := Vector3.ZERO


func setup(cast: String, tint := Color.WHITE) -> void:
	cast_id = cast
	actor = Actor.new()
	actor.cast_id = cast
	add_child(actor)
	if tint != Color.WHITE:
		actor.tint_outfit(tint)
	_offset = Vector3(randf_range(-0.7, 0.7), 0, randf_range(-0.7, 0.7))


func travel(points: PackedVector3Array, point_ids: PackedInt64Array = []) -> void:
	path = points
	ids = point_ids
	step = 0
	fixed = false


func post(at: Vector3, yaw: float, clip: StringName) -> void:
	fixed = true
	path = []
	global_position = at
	home_yaw = yaw
	actor.rotation.y = yaw
	activity = clip
	actor.play(clip)


func arrived() -> bool:
	return step >= path.size()


func face(point: Vector3, delta: float, rate := 6.0) -> void:
	var to := point - global_position
	if Vector2(to.x, to.z).length() > 0.05:
		actor.rotation.y = lerp_angle(actor.rotation.y, atan2(to.x, to.z), 1.0 - exp(-rate * delta))


## Returns true while moving.
func walk(delta: float, hold: bool) -> bool:
	if arrived():
		return false
	if hold:
		actor.locomote(0.0)
		return false
	var goal := path[step] + _offset
	goal.y = global_position.y
	var to := goal - global_position
	if to.length() < 0.45:
		step += 1
		return not arrived()
	var dir := to.normalized()
	global_position += dir * pace * delta
	global_position.y = move_toward(global_position.y, 0.0 if in_road else 0.17, delta * 0.8)
	actor.rotation.y = lerp_angle(actor.rotation.y, atan2(dir.x, dir.z), 1.0 - exp(-7.0 * delta))
	actor.locomote(pace)
	return true


func set_umbrella(on: bool) -> void:
	if on and not has_meta("umbrella"):
		var prop: Node3D = load("res://props/street/kit/umbrella.glb").instantiate()
		actor.add_child(prop)
		prop.position = Vector3(-0.16, 1.55, 0.14)
		set_meta("umbrella", prop)
	elif not on and has_meta("umbrella"):
		get_meta("umbrella").queue_free()
		remove_meta("umbrella")

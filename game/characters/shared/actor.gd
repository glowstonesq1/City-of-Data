class_name Actor
extends Node3D
## A cast member's visible body: mesh, shared animation library, blinking, talking and held props.
## Holds no gameplay state. The player, NPCs and cutscenes all drive one of these.

const CANONICAL_HIP := 0.8739  ## pelvis height of the rig the clips were retargeted on
const LOOPING: Array[StringName] = [&"idle", &"walk", &"walk_formal", &"jog", &"sprint", &"jump_air", &"talk", &"sit", &"sit_talk", &"drive",
	&"fix", &"dance", &"push", &"crouch", &"phone", &"fold_arms", &"carry", &"no", &"rail", &"call", &"bat_idle", &"slide"]
## Metres per second at which each gait's feet do not slide, for a canonical-height body.
const GAIT_SPEED := {&"walk": 1.35, &"walk_formal": 1.25, &"carry": 1.1, &"jog": 3.3, &"sprint": 5.6}

static var _library: AnimationLibrary

@export var cast_id := "aarav"

var talking := false
var current: StringName
var _player: AnimationPlayer
var _skeleton: Skeleton3D
var _body: MeshInstance3D
var _clock := randf() * 4.0
var _next_blink := 1.0
var _smile := 0.0
var _stature := 1.0


func _ready() -> void:
	if _player == null:
		build()


func build() -> void:
	var model: Node3D = load("res://characters/%s/%s.glb" % [cast_id, cast_id]).instantiate()
	add_child(model)
	_skeleton = model.get_node("Rig/Skeleton3D")
	_body = _skeleton.get_node("Body")
	_stature = _skeleton.get_bone_global_rest(_skeleton.find_bone("pelvis")).origin.y / CANONICAL_HIP
	_skeleton.motion_scale = _stature
	_player = AnimationPlayer.new()
	model.add_child(_player)
	_player.root_node = ^".."
	_player.add_animation_library(&"", library())
	_player.playback_default_blend_time = 0.2
	play(&"idle")
	_player.seek(randf() * 2.0, true)


static func library() -> AnimationLibrary:
	if _library == null:
		var source: Node = load("res://characters/shared/humanoid_anims.glb").instantiate()
		_library = (source.find_children("*", "AnimationPlayer", true, false)[0] as AnimationPlayer).get_animation_library(&"")
		for clip in LOOPING:
			_library.get_animation(clip).loop_mode = Animation.LOOP_LINEAR
		source.free()
	return _library


func play(clip: StringName, blend := 0.2, speed := 1.0) -> void:
	if clip == current and _player.is_playing():
		_player.speed_scale = speed
		return
	current = clip
	_player.speed_scale = speed
	_player.play(clip, blend)


## Plays a one-shot and resolves when it ends (or is interrupted).
func play_once(clip: StringName, speed := 1.0) -> void:
	_player.stop(true)
	current = &""
	play(clip, 0.15, speed)
	await get_tree().create_timer(library().get_animation(clip).length / speed, false).timeout


## Picks the gait whose stride matches the ground speed, so feet stay planted.
func locomote(speed: float, walk: StringName = &"walk") -> void:
	if speed < 0.15:
		play(&"idle", 0.25)
	elif speed < 2.3:
		play(walk, 0.2, clampf(speed / (GAIT_SPEED[walk] * _stature), 0.6, 1.7))
	elif speed < 4.7:
		play(&"jog", 0.2, clampf(speed / (GAIT_SPEED[&"jog"] * _stature), 0.7, 1.4))
	else:
		play(&"sprint", 0.2, clampf(speed / (GAIT_SPEED[&"sprint"] * _stature), 0.75, 1.35))


## Attach a prop to a bone; returns the attachment so the caller can free it.
func hold(prop: Node3D, bone := "hand_r") -> BoneAttachment3D:
	var mount := BoneAttachment3D.new()
	_skeleton.add_child(mount)
	mount.bone_name = bone
	mount.add_child(prop)
	return mount


func head_position() -> Vector3:
	return _skeleton.global_transform * _skeleton.get_bone_global_pose(_skeleton.find_bone("head")).origin


func set_smile(amount: float) -> void:
	_smile = amount


const OUTFITS: Array[Color] = [Color.WHITE, Color(1.0, 0.62, 0.50), Color(0.62, 0.92, 0.66), Color(0.95, 0.86, 0.45), Color(0.72, 0.62, 0.98), Color(0.55, 0.80, 1.0), Color(1.0, 0.66, 0.82), Color(0.45, 0.45, 0.50)]
const SKINS: Array[Color] = [Color.WHITE, Color(1.16, 1.14, 1.12), Color(1.07, 1.06, 1.05), Color(0.86, 0.84, 0.83), Color(0.70, 0.67, 0.66), Color(0.55, 0.52, 0.51)]
const HAIRS: Array[Color] = [Color.WHITE, Color(1.8, 1.25, 1.0), Color(2.5, 1.6, 1.1), Color(2.6, 1.0, 0.85), Color(4.2, 4.3, 4.4), Color(1.1, 1.5, 2.4)]
const HEIGHTS: Array[float] = [1.0, 0.94, 0.97, 1.03, 1.06]


## Recolour the main garment, so one model can play several background people.
func tint_outfit(color: Color) -> void:
	_tint("Outfit", "cloth_", color)


## The player's own choices: indices into the palettes above.
func apply_style(style: Dictionary) -> void:
	_tint("Outfit", "cloth_", _pick(OUTFITS, style.get("outfit", 0)))
	_tint("Body", "skin_", _pick(SKINS, style.get("skin", 0)))
	_tint("Hair", "hair_", _pick(HAIRS, style.get("hair", 0)))
	scale = Vector3.ONE * float(_pick(HEIGHTS, style.get("height", 0)))


func _pick(list: Array, i: Variant) -> Variant:
	return list[posmod(int(i), list.size())]


func _tint(part: String, prefix: String, color: Color) -> void:
	var mesh: MeshInstance3D = _skeleton.get_node(part)
	for i in mesh.mesh.get_surface_count():
		var mat := mesh.mesh.surface_get_material(i) as StandardMaterial3D
		if mat and mat.resource_name.begins_with(prefix) and mat.albedo_texture and not mat.resource_name.contains("shoes"):
			var copy: StandardMaterial3D = mat.duplicate()
			copy.albedo_color = color
			mesh.set_surface_override_material(i, copy)


func set_detail(near: bool) -> void:
	set_process(near)
	_skeleton.get_node("Hair").cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if near else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF


## Hold the current pose without animating: drivers behind a windscreen, people far away.
func pose_only() -> void:
	_player.advance(0.4)
	_player.process_mode = Node.PROCESS_MODE_DISABLED


func animate(on: bool) -> void:
	_player.process_mode = Node.PROCESS_MODE_INHERIT if on else Node.PROCESS_MODE_DISABLED


func _process(delta: float) -> void:
	_clock += delta
	var blink := 0.0
	if _clock > _next_blink:
		var t := (_clock - _next_blink) / 0.16
		blink = sin(clampf(t, 0.0, 1.0) * PI)
		if t >= 1.0:
			_next_blink = _clock + randf_range(1.8, 5.5)
	_body.set_blend_shape_value(0, blink)
	var mouth := absf(sin(_clock * 11.0) * sin(_clock * 3.7 + 0.6)) * 0.34 if talking else 0.0
	_body.set_blend_shape_value(1, move_toward(_body.get_blend_shape_value(1), mouth, delta * 9.0))
	_body.set_blend_shape_value(2, move_toward(_body.get_blend_shape_value(2), _smile, delta * 2.0))

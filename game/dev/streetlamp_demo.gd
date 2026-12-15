extends Node3D
## Pipeline proof: the Blender street lamp running in Godot.
## `godot --path game -- --shots=/abs/dir` saves the review screenshots and quits.

## The Blender preview cameras, kept in Blender coordinates: position, target, lens (mm), image size.
const BLENDER_SHOTS := {
	"full": [Vector3(4.9, -6.4, 1.65), Vector3(0, -0.75, 3.80), 30.0, Vector2i(900, 1300)],
	"base": [Vector3(0.75, -1.45, 1.05), Vector3(0, 0, 0.62), 40.0, Vector2i(1000, 1200)],
	"plates": [Vector3(0.62, -1.75, 2.05), Vector3(0, 0, 2.32), 45.0, Vector2i(1000, 1200)],
	"coil": [Vector3(-1.35, -0.85, 4.0), Vector3(-0.03, 0, 4.15), 50.0, Vector2i(1000, 1000)],
	"head": [Vector3(0.95, -2.75, 6.95), Vector3(0, -1.55, 7.42), 50.0, Vector2i(1200, 900)],
}

var _yaw := 0.75
var _pitch := -0.06
var _distance := 9.5

@onready var _lamp: StreetLamp = $StreetLamp
@onready var _camera: Camera3D = $Camera
@onready var _env: Environment = $WorldEnvironment.environment


func _ready() -> void:
	_build_staff()
	_set_night(false)
	_orbit()
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--shots="):
			_take_shots.call_deferred(arg.trim_prefix("--shots="))


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion and event.button_mask & MOUSE_BUTTON_MASK_LEFT:
		_yaw -= event.relative.x * 0.005
		_pitch = clampf(_pitch - event.relative.y * 0.005, -1.3, 0.35)
		_orbit()
	elif event is InputEventMouseButton and event.pressed:
		if event.button_index == MOUSE_BUTTON_WHEEL_UP:
			_distance = maxf(_distance * 0.92, 1.2)
		elif event.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			_distance = minf(_distance * 1.08, 25.0)
		_orbit()
	elif event is InputEventKey and event.pressed and not event.echo:
		match event.keycode:
			KEY_L: _set_night(not _lamp.lit)
			KEY_M: $Staff.visible = not $Staff.visible


func _orbit() -> void:
	var target := Vector3(0, lerpf(1.7, 3.7, clampf((_distance - 2.0) / 7.0, 0, 1)), 0.6)
	var back := Basis.from_euler(Vector3(_pitch, _yaw, 0)) * Vector3.BACK
	var eye := target + back * _distance
	eye.y = maxf(eye.y, 0.25)
	_camera.look_at_from_position(eye, target)


func _set_night(on: bool) -> void:
	_lamp.lit = on
	var sun: DirectionalLight3D = $Sun
	var sky: ProceduralSkyMaterial = _env.sky.sky_material
	# same sun direction as the Blender preview, (x, y, z) -> (x, z, -y)
	sun.basis = Basis.looking_at(Vector3(-0.472, -0.643, -0.604))
	sun.light_energy = 0.04 if on else 2.4
	sun.light_color = Color(0.6, 0.7, 1.0) if on else Color(1, 0.93, 0.82)
	sky.energy_multiplier = 0.06 if on else 1.7


## 2 m survey staff with 0.5 m bands, so scale can be read straight off a screenshot.
func _build_staff() -> void:
	for i in 4:
		var band := MeshInstance3D.new()
		var box := BoxMesh.new()
		box.size = Vector3(0.05, 0.5, 0.02)
		var mat := StandardMaterial3D.new()
		mat.albedo_color = Color(0.75, 0.08, 0.06) if i % 2 else Color(0.9, 0.9, 0.88)
		box.material = mat
		band.mesh = box
		band.position.y = 0.25 + 0.5 * i
		$Staff.add_child(band)
		var label := Label3D.new()
		label.text = "%.1f m" % (0.5 * (i + 1))
		label.font_size = 48
		label.pixel_size = 0.0032
		label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		label.position = Vector3(-0.34, 0.5 * (i + 1), 0)
		$Staff.add_child(label)


func _take_shots(dir: String) -> void:
	DirAccess.make_dir_recursive_absolute(dir)
	for night: bool in [false, true]:
		_set_night(night)
		await _settle()
		_save(get_viewport(), "%s/godot_game_%s.png" % [dir, "night" if night else "day"])
	_set_night(false)
	$Staff.visible = false
	for key: String in BLENDER_SHOTS:
		var shot: Array = BLENDER_SHOTS[key]
		var size: Vector2i = shot[3]
		var view := SubViewport.new()
		view.size = size
		view.msaa_3d = Viewport.MSAA_4X
		view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
		add_child(view)
		var cam := Camera3D.new()
		view.add_child(cam)
		cam.keep_aspect = Camera3D.KEEP_HEIGHT if size.y >= size.x else Camera3D.KEEP_WIDTH
		cam.fov = rad_to_deg(2.0 * atan(18.0 / shot[2]))  # Blender: 36 mm sensor on the long side
		cam.look_at_from_position(_to_godot(shot[0]), _to_godot(shot[1]))
		await _settle()
		_save(view, "%s/godot_%s.png" % [dir, key])
		view.queue_free()
	get_tree().quit()


func _to_godot(v: Vector3) -> Vector3:
	return Vector3(v.x, v.z, -v.y)


func _settle() -> void:
	for i in 20:
		await RenderingServer.frame_post_draw


func _save(view: Viewport, path: String) -> void:
	var err := view.get_texture().get_image().save_png(path)
	print("SHOT ", path, " ", error_string(err))

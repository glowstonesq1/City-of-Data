extends Node
## Autoload "Quality". Presets, plus an automatic mode that gives up resolution before it gives up the hero or the street.

const PRESETS := {  # msaa, shadow distance, shadow atlas, ssao, ssr, glow, scale, lod threshold
	"low": [0, 45.0, 2048, false, false, false, 0.70, 4.0],
	"medium": [1, 75.0, 2048, false, false, true, 0.85, 2.0],
	"high": [1, 110.0, 4096, true, true, true, 1.0, 1.2],
}

var active := "high"
var _time := 0.0
var _frames := 0
var _scale := 1.0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	Game.settings_changed.connect(apply)
	apply()


func level() -> String:
	var q: String = Game.settings.quality
	if q != "auto":
		return q
	return "low" if OS.has_feature("web") else ("medium" if OS.has_feature("mobile") else "high")


func apply() -> void:
	active = level()
	var p: Array = PRESETS[active]
	var view := get_viewport()
	view.msaa_3d = p[0]
	view.mesh_lod_threshold = p[7]
	_scale = p[6]
	view.scaling_3d_scale = _scale
	view.scaling_3d_mode = Viewport.SCALING_3D_MODE_FSR2 if RenderingServer.get_current_rendering_method() == "forward_plus" and _scale < 0.99 else Viewport.SCALING_3D_MODE_BILINEAR
	RenderingServer.directional_shadow_atlas_set_size(p[2], true)
	var air := get_tree().get_first_node_in_group(&"atmosphere")
	if air:
		var env: Environment = air.world.environment
		env.ssao_enabled = p[3]
		env.ssr_enabled = p[4]
		env.glow_enabled = p[5]
		air.sun.directional_shadow_max_distance = p[1]
	get_tree().root.content_scale_factor = clampf(float(Game.settings.text_scale), 0.8, 1.6)


func _process(delta: float) -> void:
	if Game.settings.quality != "auto" or get_tree().paused:
		return
	_time += delta
	_frames += 1
	if _time < 2.0:
		return
	var fps := _frames / _time
	_time = 0.0
	_frames = 0
	var goal := 28.0 if OS.has_feature("mobile") else 50.0
	var old := _scale
	if fps < goal:
		_scale = maxf(0.6, _scale - 0.08)
	elif fps > goal + 9.0:
		_scale = minf(PRESETS[active][6], _scale + 0.04)
	if not is_equal_approx(old, _scale):
		get_viewport().scaling_3d_scale = _scale

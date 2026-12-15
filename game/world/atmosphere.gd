class_name Atmosphere
extends Node3D
## Light, sky, haze and rain for a given hour and weather. It only renders; the Pulse simulation decides.

const KEYS := [  # hour, sun colour, sun energy, zenith, horizon, sky energy
	[0.0, Color(0.45, 0.55, 0.85), 0.05, Color(0.010, 0.014, 0.030), Color(0.060, 0.050, 0.055), 1.0],
	[5.3, Color(0.50, 0.55, 0.80), 0.05, Color(0.030, 0.045, 0.090), Color(0.16, 0.12, 0.12), 1.0],
	[6.4, Color(1.0, 0.62, 0.38), 0.75, Color(0.22, 0.34, 0.55), Color(0.95, 0.68, 0.50), 0.9],
	[8.5, Color(1.0, 0.86, 0.68), 1.9, Color(0.20, 0.40, 0.68), Color(0.82, 0.82, 0.78), 1.15],
	[12.5, Color(1.0, 0.95, 0.88), 2.5, Color(0.17, 0.38, 0.70), Color(0.76, 0.82, 0.85), 1.3],
	[16.2, Color(1.0, 0.88, 0.70), 2.2, Color(0.19, 0.38, 0.66), Color(0.84, 0.82, 0.76), 1.2],
	[17.9, Color(1.0, 0.72, 0.48), 1.7, Color(0.22, 0.36, 0.56), Color(0.93, 0.76, 0.60), 1.05],
	[18.9, Color(0.85, 0.55, 0.45), 0.35, Color(0.11, 0.17, 0.32), Color(0.56, 0.42, 0.42), 0.85],
	[19.7, Color(0.45, 0.55, 0.85), 0.05, Color(0.016, 0.022, 0.052), Color(0.105, 0.080, 0.085), 1.0],
	[24.0, Color(0.45, 0.55, 0.85), 0.05, Color(0.010, 0.014, 0.030), Color(0.060, 0.050, 0.055), 1.0],
]

var hour := 16.5
var rain := 0.0
var cloud := 0.35
var wetness := 0.0
var night := 0.0
var _lamps_lit := -1
var _sky_age := 99.0
var _flash := 0.0
var _next_flash := 8.0
var _simple := RenderingServer.get_current_rendering_method() == "gl_compatibility"  ## web and older phones

@onready var sun: DirectionalLight3D = $Sun
@onready var world: WorldEnvironment = $WorldEnvironment
@onready var drops: GPUParticles3D = $Rain
@onready var splashes: GPUParticles3D = $Splashes


func _ready() -> void:
	if _simple:
		((drops.draw_pass_1 as QuadMesh).material as StandardMaterial3D).distance_fade_mode = BaseMaterial3D.DISTANCE_FADE_DISABLED
	apply(0.0, true)


## Ease towards the simulation's weather; call every frame.
func follow(target_hour: float, target_rain: float, target_cloud: float, delta: float) -> void:
	hour = target_hour
	rain = move_toward(rain, target_rain, delta * 0.12)
	cloud = move_toward(cloud, target_cloud, delta * 0.08)
	wetness = move_toward(wetness, 1.0 if rain > 0.08 else 0.0, delta * (0.10 * rain + 0.004 if rain > 0.08 else 0.012))
	apply(delta)


func set_now(h: float, r: float, c: float, w: float) -> void:
	hour = h
	rain = r
	cloud = c
	wetness = w
	apply(0.0, true)


func apply(delta: float, force := false) -> void:
	var a: Array = KEYS[0]
	var b: Array = KEYS[-1]
	for i in KEYS.size() - 1:
		if hour >= KEYS[i][0] and hour <= KEYS[i + 1][0]:
			a = KEYS[i]
			b = KEYS[i + 1]
	var t: float = inverse_lerp(a[0], b[0], hour)
	var storm := clampf(rain * 1.2, 0.0, 1.0)
	night = 1.0 - smoothstep(5.6, 6.6, hour) if hour < 12.0 else smoothstep(18.2, 19.3, hour)
	var gloom := maxf(night, storm * 0.42)
	var day_angle := (hour - 6.0) / 12.6 * PI
	var up := sin(day_angle)
	var dark := night > 0.92
	var elevation := maxf(asin(clampf(up, -1, 1)) * 0.88, 0.10) if not dark else 0.9
	sun.rotation = Vector3(-elevation, (PI * 0.78 - (hour - 6.0) / 12.6 * PI * 1.1) if not dark else 0.6, 0)
	sun.light_color = (a[1] as Color).lerp(b[1], t)
	sun.light_energy = lerpf(a[2], b[2], t) * lerpf(1.0, 0.10, storm) * lerpf(1.0, 0.82, cloud)
	sun.shadow_opacity = lerpf(1.0, 0.5, storm)
	var zenith: Color = (a[3] as Color).lerp(b[3], t)
	var horizon: Color = (a[4] as Color).lerp(b[4], t)
	var env := world.environment
	_sky_age += delta
	if force or _sky_age > 0.4:  # the radiance map is costly; refresh it at a relaxed pace
		_sky_age = 0.0
		var sky: ShaderMaterial = env.sky.sky_material
		sky.set_shader_parameter("zenith", zenith)
		sky.set_shader_parameter("horizon", horizon)
		sky.set_shader_parameter("sun_tint", sun.light_color)
		sky.set_shader_parameter("cover", cloud)
		sky.set_shader_parameter("storm", storm)
		sky.set_shader_parameter("night_amount", night)
		sky.set_shader_parameter("energy", lerpf(a[5], b[5], t) * lerpf(1.0, 0.72, storm))
	var haze := horizon.lerp(Color(0.40, 0.44, 0.47) * lerpf(1.0, 0.12, night), storm * 0.8)
	env.fog_light_color = haze
	env.fog_density = lerpf(0.0016, 0.0120, storm) + 0.0012 * night
	env.ambient_light_energy = lerpf(0.92, 1.05, night)
	env.ambient_light_sky_contribution = lerpf(1.0, 0.25, night)
	env.ambient_light_color = Color(0.30, 0.31, 0.42)
	if _simple:  # this renderer tonemaps brighter and lights each large mesh with only a few lamps
		sun.light_energy *= 0.62
		env.ambient_light_energy = lerpf(0.62, 3.2, night)
		env.ambient_light_sky_contribution = lerpf(1.0, 0.0, night)
	env.glow_intensity = lerpf(0.35, 0.75, night)
	env.tonemap_exposure = lerpf(1.0, 1.18, storm) * lerpf(1.0, 1.25, night)
	RenderingServer.global_shader_parameter_set(&"wetness", wetness * (0.5 if _simple else 1.0))
	RenderingServer.global_shader_parameter_set(&"rain", rain)
	RenderingServer.global_shader_parameter_set(&"night", gloom)
	RenderingServer.global_shader_parameter_set(&"wind", 1.0 + rain * 2.4)
	drops.emitting = rain > 0.04
	splashes.emitting = rain > 0.04
	drops.amount_ratio = clampf(rain, 0.05, 1.0)
	splashes.amount_ratio = clampf(rain, 0.05, 1.0)
	var lit := 1 if gloom > 0.40 else 0
	if lit != _lamps_lit and is_inside_tree():
		_lamps_lit = lit
		get_tree().call_group(&"shop_lights", &"set_visible", lit == 1)
		for lamp: StreetLamp in get_tree().get_nodes_in_group(&"street_lamps"):
			lamp.lit = lit == 1
	_lightning(delta, storm)


func _lightning(delta: float, storm: float) -> void:
	if storm > 0.75:
		_next_flash -= delta
		if _next_flash <= 0.0:
			_next_flash = randf_range(9.0, 26.0)
			_flash = 1.0
			get_tree().call_group(&"thunder_listeners", &"thunder", randf_range(0.6, 2.8))
	if _flash > 0.0:
		_flash = maxf(0.0, _flash - delta * 3.2)
		world.environment.ambient_light_energy += _flash * _flash * 3.0 * (0.5 + 0.5 * sin(_flash * 60.0))


func _process(_delta: float) -> void:
	var cam := get_viewport().get_camera_3d()
	if cam:
		var ahead := -cam.global_basis.z
		ahead.y = 0
		drops.global_position = cam.global_position + ahead.normalized() * 6.0 + Vector3.UP * 9.0
		splashes.global_position = Vector3(cam.global_position.x, 0.18, cam.global_position.z) + ahead.normalized() * 7.0

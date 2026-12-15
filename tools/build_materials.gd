extends SceneTree
## Writes res://materials/kit/*.tres, the shared materials every kit asset uses.
## godot --headless --path game --script ../tools/build_materials.gd

const CC0 := "res://materials/cc0/"
# name: [texture set, uv scale, tint, grime, roughness multiplier, metal, two sided]
const SURFACES := {
	"plaster": ["painted_plaster_wall", 0.42, 1.0, 0.75, 1.0, 0.0, false],
	"plaster_peel": ["peeling_painted_wall", 0.33, 0.75, 0.8, 1.0, 0.0, false],
	"plaster_worn": ["damaged_plaster", 0.30, 0.15, 0.6, 1.0, 0.0, false],
	"concrete": ["dirty_concrete", 0.45, 0.72, 0.6, 1.0, 0.0, false],
	"roof_tiles": ["clay_roof_tiles_02", 0.50, 0.25, 0.2, 1.0, 0.0, false],
	"corrugated": ["corrugated_iron_02", 0.50, 0.55, 0.3, 1.0, 0.7, true],
	"corrugated_rust": ["rusty_corrugated_iron", 0.50, 0.0, 0.2, 1.0, 0.3, true],
	"shutter": ["painted_metal_shutter", 0.45, 0.85, 0.5, 0.9, 0.2, false],
	"wood": ["blue_painted_planks", 0.60, 0.92, 0.45, 1.0, 0.0, false],
	"metal": ["green_metal_rust", 0.60, 0.90, 0.35, 1.0, 0.25, false],
	"tiles": ["floor_tiles_06", 0.50, 0.0, 0.1, 0.7, 0.0, false],
	"marble": ["plastered_wall_04", 0.50, 0.9, 0.2, 0.45, 0.0, false],
	"plastic": ["plastered_wall_04", 0.80, 1.0, 0.12, 0.62, 0.0, false],
	"cloth": ["plastered_wall", 1.60, 1.0, 0.0, 1.0, 0.0, true],
	"bark": ["japanese_camphor_bark", 0.50, 0.35, 0.0, 1.0, 0.0, false],
	"palm_bark": ["palm_bark", 0.60, 0.2, 0.0, 1.0, 0.0, false],
	"rust_paint": ["rusty_painted_metal", 0.50, 0.6, 0.3, 1.0, 0.3, false],
	"kerb": ["concrete_pavement", 0.50, 0.75, 0.0, 1.0, 0.0, false],
	"brass": ["plastered_wall_04", 0.8, 1.0, 0.1, 0.5, 0.0, false],
}
# name: [a, scale, b, scale, blend lo, hi, tone, puddle]
const GROUNDS := {
	"road": ["asphalt_01", 0.33, "asphalt_01", 0.11, 0.50, 0.70, Color(0.66, 0.74, 0.88), 1.0],
	"paving": ["rectangular_paving", 0.40, "dirty_concrete", 0.30, 0.66, 0.69, Color(1.0, 0.97, 0.94), 0.5],
	"paving_hex": ["hexagonal_concrete_paving", 0.45, "dirty_concrete", 0.30, 0.66, 0.69, Color(0.95, 0.90, 0.86), 0.5],
	"yard": ["dirty_concrete", 0.30, "park_dirt", 0.35, 0.56, 0.62, Color(0.86, 0.82, 0.76), 0.65],
	"maidan": ["park_dirt", 0.30, "withered_grass", 0.35, 0.47, 0.57, Color(1.05, 0.96, 0.84), 0.5],
	"grass": ["withered_grass", 0.35, "grass_path_2", 0.30, 0.50, 0.60, Color(0.80, 0.98, 0.62), 0.6],
	"pitch": ["red_dirt_mud_01", 0.5, "park_dirt", 0.4, 0.62, 0.72, Color(1.15, 1.05, 0.92), 0.7],
	"sand": ["park_dirt", 0.22, "grass_path_2", 0.12, 0.70, 0.86, Color(1.12, 1.22, 1.22), 0.15],
	"ballast": ["gravel_floor_02", 0.5, "park_dirt", 0.4, 0.72, 0.80, Color(0.72, 0.66, 0.62), 0.2],
}
const LINEAR_MEANS := "res://materials/cc0_means.json"


func _init() -> void:
	DirAccess.make_dir_recursive_absolute("res://materials/kit")
	var means: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(LINEAR_MEANS))
	var noise := FastNoiseLite.new()
	noise.frequency = 0.012
	noise.fractal_octaves = 6
	var image := noise.get_seamless_image(512, 512)
	image.generate_mipmaps()
	var grime := ImageTexture.create_from_image(image)
	ResourceSaver.save(grime, "res://materials/kit/noise.res")
	grime = load("res://materials/kit/noise.res")
	for key: String in SURFACES:
		var s: Array = SURFACES[key]
		var m := _shader("surface_two_sided" if s[6] else "surface")
		_maps(m, s[0], "albedo_tex", "normal_tex", "arm_tex")
		var mean: Array = means[s[0]]
		m.set_shader_parameter("tex_mean", Vector3(mean[0], mean[1], mean[2]))
		m.set_shader_parameter("uv_scale", s[1])
		m.set_shader_parameter("tint", s[2])
		m.set_shader_parameter("grime", s[3])
		m.set_shader_parameter("rough_mul", s[4])
		m.set_shader_parameter("metal_mul", s[5])
		m.set_shader_parameter("takes_paint", 1.0 if key.begins_with("plaster") else 0.0)
		m.set_shader_parameter("grime_noise", grime)
		_save(m, key)
	for key: String in GROUNDS:
		var g: Array = GROUNDS[key]
		var m := _shader("ground")
		_maps(m, g[0], "albedo_tex", "normal_tex", "arm_tex")
		_maps(m, g[2], "albedo_b", "normal_b", "")
		for i in 2:
			m.set_shader_parameter(["scale_a", "scale_b"][i], [g[1], g[3]][i])
		m.set_shader_parameter("blend_lo", g[4])
		m.set_shader_parameter("blend_hi", g[5])
		m.set_shader_parameter("tone", g[6])
		m.set_shader_parameter("puddle", g[7])
		m.set_shader_parameter("noise", grime)
		_save(m, "ground_" + key)
	for pair: Array in [["sign_a", "sign_atlas_a"], ["sign_b", "sign_atlas_b"], ["hoarding", "sign_hoardings"], ["sign_bits", "sign_bits"]]:
		var m := _shader("sign")
		m.set_shader_parameter("albedo_tex", load("res://materials/signs/%s.jpg" % pair[1]))
		m.set_shader_parameter("glow", 0.45 if pair[0] == "sign_bits" else 0.9)
		m.set_shader_parameter("rotates", pair[0] == "hoarding")
		_save(m, pair[0])
	_save(_shader("window"), "glass")
	_save(_shader("lightbox"), "lightbox")
	var flat_leaf := _shader("leaf")
	flat_leaf.set_shader_parameter("cards", false)
	_save(flat_leaf, "leaf_flat")
	if ResourceLoader.exists("res://materials/foliage/leaf_cards.png"):
		for i in 1:
			var leaf := _shader("leaf")
			leaf.set_shader_parameter("albedo_tex", load("res://materials/foliage/leaf_cards.png"))
			_save(leaf, "leaf")
	var clear := StandardMaterial3D.new()
	clear.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	clear.vertex_color_use_as_albedo = true
	clear.albedo_color = Color(0.8, 0.9, 0.9, 0.34)
	clear.roughness = 0.06
	clear.cull_mode = BaseMaterial3D.CULL_DISABLED
	_save(clear, "glassware")
	var mirror := StandardMaterial3D.new()
	mirror.albedo_color = Color(0.75, 0.80, 0.82)
	mirror.metallic = 1.0
	mirror.roughness = 0.04
	_save(mirror, "mirror")
	for metal: Array in [["gold", Color.WHITE, 0.28, 1.0], ["chrome", Color(0.9, 0.9, 0.92), 0.12, 1.0], ["paint", Color.WHITE, 0.25, 0.0], ["rubber", Color.WHITE, 0.85, 0.0]]:
		var m := StandardMaterial3D.new()
		m.vertex_color_use_as_albedo = true
		m.albedo_color = metal[1]
		m.roughness = metal[2]
		m.metallic = metal[3]
		if metal[0] == "paint":
			m.clearcoat_enabled = true
			m.clearcoat = 0.6
			m.clearcoat_roughness = 0.12
		_save(m, metal[0])
	quit()


func _shader(file: String) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = load("res://materials/shaders/%s.gdshader" % file)
	return m


func _maps(m: ShaderMaterial, id: String, albedo: String, normal: String, arm: String) -> void:
	m.set_shader_parameter(albedo, load(CC0 + id + "_diff.jpg"))
	m.set_shader_parameter(normal, load(CC0 + id + "_nor_gl.jpg"))
	if arm:
		m.set_shader_parameter(arm, load(CC0 + id + "_arm.jpg"))


func _save(m: Material, key: String) -> void:
	m.resource_name = key
	var err := ResourceSaver.save(m, "res://materials/kit/%s.tres" % key)
	if err:
		printerr("could not save ", key, " ", error_string(err))

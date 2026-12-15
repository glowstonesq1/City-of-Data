extends SceneTree
## Assembles res://world/city.tscn from world/city_layout.json. Re-run after changing the layout:
## godot --headless --path game --script ../tools/build_city.gd

const KIT := "res://props/street/kit/"
var root_node: Node3D
var plan: Dictionary
var rng := RandomNumberGenerator.new()
var kerb: float


func _init() -> void:
	rng.seed = 1966
	plan = JSON.parse_string(FileAccess.get_file_as_string("res://world/city_layout.json"))
	kerb = plan.kerb
	root_node = Node3D.new()
	root_node.name = "City"
	root_node.set_script(load("res://world/city_stream.gd"))
	_streets()
	_buildings()
	_lamps()
	_trees()
	_props()
	_parked()
	_clutter()
	_signals()
	var scene := PackedScene.new()
	scene.pack(root_node)
	var err := ResourceSaver.save(scene, "res://world/city.tscn")
	print("CITY ", error_string(err), " nodes ", _count(root_node))
	quit()


func _count(n: Node) -> int:
	var total := 1
	for c in n.get_children():
		total += _count(c)
	return total


func _group(label: String) -> Node3D:
	var g := Node3D.new()
	g.name = label
	_own(root_node, g)
	return g


func _own(parent: Node, child: Node) -> void:
	parent.add_child(child, true)
	child.owner = root_node


## Small things are filed by 40 m squares so the game can hide whole squares that are too far away to matter.
func _bin(kind: String, x: float, z: float, reach: float) -> Node3D:
	var key := "%s_%d_%d" % [kind, floori(x / 40.0), floori(z / 40.0)]
	var holder := root_node.get_node_or_null(kind) as Node3D
	if holder == null:
		holder = _group(kind)
	var cell := holder.get_node_or_null(key) as Node3D
	if cell == null:
		cell = Node3D.new()
		cell.name = key
		_own(holder, cell)
		cell.set_meta("centre", Vector2((floori(x / 40.0) + 0.5) * 40.0, (floori(z / 40.0) + 0.5) * 40.0))
		cell.set_meta("reach", reach)
		cell.add_to_group(&"stream", true)
	return cell


func _place(parent: Node3D, path: String, x: float, y: float, z: float, turn := 0.0, scale := 1.0) -> Node3D:
	var n: Node3D = load(path).instantiate()
	_own(parent, n)
	n.position = Vector3(x, y, z)
	n.rotation_degrees.y = turn
	if scale != 1.0:
		n.scale = Vector3.ONE * scale
	return n


func _streets() -> void:
	var g := _group("Streets")
	_place(g, "res://environments/streets/streets.glb", 0, 0, 0)
	var body := StaticBody3D.new()
	body.name = "Ground"
	_own(g, body)
	_wall(body, Vector3(-11, -1, 0), Vector3(422, 2, 620))
	var beach := _wall(body, Vector3(-236, -1.295, 0), Vector3(28.4, 2, 620))  # slopes into the water with the sand
	beach.rotation.z = atan(0.91 / 28.0)
	_wall(body, Vector3(-249.0, 3, 0), Vector3(1, 10, 620))  # as far as you can wade, and the ends of the plan
	for z: float in [-240.0, 240.0]:
		_wall(body, Vector3(-60, 6, z), Vector3(400, 16, 1))
	var sea := MeshInstance3D.new()
	sea.name = "Sea"
	var plane := PlaneMesh.new()
	plane.size = Vector2(760, 1500)
	plane.subdivide_width = 90
	plane.subdivide_depth = 120
	sea.mesh = plane
	var water := ShaderMaterial.new()
	water.shader = load("res://materials/shaders/sea.gdshader")
	water.set_shader_parameter("noise", load("res://materials/kit/noise.res"))
	sea.material_override = water
	sea.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_own(g, sea)
	sea.position = Vector3(-622, -0.62, 0)


func _wall(body: Node, at: Vector3, size: Vector3) -> CollisionShape3D:
	var shape := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = size
	shape.shape = box
	_own(body, shape)
	shape.position = at
	return shape


func _buildings() -> void:
	var g := _group("Buildings")
	var sizes := {"chawl": Vector3(24, 16, 10), "deco": Vector3(18, 17, 14), "society": Vector3(20, 24, 15), "tower": Vector3(22, 75, 20), "irani": Vector3(16, 14, 16),
		"walkup": Vector3(9, 15.5, 11), "college": Vector3(48, 10, 10), "mill": Vector3(44, 8, 34), "office": Vector3(26, 69, 24)}
	for b: Array in plan.buildings:
		var file: String = "koli%d" % (absi(int(b[1] * 3.0 + b[2])) % 3) if b[0] == "koli" else b[0]
		var n := _place(g, "res://environments/buildings/%s.glb" % file, b[1], kerb, b[2], b[3])
		n.add_to_group(&"building_" + b[0], true)
		n.add_to_group(&"buildings", true)
		_shop_lights(g, n, b[0])
		if not sizes.has(b[0]):
			continue
		var occluder := OccluderInstance3D.new()
		var shape := BoxOccluder3D.new()
		var s: Vector3 = sizes[b[0]]
		shape.size = Vector3(s.x - 1.0, s.y - 1.0, s.z - 4.0)
		occluder.occluder = shape
		_own(g, occluder)
		occluder.transform = n.transform * Transform3D(Basis(), Vector3(0, s.y / 2, -(s.z / 2 + 1.4)))


func _shop_lights(parent: Node3D, building: Node3D, kind: String) -> void:
	var spots: Array = {"chawl": [-7.5, 0.0, 7.5], "deco": [-5.5, 5.5], "irani": [-3.0, 4.5], "shoprow": [-6.0, 0.0, 6.0], "walkup": [0.0], "station": [-10.0, 0.0, 10.0], "temple": [0.0], "college": [-17.0, -8.0, 0.0, 8.0, 17.0], "office": [-8.0, 0.0, 8.0], "koli": [0.0] if absi(int(building.position.x)) % 3 == 0 else [], "mill": [0.0], "stand": [-4.0, 4.0]}.get(kind, [])
	for x: float in spots:
		var light := OmniLight3D.new()
		light.light_color = Color(1.0, 0.82, 0.58) if int(x * 2) % 3 else Color(0.86, 0.93, 1.0)
		light.light_energy = 2.6
		light.omni_range = 8.5
		light.omni_attenuation = 1.3
		light.light_specular = 0.3
		light.distance_fade_enabled = true
		light.distance_fade_begin = 55.0
		light.distance_fade_length = 15.0
		light.visible = false
		_own(parent, light)
		light.transform = building.transform * Transform3D(Basis(), Vector3(x, 2.35, 1.5 if kind != "station" else -4.0))
		light.add_to_group(&"shop_lights", true)


func _lamps() -> void:
	for l: Array in plan.lamps:
		_place(_bin("Lamps", l[0], l[1], 130.0), "res://props/street/streetlamp/streetlamp.tscn", l[0], kerb, l[1], l[2]).add_to_group(&"street_lamps", true)
	for l: Array in plan.dead_lamps:  # dark until somebody gets them repaired
		_place(_bin("Lamps", l[0], l[1], 130.0), "res://props/street/streetlamp/streetlamp.tscn", l[0], kerb, l[1], l[2]).add_to_group(&"dead_lamps", true)


func _trees() -> void:
	for t: Array in plan.trees:
		_place(_bin("Trees", t[1], t[2], 190.0), "res://environments/trees/%s.glb" % t[0], t[1], kerb, t[2], rng.randf_range(0, 360), rng.randf_range(0.88, 1.16))


func _props() -> void:
	for p: Array in plan.props:
		var y := kerb
		if absf(p[1]) < 18 and absf(p[2]) < 4.6:
			y = 0.0
		elif p[1] < -222.0:
			y = kerb - 0.91 / 28.0 * (-222.0 - p[1])  # on the sand
		var n := _place(_bin("Props", p[1], p[2], 100.0), KIT + p[0] + ".glb", p[1], y, p[2], p[3])
		n.add_to_group(StringName(p[0]), true)


func _parked() -> void:
	for p: Array in plan.parked:
		var on_path: bool = p[0] in ["scooter", "motorbike", "bicycle"] or (absf(p[1]) < 60 and absf(p[2]) > 30 and absf(p[1]) > 8)
		var n := _place(_bin("Parked", p[1], p[2], 110.0), "res://vehicles/%s.glb" % p[0], p[1], kerb if on_path else 0.0, p[2], p[3])
		n.add_to_group(&"parked", true)


func _signals() -> void:
	var g := _group("Signals")
	# one mast per approach at the main crossing: near-left corner, facing oncoming drivers
	for s: Array in [["NS", 8.1, 7.4 + 1.2, 0.0], ["NS", -8.1, -8.6, 180.0], ["EW", -8.6, 6.1, -90.0], ["EW", 8.6, -6.1, 90.0]]:
		var n := _place(g, KIT + "signal.glb", s[1], kerb, s[2], s[3])
		n.set_meta("axis", s[0])
		n.add_to_group(&"signals", true)


func _clutter() -> void:
	## Small scanned props along the shopfronts and in the yards, so no wall reads as empty.
	var front := ["plastic_monobloc_chair_01", "plastic_crate_02", "plastic_crate_03", "cardboard_box_01", "wooden_crate_01", "old_tyre", "wooden_stool_01", "plastic_bottle_gallon", "barrel_03", "trashbag"]
	for b: Array in plan.buildings:
		var kind: String = b[0]
		if kind not in ["chawl", "deco", "society", "irani", "shoprow", "walkup"] or b[1] > 98 or absf(b[2]) > 219:
			continue
		var width: float = {"chawl": 24.0, "deco": 18.0, "society": 20.0, "irani": 16.0, "shoprow": 20.0, "walkup": 9.0}[kind]
		var basis := Basis(Vector3.UP, deg_to_rad(b[3]))
		for i in int(width / 2.6):
			if rng.randf() > 0.72:
				continue
			var local := Vector3(rng.randf_range(-width / 2 + 0.4, width / 2 - 0.4), 0, rng.randf_range(0.18, 0.46))
			var at := Vector3(b[1], kerb, b[2]) + basis * local
			var what: String = front[rng.randi() % front.size()]
			var g := _bin("Clutter", at.x, at.z, 45.0)
			var n := _place(g, "res://props/cc0/%s.glb" % what, at.x, at.y, at.z, b[3] + rng.randf_range(-40, 40))
			if what.contains("crate") and rng.randf() < 0.6:
				_place(g, "res://props/cc0/%s.glb" % what, at.x, at.y + 0.26, at.z, n.rotation_degrees.y + rng.randf_range(-12, 12))
	for i in 16:
		_place(_bin("Clutter", -38, -32, 45.0), "res://props/cc0/plastic_monobloc_chair_01.glb", -38 + cos(i * 1.7) * 4.2, kerb, -32 + sin(i * 1.7) * 3.4, rng.randf_range(0, 360)) if i < 6 else null
	for at: Vector3 in [Vector3(18, 0, -8.4), Vector3(-50, 0, 78), Vector3(70, 0, 6.6), Vector3(-17, 0, -6.6), Vector3(83, 0, -30)]:
		_place(_bin("Clutter", at.x, at.z, 45.0), KIT + "clutter.glb", at.x, kerb, at.z, rng.randf_range(-20, 20))

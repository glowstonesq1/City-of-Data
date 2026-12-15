extends SceneTree
## Checks the imported lamp against the measurements Blender wrote at export time.
## Run: godot --headless --path game --script res://tests/test_streetlamp.gd

const DIR := "res://props/street/streetlamp/"
var _failures := 0


func _init() -> void:
	var meta: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(DIR + "streetlamp.json"))
	var lamp: Node3D = load(DIR + "streetlamp.tscn").instantiate()
	root.add_child(lamp)
	await process_frame

	var body: MeshInstance3D = lamp.get_node("Model/StreetLamp_Body")
	var lens: MeshInstance3D = lamp.get_node("Model/StreetLamp_Lens")
	var box := (body.global_transform * body.get_aabb()).merge(lens.global_transform * lens.get_aabb())
	print("  bounds min ", box.position, " max ", box.end, " size ", box.size)
	check(box.position.distance_to(vec(meta.godot_min)) < 0.005, "minimum corner matches Blender")
	check(box.end.distance_to(vec(meta.godot_max)) < 0.005, "maximum corner matches Blender")
	check(box.end.y > 7.4 and box.end.y < 7.7, "stands 7.4-7.7 m above the pavement")
	check(box.end.z > 1.9 and box.position.z > -0.35, "arm points to +Z (Blender -Y)")
	for node: Node3D in [body, lens]:
		check(node.global_basis.is_equal_approx(Basis.IDENTITY), node.name + " has no leftover rotation or scale")

	var socket: Node3D = lamp.get_node("Model/LightSocket")
	check(socket.global_position.distance_to(vec(meta.godot_light_socket)) < 0.005, "light socket sits under the bowl")

	var tris := 0
	for mesh: Mesh in [body.mesh, lens.mesh]:
		for s in mesh.get_surface_count():
			tris += mesh.surface_get_arrays(s)[Mesh.ARRAY_INDEX].size() / 3
	print("  triangles ", tris)
	check(tris == int(meta.tris_lod0), "triangle count matches Blender")

	var mat: BaseMaterial3D = body.mesh.surface_get_material(0)
	check(body.mesh.get_surface_count() == 1, "body is a single draw surface")
	for tex: Array in [["albedo", mat.albedo_texture], ["normal", mat.normal_texture], ["roughness", mat.roughness_texture],
			["metallic", mat.metallic_texture], ["ao", mat.ao_texture]]:
		check(tex[1] != null and tex[1].get_width() == int(meta.atlas_px), "%s map is bound at full size" % tex[0])
	check(mat.normal_enabled and mat.ao_enabled, "normal and AO are enabled")
	check(mat.roughness_texture_channel == BaseMaterial3D.TEXTURE_CHANNEL_GREEN
			and mat.metallic_texture_channel == BaseMaterial3D.TEXTURE_CHANNEL_BLUE, "ORM channels are G/B")

	var shapes := lamp.find_children("*", "CollisionShape3D", true, false)
	check(shapes.size() == 2, "pole and muff have collision shapes")
	var space := lamp.get_world_3d().direct_space_state
	await physics_frame
	await physics_frame
	var hit := space.intersect_ray(PhysicsRayQueryParameters3D.create(Vector3(0, 1.5, 3), Vector3(0, 1.5, -3)))
	check(not hit.is_empty() and absf(hit.position.z - 0.08) < 0.015, "a ray at chest height hits the pole")

	lamp.lit = true
	check(lamp.get_node("Light").visible and lens.get_active_material(0).emission_enabled, "switches on")
	lamp.lit = false
	check(not lamp.get_node("Light").visible and not lens.get_active_material(0).emission_enabled, "switches off")

	print("FAILED: %d" % _failures if _failures else "ALL PASSED")
	quit(1 if _failures else 0)


func vec(a: Array) -> Vector3:
	return Vector3(a[0], a[1], a[2])


func check(ok: bool, what: String) -> void:
	print("  ", "ok   " if ok else "FAIL ", what)
	_failures += 0 if ok else 1

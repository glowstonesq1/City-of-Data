@tool
extends EditorScenePostImport
## Turns the glTF materials into proper skin, hair, eye and cloth. Keyed on the material name prefix from cast.py.


func _post_import(scene: Node) -> Object:
	for mesh_instance: MeshInstance3D in scene.find_children("*", "MeshInstance3D", true, false):
		for i in mesh_instance.mesh.get_surface_count():
			var mat := mesh_instance.mesh.surface_get_material(i) as StandardMaterial3D
			if mat == null:
				continue
			var label := mat.resource_name
			if label.begins_with("skin_"):
				mat.subsurf_scatter_enabled = true
				mat.subsurf_scatter_strength = 0.12
				mat.subsurf_scatter_skin_mode = true
				mat.rim_enabled = true
				mat.rim = 0.12
				mat.rim_tint = 0.8
			elif label.begins_with("hair_"):
				mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
				mat.alpha_scissor_threshold = 0.35
				mat.alpha_antialiasing_mode = BaseMaterial3D.ALPHA_ANTIALIASING_ALPHA_TO_COVERAGE
				mat.cull_mode = BaseMaterial3D.CULL_DISABLED
				mat.metallic_specular = 0.35
			elif label.begins_with("eye_"):
				mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
				mat.metallic_specular = 0.7
			elif label.begins_with("cloth_"):
				mat.cull_mode = BaseMaterial3D.CULL_DISABLED
				mat.metallic_specular = 0.3
	return scene

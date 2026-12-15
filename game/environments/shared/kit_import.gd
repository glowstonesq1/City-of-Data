@tool
extends EditorScenePostImport
## Kit assets carry material names only. Swap in the shared city materials and set draw distances.


func _post_import(scene: Node) -> Object:
	for part: MeshInstance3D in scene.find_children("*", "MeshInstance3D", true, false):
		for i in part.mesh.get_surface_count():
			var mat := part.mesh.surface_get_material(i)
			var key := mat.resource_name if mat else ""
			var path := "res://materials/kit/%s.tres" % key
			if ResourceLoader.exists(path):
				part.mesh.surface_set_material(i, load(path))
			elif key != "" and not key.begins_with("lamp_"):
				push_warning("%s: no kit material '%s'" % [get_source_file(), key])
		if part.name.begins_with("Detail"):
			part.visibility_range_end = 150.0 if get_source_file().contains("streets") else 85.0  # street patches are up to 80 m across
			part.visibility_range_end_margin = 8.0
			part.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF
	return scene

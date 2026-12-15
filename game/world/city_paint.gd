class_name CityPaint
extends RefCounted
## Gives each building instance its own limewash and its own hoarding, without duplicating materials.

const WASHES: Array[Color] = [Color(1, 1, 1), Color(1.0, 0.94, 0.87), Color(0.90, 0.96, 0.98), Color(0.99, 0.97, 0.86), Color(0.92, 0.97, 0.90), Color(0.99, 0.89, 0.88), Color(0.93, 0.92, 0.98), Color(0.94, 0.94, 0.92)]


static func apply(tree: SceneTree) -> void:
	for b: Node3D in tree.get_nodes_in_group(&"buildings"):
		var n := absi(int(b.position.x * 7.0 + b.position.z * 13.0))
		for m: MeshInstance3D in b.find_children("*", "MeshInstance3D", true, false):
			m.set_instance_shader_parameter(&"paint", WASHES[n % WASHES.size()])
			m.set_instance_shader_parameter(&"page", float(n % 4))

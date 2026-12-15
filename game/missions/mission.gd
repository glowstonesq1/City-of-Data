class_name Mission
extends Node
## Base for a piece of work someone asks you to do. Missions own their props and markers and clean up after themselves.

signal ended(result: Dictionary)

var id := ""
var world: Node3D
var hud: Hud
var _made: Array[Node] = []


func begin() -> void:
	pass


func finish(result := {}) -> void:
	for n in _made:
		if is_instance_valid(n):
			n.queue_free()
	_made.clear()
	hud.map.markers.clear()
	hud.map.routes.clear()
	Game.objective_changed.emit("", "")
	if not result.is_empty():
		Game.missions[id] = result
		Game.save_game()
	ended.emit(result)
	queue_free()


func own(n: Node) -> Node:
	_made.append(n)
	return n


func player() -> Player:
	return Game.player as Player


## Ground ring and soft light column marking a place in the street.
func beacon(at: Vector3, color: Color, letter := "") -> Node3D:
	var root := Node3D.new()
	world.add_child(root)
	root.global_position = at
	var ring := MeshInstance3D.new()
	var torus := TorusMesh.new()
	torus.inner_radius = 0.62
	torus.outer_radius = 0.74
	ring.mesh = torus
	ring.scale.y = 0.25
	ring.position.y = 0.05
	var glow := StandardMaterial3D.new()
	glow.albedo_color = color
	glow.emission_enabled = true
	glow.emission = color
	glow.emission_energy_multiplier = 2.2
	ring.material_override = glow
	root.add_child(ring)
	var column := MeshInstance3D.new()
	var tube := CylinderMesh.new()
	tube.top_radius = 0.6
	tube.bottom_radius = 0.6
	tube.height = 5.0
	tube.cap_top = false
	tube.cap_bottom = false
	column.mesh = tube
	column.position.y = 2.5
	var haze := ShaderMaterial.new()
	haze.shader = preload("res://materials/shaders/beacon.gdshader")
	haze.set_shader_parameter("tint", color)
	column.material_override = haze
	column.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	root.add_child(column)
	if letter:
		var l := Label3D.new()
		l.text = letter
		l.font = Look.bold()
		l.font_size = 120
		l.pixel_size = 0.006
		l.outline_size = 24
		l.modulate = Look.CREAM
		l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		l.position.y = 2.3
		root.add_child(l)
	own(root)
	return root

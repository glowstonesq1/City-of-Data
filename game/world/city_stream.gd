extends Node3D
## On the City root. Hides squares of small things (lamps, carts, litter, trees) that are too far from the camera to matter.

const SQUARE := 20.0 * 1.415  ## half a square, corner to corner
var _age := 1.0
var _cells: Array[Node] = []


func _ready() -> void:
	_cells = find_children("*_*_*", "Node3D", true, false).filter(func(n: Node) -> bool: return n.has_meta("reach"))


func _process(delta: float) -> void:
	_age += delta
	var cam := get_viewport().get_camera_3d()
	if _age < 0.3 or cam == null:
		return
	_age = 0.0
	var at := Vector2(cam.global_position.x, cam.global_position.z)
	var scale_reach: float = {"low": 0.55, "medium": 0.8}.get(Quality.level(), 1.0)
	for c: Node3D in _cells:
		var on: bool = at.distance_to(c.get_meta("centre")) < float(c.get_meta("reach")) * scale_reach + SQUARE
		if c.visible != on:
			c.visible = on

class_name Waypoint
extends Control
## A small marker over the current goal, or an arrow at the edge of the screen when it is behind you.

func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE


func _process(_delta: float) -> void:
	queue_redraw()


func _draw() -> void:
	var at: Variant = Game.goal.get("at")
	var cam := get_viewport().get_camera_3d()
	if not at is Vector3 or cam == null or Game.player == null or Game.goal.get("busy", false):
		return
	var far := (Game.player.global_position as Vector3).distance_to(at)
	if far < 4.0:
		return
	var behind := cam.is_position_behind(at + Vector3.UP * 2.0)
	var p := cam.unproject_position(at + Vector3.UP * 2.0) * size / get_viewport().get_visible_rect().size
	var centre := size / 2.0
	var box := Rect2(Vector2(70, 150), size - Vector2(140, 330))
	var inside := box.has_point(p) and not behind
	if not inside:
		var dir := (p - centre).normalized() * (-1.0 if behind else 1.0)
		if behind and dir.y < 0.0:
			dir.y = -dir.y * 0.3
		var k := minf(absf(box.size.x / 2.0 / (dir.x if absf(dir.x) > 0.001 else 0.001)), absf(box.size.y / 2.0 / (dir.y if absf(dir.y) > 0.001 else 0.001)))
		p = box.get_center() + dir * k
		var tip := p + dir * 22.0
		draw_colored_polygon(PackedVector2Array([tip, p + dir.orthogonal() * 11.0, p - dir.orthogonal() * 11.0]), Look.MARIGOLD)
	var d := 8.0
	draw_colored_polygon(PackedVector2Array([p + Vector2(0, -d - 3), p + Vector2(d + 3, 0), p + Vector2(0, d + 3), p + Vector2(-d - 3, 0)]), Color(Look.INK, 0.7))
	draw_colored_polygon(PackedVector2Array([p + Vector2(0, -d), p + Vector2(d, 0), p + Vector2(0, d), p + Vector2(-d, 0)]), Look.MARIGOLD)
	var text := "%d m" % int(far)
	var w := Look.bold().get_string_size(text, HORIZONTAL_ALIGNMENT_CENTER, -1, 15).x
	draw_string_outline(Look.bold(), p + Vector2(-w / 2, 28), text, HORIZONTAL_ALIGNMENT_LEFT, -1, 15, 5, Color(Look.INK, 0.8))
	draw_string(Look.bold(), p + Vector2(-w / 2, 28), text, HORIZONTAL_ALIGNMENT_LEFT, -1, 15, Look.CREAM)

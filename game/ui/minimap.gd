class_name Minimap
extends Control
## Drawn from the same plan the city was built from, so it can never disagree with the street.

@export var full := false
var span := 62.0  ## metres from centre to edge
var markers: Array[Dictionary] = []  ## {at: Vector3, color, icon: String}
var routes: Array[Dictionary] = []  ## {points: PackedVector3Array, color, width}
var _clock := 0.0


func _process(delta: float) -> void:
	_clock += delta
	queue_redraw()


func _draw() -> void:
	var centre := size / 2.0
	var r := minf(size.x, size.y) / 2.0
	var p := Game.player as Player
	var at := p.global_position if p and not full else Vector3(8, 0, 0)
	var spin := p.rig.yaw if p and not full else 0.0
	var k := r / span
	var tf := Transform2D(spin, centre) * Transform2D(0, Vector2(k, k), 0, Vector2.ZERO) * Transform2D(0, -Vector2(at.x, at.z))
	if not full:
		draw_circle(centre, r, Color(0.16, 0.16, 0.18, 0.94), true, -1, true)
	else:
		draw_rect(Rect2(Vector2.ZERO, size), Color(0.16, 0.16, 0.18))
	for key: String in Game.plan.blocks:
		var b: Array = Game.plan.blocks[key]
		_shape(tf, PackedVector2Array([Vector2(b[0], b[1]), Vector2(b[2], b[1]), Vector2(b[2], b[3]), Vector2(b[0], b[3])]), Color(0.47, 0.42, 0.34) if key != "sw" else Color(0.34, 0.46, 0.27), centre, r)
	var sizes := {"chawl": Vector2(24, 10), "deco": Vector2(18, 14), "society": Vector2(20, 15), "tower": Vector2(22, 20), "irani": Vector2(16, 16), "shoprow": Vector2(20, 5), "walkup": Vector2(9, 11), "station": Vector2(34, 9), "temple": Vector2(7, 9)}
	for b: Array in Game.plan.buildings:
		if not full and Vector2(b[1] - at.x, b[2] - at.z).length() > span + 16:
			continue
		var s: Vector2 = sizes[b[0]]
		var q := PackedVector2Array()
		for c: Vector2 in [Vector2(-s.x / 2, 0), Vector2(s.x / 2, 0), Vector2(s.x / 2, -s.y), Vector2(-s.x / 2, -s.y)]:
			q.append(Vector2(b[1], b[2]) + c.rotated(-deg_to_rad(b[3])))
		_shape(tf, q, Color(0.83, 0.76, 0.61) if b[0] not in ["station", "temple"] else Look.MARIGOLD, centre, r)
	for route: Dictionary in routes:
		var pts := PackedVector2Array()
		for v: Vector3 in route.points:
			pts.append(tf * Vector2(v.x, v.z))
		for i in pts.size() - 1:
			if full or (pts[i].distance_to(centre) < r and pts[i + 1].distance_to(centre) < r):
				draw_line(pts[i], pts[i + 1], route.color, route.get("width", 3.0), true)
	if Game.traffic:
		for car: TrafficSim.Car in Game.traffic.sim.cars:
			var pose: Vector3 = Game.traffic.sim.pose(car)
			_dot(tf * Vector2(pose.x, pose.y), Color(0.95, 0.78, 0.2) if car.kind in ["auto", "taxi"] else Color(0.8, 0.82, 0.85), 2.2 if not full else 3.0, centre, r)
	for m: Dictionary in markers:
		var q := tf * Vector2(m.at.x, m.at.z)
		if not full and q.distance_to(centre) > r - 9:
			q = centre + (q - centre).normalized() * (r - 9)
		draw_circle(q, 7.5 + sin(_clock * 4.0) * 1.2, Color(m.color, 0.35), true, -1, true)
		draw_circle(q, 5.0, m.color, true, -1, true)
		if m.has("icon"):
			draw_string(Look.bold(), q + Vector2(-4, 5), m.icon, HORIZONTAL_ALIGNMENT_CENTER, -1, 13, Look.INK)
	if p:
		var me := tf * Vector2(p.global_position.x, p.global_position.z)
		var a := spin - (p.actor.global_rotation.y if p.actor else 0.0) + PI / 2
		var f := Vector2.from_angle(a)
		draw_colored_polygon(PackedVector2Array([me + f * 10, me - f * 6 + f.orthogonal() * 6, me - f * 3, me - f * 6 - f.orthogonal() * 6]), Color.WHITE)
	if not full:
		draw_arc(centre, r - 1.5, 0, TAU, 72, Look.CREAM, 3.0, true)
		var n := centre + Vector2(0, -(r - 12)).rotated(spin)
		draw_circle(n, 9, Look.ENAMEL, true, -1, true)
		draw_string(Look.bold(), n + Vector2(-4.5, 5), "N", HORIZONTAL_ALIGNMENT_CENTER, -1, 13, Look.CREAM)


func _dot(p: Vector2, c: Color, s: float, centre: Vector2, r: float) -> void:
	if full or p.distance_to(centre) < r - 3:
		draw_circle(p, s, c)


func _shape(tf: Transform2D, points: PackedVector2Array, c: Color, centre: Vector2, r: float) -> void:
	var q := PackedVector2Array()
	for p in points:
		q.append(tf * p)
	if full:
		draw_colored_polygon(q, c)
		return
	var disc := PackedVector2Array()
	for i in 40:
		disc.append(centre + Vector2.from_angle(TAU * i / 40) * (r - 2))
	for piece: PackedVector2Array in Geometry2D.intersect_polygons(q, disc):
		if piece.size() > 2:
			draw_colored_polygon(piece, c)

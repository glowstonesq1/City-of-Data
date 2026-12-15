class_name RoutePlanner
extends RefCounted
## Walking graph, shortest paths, and three answers to the dabbawala's question: greedy, 2-opt and the true optimum.

var graph := AStar3D.new()
var crossings := {}  ## edge key -> kind: 0 path, 1 signalled, 2 quiet
var tags := {}


func _init(plan: Dictionary) -> void:
	for i in plan.walk_nodes.size():
		var n: Array = plan.walk_nodes[i]
		graph.add_point(i, Vector3(n[0], plan.kerb, n[1]))
		tags[i] = n[2]
	for e: Array in plan.walk_edges:
		graph.connect_points(int(e[0]), int(e[1]))
		crossings[key(int(e[0]), int(e[1]))] = int(e[2])


## Wading is slow, so people walk round deep water when there is a way round.
func set_water(at: Vector3, depth: float) -> void:
	for i in graph.get_point_count():
		var p := graph.get_point_position(i)
		graph.set_point_weight_scale(i, 1.0 + (5.0 * depth if Vector2(p.x - at.x, p.z - at.y).length() < at.z else 0.0))


static func key(a: int, b: int) -> Vector2i:
	return Vector2i(mini(a, b), maxi(a, b))


func path(from: Vector3, to: Vector3) -> PackedVector3Array:
	var a := graph.get_closest_point(from)
	var b := graph.get_closest_point(to)
	return graph.get_point_path(a, b)


func ids(from: Vector3, to: Vector3) -> PackedInt64Array:
	return graph.get_id_path(graph.get_closest_point(from), graph.get_closest_point(to))


func distance(from: Vector3, to: Vector3) -> float:
	var pts := path(from, to)
	if pts.is_empty():
		return INF
	var d := from.distance_to(pts[0]) + pts[-1].distance_to(to)
	for i in pts.size() - 1:
		d += pts[i].distance_to(pts[i + 1])
	return d


func matrix(stops: Array) -> Array:
	var m: Array = []
	for a: Vector3 in stops:
		var row: Array[float] = []
		for b: Vector3 in stops:
			row.append(0.0 if a == b else distance(a, b))
		m.append(row)
	return m


static func length(order: Array, m: Array) -> float:
	var d := 0.0
	for i in order.size() - 1:
		d += m[order[i]][order[i + 1]]
	return d


## Always walk to the closest undelivered dabba. Stop 0 is the start.
static func nearest_neighbour(m: Array) -> Array:
	var order: Array = [0]
	var left: Array = range(1, m.size())
	while not left.is_empty():
		var here: int = order[-1]
		left.sort_custom(func(a: int, b: int) -> bool: return m[here][a] < m[here][b])
		order.append(left.pop_front())
	return order


## Keep reversing stretches of the route while that makes it shorter.
static func two_opt(order: Array, m: Array) -> Array:
	var best := order.duplicate()
	var improved := true
	while improved:
		improved = false
		for i in range(1, best.size() - 1):
			for j in range(i + 1, best.size()):
				var head := best.slice(0, i)
				var middle := best.slice(i, j + 1)
				middle.reverse()
				var trial := head + middle + best.slice(j + 1)
				if length(trial, m) < length(best, m) - 0.01:
					best = trial
					improved = true
	return best


## Held-Karp dynamic programming: exact for an open route from stop 0.
static func optimal(m: Array) -> Array:
	var n := m.size() - 1
	if n < 1:
		return [0]
	var cost := {}
	var from := {}
	for i in n:
		cost[Vector2i(1 << i, i)] = m[0][i + 1]
	for mask in range(1, 1 << n):
		for last in n:
			var k := Vector2i(mask, last)
			if not cost.has(k):
				continue
			for nxt in n:
				if mask & (1 << nxt):
					continue
				var k2 := Vector2i(mask | (1 << nxt), nxt)
				var c: float = cost[k] + m[last + 1][nxt + 1]
				if c < cost.get(k2, INF):
					cost[k2] = c
					from[k2] = last
	var full := (1 << n) - 1
	var end := 0
	for i in n:
		if cost[Vector2i(full, i)] < cost[Vector2i(full, end)]:
			end = i
	var order: Array = []
	var mask := full
	var at := end
	while true:
		order.push_front(at + 1)
		var k := Vector2i(mask, at)
		mask ^= 1 << at
		if mask == 0:
			break
		at = from[k]
	order.push_front(0)
	return order

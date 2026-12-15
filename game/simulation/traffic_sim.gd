class_name TrafficSim
extends RefCounted
## Lane-following traffic on the neighbourhood grid: car-following (IDM), signals, yielding junctions.
## Pure logic. The renderer reads pose(); Mumbai Pulse reads congestion(); the signal mission trains on it.

const ACCEL := 1.9
const BRAKE := 3.2
const HEADWAY := 0.9
const GAP := 1.6
const AMBER := 2.5


class Car:
	var kind: String
	var length: float
	var top_speed: float
	var lane: int  ## index into lanes, the one being driven or entered
	var s := 0.0  ## metres along the lane, or along the junction arc when arc is not empty
	var v := 0.0
	var next := -1
	var arc: PackedVector2Array = []
	var arc_length := 0.0
	var waited := 0.0
	var honk := false
	var blocked_by_person := false
	var id := 0


class Lane:
	var a: String
	var b: String
	var from: Vector2
	var to: Vector2
	var length: float
	var dir: Vector2
	var axis: String  ## NS or EW
	var exits: Array[int] = []
	var cars: Array[Car] = []  ## ordered, leader first


var lanes: Array[Lane] = []
var cars: Array[Car] = []
var rng := RandomNumberGenerator.new()
var rain := 0.0
var obstacles: Array[Vector3] = []  ## x, z, radius: people and the player's vehicle
var flood := 0.0  ## standing water at the low junction, 0 dry to 1 knee deep
var flood_at := Vector3(-75, 0, 26)  ## x, z, radius
var signal_node := "0,0"
var phase := "NS"  ## who has green
var phase_time := 0.0
var amber := false
var green := {"NS": 16.0, "EW": 12.0}
var manual := false  ## when true nobody switches the light but request_switch()
var total_wait := 0.0
var served := 0
var _busy := {}  ## junction id -> Array[Car]
var _ids := 0


## core_only: just the streets round the main signal, which is where the signal learner practises.
func _init(plan: Dictionary, seed_value := 11, core_only := false) -> void:
	rng.seed = seed_value
	for l: Dictionary in plan.lanes:
		if core_only and not l.core:
			continue
		var lane := Lane.new()
		lane.a = l.a
		lane.b = l.b
		lane.from = Vector2(l.p[0][0], l.p[0][1])
		lane.to = Vector2(l.p[1][0], l.p[1][1])
		lane.length = lane.from.distance_to(lane.to)
		lane.dir = (lane.to - lane.from).normalized()
		lane.axis = "NS" if absf(lane.dir.y) > 0.5 else "EW"
		lanes.append(lane)
	for lane in lanes:
		for i in lanes.size():
			if lanes[i].a == lane.b and lanes[i].b != lane.a:
				lane.exits.append(i)


func add_car(kind: String, length: float, top_speed: float, lane_index := -1, at := -1.0) -> Car:
	for attempt in 40:
		var li := lane_index if lane_index >= 0 else rng.randi_range(0, lanes.size() - 1)
		var lane := lanes[li]
		var s := at if at >= 0.0 else rng.randf_range(4.0, lane.length - 4.0)
		var clear := true
		for other in lane.cars:
			if absf(other.s - s) < (other.length + length) * 0.5 + 3.0:
				clear = false
		if not clear:
			if lane_index >= 0:
				return null
			continue
		var car := Car.new()
		_ids += 1
		car.id = _ids
		car.kind = kind
		car.length = length
		car.top_speed = top_speed
		car.lane = li
		car.s = s
		car.v = top_speed * 0.5
		car.next = _choose(lane)
		lane.cars.append(car)
		lane.cars.sort_custom(func(x: Car, y: Car) -> bool: return x.s > y.s)
		cars.append(car)
		return car
	return null


func _choose(lane: Lane) -> int:
	# the inner grid keeps traffic circulating; straight on is favoured over turning
	var pool: Array[int] = []
	for e in lane.exits:
		pool.append(e)
		if lanes[e].dir.dot(lane.dir) > 0.5:
			pool.append(e)
			pool.append(e)
	return pool[rng.randi_range(0, pool.size() - 1)]


func request_switch() -> void:
	if not amber:
		amber = true
		phase_time = 0.0


func can_go(lane: Lane) -> bool:
	return lane.b != signal_node or (phase == lane.axis and not amber)


func light_for(axis: String) -> String:
	if phase == axis:
		return "amber" if amber else "green"
	return "red"


func step(dt: float) -> void:
	phase_time += dt
	if amber:
		if phase_time > AMBER:
			amber = false
			phase = "EW" if phase == "NS" else "NS"
			phase_time = 0.0
	elif not manual and phase_time > green[phase]:
		request_switch()
	for car in cars:
		_drive(car, dt)
	for lane in lanes:
		lane.cars.sort_custom(func(x: Car, y: Car) -> bool: return x.s > y.s)


func _drive(car: Car, dt: float) -> void:
	var lane := lanes[car.lane]
	var limit := car.top_speed * lerpf(1.0, 0.68, rain)
	var here := pose(car)
	if flood > 0.1 and Vector2(here.x - flood_at.x, here.y - flood_at.y).length() < flood_at.z:
		limit *= lerpf(1.0, 0.18, flood)  # bonnet-deep water: first gear and a prayer
	var gap := 200.0
	var lead_v := limit
	car.blocked_by_person = false
	if car.arc.is_empty():
		var i := lane.cars.find(car)
		if i > 0:
			var lead := lane.cars[i - 1]
			gap = lead.s - car.s - (lead.length + car.length) * 0.5
			lead_v = lead.v
		else:
			var to_line := lane.length - car.s - car.length * 0.5
			if not _may_enter(car, lane) and to_line < 40.0:
				gap = to_line + GAP * 0.5
				lead_v = 0.0
			elif car.next >= 0:
				var ahead := lanes[car.next]
				if not ahead.cars.is_empty():
					var last: Car = ahead.cars[-1]
					gap = to_line + 8.0 + last.s - last.length * 0.5
					lead_v = last.v
	else:
		limit = minf(limit, 5.2 if lanes[car.next].dir.dot(lane.dir) < 0.5 else 8.5)
		var ahead := lanes[car.next]
		if not ahead.cars.is_empty():
			var last: Car = ahead.cars[-1]
			gap = car.arc_length - car.s + last.s - (last.length + car.length) * 0.5
			lead_v = last.v
	var p := Vector2(here.x, here.y)
	var fwd := Vector2.from_angle(here.z)
	for o in obstacles:
		if absf(o.x - p.x) > 15.0 or absf(o.y - p.y) > 15.0:
			continue
		var rel := Vector2(o.x, o.y) - p
		var along := rel.dot(fwd)
		if along > 0.0 and along < 14.0 and absf(rel.cross(fwd)) < o.z + 0.95:
			var g := along - car.length * 0.5 - o.z - 0.6
			if g < gap:
				gap = g
				lead_v = 0.0
				car.blocked_by_person = true
	# Intelligent Driver Model
	var want := GAP + maxf(0.0, car.v * HEADWAY * (1.0 + 0.5 * rain) + car.v * (car.v - lead_v) / (2.0 * sqrt(ACCEL * BRAKE)))
	var a := ACCEL * (1.0 - pow(car.v / limit, 4.0) - pow(want / maxf(gap, 0.15), 2.0))
	car.v = clampf(car.v + clampf(a, -9.0, ACCEL) * dt, 0.0, limit)
	if gap < 0.35:
		car.v = 0.0
	car.s += car.v * dt
	if car.v < 0.4:
		car.waited += dt
		total_wait += dt
	else:
		car.waited = maxf(0.0, car.waited - dt * 2.0)
	car.honk = car.waited > 3.5 and (car.blocked_by_person or rng.randf() < 0.002)
	if car.arc.is_empty():
		if car.s >= lane.length - car.length * 0.5 and _may_enter(car, lane):
			_enter(car, lane)
	elif car.s >= car.arc_length:
		(_busy[lane.b] as Array).erase(car)
		car.s -= car.arc_length
		car.arc = []
		car.lane = car.next
		car.next = _choose(lanes[car.lane])
		lanes[car.lane].cars.append(car)
		served += 1


func _may_enter(car: Car, lane: Lane) -> bool:
	if not can_go(lane):
		return false
	var ahead := lanes[car.next]
	if not ahead.cars.is_empty() and ahead.cars[-1].s < ahead.cars[-1].length * 0.5 + car.length + 2.0:
		return false  # do not block the box
	for other: Car in _busy.get(lane.b, []):
		if other != car and _conflict(lane, lanes[car.next], lanes[other.lane], lanes[other.next]):
			return false
	return true


func _conflict(in_a: Lane, out_a: Lane, in_b: Lane, out_b: Lane) -> bool:
	if in_a == in_b:
		return false
	if out_a == out_b:
		return true
	if in_a.dir.dot(in_b.dir) < -0.5:  # oncoming: only a right turn across its path conflicts (we drive on the left)
		var right_a := in_a.dir.cross(out_a.dir) > 0.5
		var right_b := in_b.dir.cross(out_b.dir) > 0.5
		return right_a != right_b
	return not (in_a.dir.cross(out_a.dir) < -0.5 and in_b.dir.cross(out_b.dir) < -0.5)


func _enter(car: Car, lane: Lane) -> void:
	var out := lanes[car.next]
	var p0 := lane.from + lane.dir * car.s
	var p3 := out.from
	var reach := p0.distance_to(p3) * 0.45
	var pts := PackedVector2Array()
	for i in 13:
		pts.append(p0.bezier_interpolate(p0 + lane.dir * reach, p3 - out.dir * reach, p3, i / 12.0))
	car.arc = pts
	car.arc_length = 0.0
	for i in 12:
		car.arc_length += pts[i].distance_to(pts[i + 1])
	car.s = 0.0
	lane.cars.erase(car)
	if not _busy.has(lane.b):
		_busy[lane.b] = []
	_busy[lane.b].append(car)


## Centre x, centre z and heading angle in the x-z plane.
func pose(car: Car) -> Vector3:
	var lane := lanes[car.lane]
	if car.arc.is_empty():
		var p := lane.from + lane.dir * car.s
		return Vector3(p.x, p.y, lane.dir.angle())
	var left := clampf(car.s, 0.0, car.arc_length)
	for i in car.arc.size() - 1:
		var d := car.arc[i].distance_to(car.arc[i + 1])
		if left <= d or i == car.arc.size() - 2:
			var q := car.arc[i].lerp(car.arc[i + 1], clampf(left / maxf(d, 0.001), 0.0, 1.0))
			var a0 := (car.arc[i + 1] - car.arc[i]).angle()
			var j := mini(i + 1, car.arc.size() - 2)
			var a1 := (car.arc[j + 1] - car.arc[j]).angle()
			return Vector3(q.x, q.y, lerp_angle(a0, a1, clampf(left / maxf(d, 0.001), 0.0, 1.0)))
		left -= d
	return Vector3(car.arc[-1].x, car.arc[-1].y, lanes[car.next].dir.angle())


func queue(axis: String) -> int:
	## Vehicles held at the main signal on one axis.
	var n := 0
	for lane in lanes:
		if lane.b == signal_node and lane.axis == axis:
			for car in lane.cars:
				if car.v < 1.0 and lane.length - car.s < 60.0:
					n += 1
	return n


func congestion() -> float:
	if cars.is_empty():
		return 0.0
	var slow := 0.0
	for car in cars:
		slow += 1.0 - clampf(car.v / car.top_speed, 0.0, 1.0)
	return slow / cars.size()

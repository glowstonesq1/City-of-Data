class_name LivesSim
extends RefCounted
## MUMBAI LIVES. Where fifteen people are, what they are doing and who they have met today. No nodes, no rendering.
## Profiles are data (story/lives/*.json). The crowd draws this; stories borrow people from it with hold() and release().

signal met(a: String, b: String, place: String)

const FAR := 70.0  ## beyond this from the player nobody is watching, so people may take the bus
const STROLL := 1.35  ## metres per game minute on foot (a game minute is a real second)


class Life:
	var id: String
	var profile: Dictionary
	var entry := {}  ## the line of the schedule being lived
	var state := "in"  ## in (behind a door), at (at a place), going
	var place := ""
	var pos := Vector3.ZERO
	var path: PackedVector3Array = []
	var ids: PackedInt64Array = []
	var step := 0
	var held := false  ## a story or a conversation has borrowed this person
	var seen := false  ## the player is close enough to watch them walk


var lives := {}  ## id -> Life
var places: Dictionary
var planner: RoutePlanner
var pulse: PulseSim
var world: WorldState
var friendship := {}  ## "a|b" -> warmth between two residents, 0..1
var _met_on := {}  ## "a|b" -> day they last met
var _rainy := false
var _check := 0.0


func _init(plan: Dictionary, route_planner: RoutePlanner, city: PulseSim, state: WorldState) -> void:
	places = plan.places
	planner = route_planner
	pulse = city
	world = state
	for file in ResourceLoader.list_directory("res://story/lives"):
		if file.ends_with(".json"):
			var data: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://story/lives/" + file))
			if data is Dictionary:
				var l := Life.new()
				l.id = data.id
				l.profile = data
				lives[l.id] = l
				for other: String in data.relationships:
					friendship[pair(l.id, other)] = maxf(float(friendship.get(pair(l.id, other), 0.0)), float(data.relationships[other].warmth))
	settle()


static func pair(a: String, b: String) -> String:
	return "%s|%s" % ([a, b] if a < b else [b, a])


static func minutes(clock: String) -> float:
	var p := clock.split(":")
	return float(p[0]) * 60.0 + float(p[1])


func spot(place: String) -> Vector3:
	var p: Array = places[place]
	return Vector3(p[1], 0.17, p[2])


## The schedule line for right now. Later lines win, and a line only counts while its condition holds.
func plan_for(l: Life) -> Dictionary:
	var day: Array = l.profile.schedule
	var now: Dictionary = day[-1]
	for e: Dictionary in day:
		if minutes(e.at) <= pulse.minute and allowed(e.get("when", "")):
			now = e
	return now


func allowed(condition: String) -> bool:
	for c in condition.split(" ", false):
		var ok := true
		match c:
			"rain": ok = _rainy
			"dry": ok = not _rainy
			"weekend": ok = pulse.is_weekend()
			"weekday": ok = not pulse.is_weekend()
			_:
				ok = world.has(c.trim_prefix("!")) != c.begins_with("!")
		if not ok:
			return false
	return true


## Put everyone where the hour says they should be, without travelling. Used at load and after skipping time.
func settle() -> void:
	_rainy = pulse.rain > 0.2
	for l: Life in lives.values():
		if not l.held:
			l.entry = plan_for(l)
			_arrive(l)


func advance(dt: float, observer := Vector3.INF) -> void:
	_rainy = pulse.rain > (0.12 if _rainy else 0.22)  # nobody changes plans for each drop
	for l: Life in lives.values():
		l.seen = l.pos.distance_to(observer) < FAR
		if l.held:
			continue
		var want := plan_for(l)
		if want != l.entry:
			l.entry = want
			if want.place != l.place or l.state == "going":
				_set_off(l)
			else:
				l.state = "in" if want.clip == "in" else "at"
		if l.state == "going":
			_travel(l, dt)
	_check -= dt
	if _check <= 0.0:
		_check = 5.0
		_meetings()


func _set_off(l: Life) -> void:
	if l.state == "in" and l.place != "":
		l.pos = spot(l.place)  # out of the door
	l.state = "going"
	l.ids = planner.ids(l.pos, spot(l.entry.place))
	l.path = planner.graph.get_point_path(l.ids[0], l.ids[-1]) if l.ids.size() else PackedVector3Array()
	l.path.append(spot(l.entry.place))
	l.step = 0


## On foot when the player can see; otherwise by whatever is quickest, in the same jams and water as everyone else.
func pace(l: Life) -> float:
	if l.seen:
		return STROLL * (0.75 if l.profile.age_group == "elder" else 1.0) * (1.4 if _rainy else 1.0)
	return 9.0 / (1.0 + 1.6 * pulse.congestion + 0.8 * pulse.rain + 2.5 * pulse.water)


func _travel(l: Life, dt: float) -> void:
	var left := pace(l) * dt
	while left > 0.0 and l.step < l.path.size():
		var to := l.path[l.step]
		var d := l.pos.distance_to(to)
		if d <= left:
			l.pos = to
			l.step += 1
			left -= d
		else:
			l.pos = l.pos.move_toward(to, left)
			left = 0.0
	if l.step >= l.path.size():
		_arrive(l)


func _arrive(l: Life) -> void:
	l.place = l.entry.place
	l.pos = spot(l.place)
	l.path = []
	l.state = "in" if l.entry.clip == "in" else "at"


## Who is standing where, in a fixed order so they never swap spots.
func company(place: String) -> Array[String]:
	var out: Array[String] = []
	for l: Life in lives.values():
		if l.state == "at" and l.place == place and not l.held:
			out.append(l.id)
	out.sort()
	return out


func _meetings() -> void:
	var by_place := {}
	for l: Life in lives.values():
		if l.state == "at" and not l.held:
			var key: String = l.place.trim_suffix("_counter").trim_suffix("2")
			by_place.get_or_add(key, []).append(l.id)
	for place: String in by_place:
		var here: Array = by_place[place]
		for i in here.size():
			for j in range(i + 1, here.size()):
				var k := pair(here[i], here[j])
				if friendship.has(k) and int(_met_on.get(k, -1)) != pulse.day:
					_met_on[k] = pulse.day
					friendship[k] = minf(1.0, friendship[k] + 0.02)
					met.emit(here[i], here[j], place)


func hold(id: String) -> Life:
	var l: Life = lives[id]
	l.held = true
	return l


func release(id: String, at := Vector3.INF) -> void:
	var l: Life = lives[id]
	l.held = false
	if at != Vector3.INF:
		l.pos = Vector3(at.x, 0.17, at.z)
		l.entry = plan_for(l)
		_set_off(l)


func doing(id: String) -> String:
	var l: Life = lives[id]
	if l.state == "going":
		return "On the way to %s" % places[l.entry.place][0]
	return l.entry.get("doing", "")


func where(id: String) -> String:
	var l: Life = lives[id]
	return "somewhere on the road" if l.state == "going" else str(places[l.place][0])


func to_dict() -> Dictionary:
	var at := {}
	for l: Life in lives.values():
		at[l.id] = [l.pos.x, l.pos.z, l.state, l.place]
	return {"friendship": friendship, "met_on": _met_on, "at": at}


## Positions are only a starting point: anyone who should be elsewhere sets off from where they were saved.
func from_dict(d: Dictionary) -> void:
	for k: Variant in d.get("friendship", {}):
		if friendship.has(k):
			friendship[k] = clampf(float(d.friendship[k]), 0.0, 1.0)
	for k: Variant in d.get("met_on", {}):
		_met_on[k] = int(d.met_on[k])
	settle()
	for id: Variant in d.get("at", {}):
		var a: Variant = d.at[id]
		if lives.has(id) and a is Array and a.size() == 4 and a[2] == "going":
			var l: Life = lives[id]
			l.pos = Vector3(clampf(float(a[0]), -230, 110), 0.17, clampf(float(a[1]), -215, 215))
			_set_off(l)

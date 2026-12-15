extends SceneTree
## Daily lives, shared city state, standing water: everything the stories stand on, without a mesh.
## godot --headless --path game --script res://tests/test_lives.gd

var _failures := 0
var plan: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://world/city_layout.json"))


func _init() -> void:
	_profiles()
	_routines()
	_weather_and_memory()
	_meetings()
	_saving()
	_water()
	_letters()
	print("FAILED: %d" % _failures if _failures else "ALL PASSED")
	quit(1 if _failures else 0)


func check(ok: bool, what: String) -> void:
	print("  ", "ok   " if ok else "FAIL ", what)
	_failures += 0 if ok else 1


func make(minute := 420.0) -> LivesSim:
	var pulse := PulseSim.new(5)
	pulse.minute = minute
	pulse.weather_locked = true
	return LivesSim.new(plan, RoutePlanner.new(plan), pulse, WorldState.new())


func _profiles() -> void:
	print("profiles")
	var s := make()
	check(s.lives.size() == 15, "twelve playable people and three who matter to them")
	var bad := []
	var routines := {}
	for l: LivesSim.Life in s.lives.values():
		var last := -1.0
		for e: Dictionary in l.profile.schedule:
			if not s.places.has(e.place):
				bad.append("%s goes to unknown %s" % [l.id, e.place])
			if e.clip not in ["in"] and not Actor.library().has_animation(e.clip):
				bad.append("%s has no animation %s" % [l.id, e.clip])
			last = maxf(last, LivesSim.minutes(e.at))
		for other: String in l.profile.relationships:
			if not s.lives.has(other):
				bad.append("%s knows nobody called %s" % [l.id, other])
		routines[str(l.profile.schedule.map(func(e: Dictionary) -> String: return e.at + e.place))] = true
	check(bad.is_empty(), "every place, clip and friend exists %s" % [bad])
	check(routines.size() == 15, "no two people live the same day")


func _routines() -> void:
	print("a day")
	var s := make(415.0)
	var visited := {}
	var outside := {}
	var jumps := 0
	var was := {}
	for m in 1080:
		s.pulse.advance(1)
		s.advance(1)
		for l: LivesSim.Life in s.lives.values():
			if l.state != "going":
				visited.get_or_add(l.id, {})[l.place] = true
			if l.state == "at":
				outside[l.id] = true
			if was.has(l.id) and l.state == "going" and l.pos.distance_to(was[l.id]) > 9.6:
				jumps += 1
			was[l.id] = l.pos
	var homebodies := s.lives.keys().filter(func(id: String) -> bool: return visited[id].size() < 2)
	check(homebodies.is_empty(), "everybody goes somewhere %s" % [homebodies])
	check(outside.size() == 15, "everybody can be met in the street at some hour")
	check(jumps == 0, "people travel, they do not teleport")
	s.pulse.minute = 620.0
	s.settle()
	var morning := s.where("ira") + s.where("kabir") + s.where("chintu") + s.where("aaji")
	s.pulse.minute = 1090.0
	s.settle()
	check(morning != s.where("ira") + s.where("kabir") + s.where("chintu") + s.where("aaji"), "morning and evening find them in different places")
	var slow := make(1030.0)
	var clear := make(1030.0)
	slow.pulse.congestion = 1.0
	slow.pulse.water = 1.0
	var t := [0, 0]
	for k in 2:
		var x: LivesSim = [clear, slow][k]
		var l: LivesSim.Life = x.lives.kabir
		l.entry = {"place": "promenade", "clip": "idle"}
		x._set_off(l)
		while l.state == "going" and t[k] < 900:
			x._travel(l, 1.0)
			t[k] += 1
	check(t[1] > t[0] * 2, "jams and water make a commute longer (%d and %d minutes)" % t)


func _weather_and_memory() -> void:
	print("plans change")
	var s := make(1110.0)
	s.settle()
	var dry := s.where("prakash_kaka")
	s.pulse.rain = 0.8
	s.advance(1)
	for k in 200:
		s.advance(1)
	check(dry == "The katta" and s.where("prakash_kaka") != dry, "rain sends Kaka from the katta back to the shop")
	check(s.allowed("!lane_lights") and not s.allowed("lane_lights"), "a plan can wait for something to happen")
	s.world.mark("lane_lights")
	check(s.allowed("lane_lights rain"), "and then it can")


func _meetings() -> void:
	print("friendships")
	var s := make(415.0)
	var before: float = s.friendship["aaji|prakash_kaka"]
	var pairs := {}
	s.met.connect(func(a: String, b: String, _p: String) -> void: pairs[LivesSim.pair(a, b)] = true)
	for m in 1080:
		s.pulse.advance(1)
		s.advance(1)
	check(pairs.size() >= 6, "friends cross paths because their days do (%s)" % ", ".join(pairs.keys()))
	check(s.friendship["aaji|prakash_kaka"] > before, "and get closer for it")


func _saving() -> void:
	print("save and load")
	var s := make(415.0)
	for m in 300:
		s.pulse.advance(1)
		s.advance(1)
	s.world.mark("kaka_order", {"bread": 60})
	var text := JSON.stringify({"lives": s.to_dict(), "world": s.world.to_dict()})
	var t := make(s.pulse.minute)
	var data: Dictionary = JSON.parse_string(text)
	t.world.from_dict(data.world)
	t.from_dict(data.lives)
	var wrong := s.lives.keys().filter(func(id: String) -> bool: return s.lives[id].pos.distance_to(t.lives[id].pos) > 1.0)
	check(wrong.is_empty(), "everyone is where we left them %s" % [wrong])
	check(t.world.value("kaka_order").bread == 60.0, "and the city remembers what we did")
	t.from_dict({"friendship": {"nobody|here": 9}, "at": {"aaji": "broken"}})
	t.world.from_dict({"flags": {"x": 3}, "trust": 40})
	check(t.world.trust == 1.0 and not t.world.has("x"), "a damaged save is ignored, not trusted")


func _water() -> void:
	print("monsoon afternoon")
	var depth := []
	var moved := []
	for clear: bool in [false, true]:
		var p := PulseSim.new(6)
		var w := WorldState.new()
		if clear:
			w.mark("drains_clear")
		w.apply_to(p)
		p.day = 1
		p.advance(1440.0 - p.minute + 5.0)
		check(p.day == 2 and p.storm_day == 2, "the storm comes on day two") if not clear else null
		var peak := 0.0
		for m in 1380:
			p.advance(1)
			peak = maxf(peak, p.water)
		depth.append(peak)
		var sim := TrafficSim.new(plan, 4)
		sim.flood = peak
		sim.rain = 1.0
		for i in 40:
			sim.add_car("taxi", 4.0, 10.0)
		for i in 1800:
			sim.step(0.1)
		moved.append(sim.served)
	check(depth[0] > 0.6, "with blocked grates the chowk floods (%.2f)" % depth[0])
	check(depth[1] < depth[0] * 0.75, "clearing them keeps it shallower (%.2f)" % depth[1])
	check(moved[1] > moved[0], "and more traffic gets through (%d and %d junction passes)" % [moved[1], moved[0]])
	var planner := RoutePlanner.new(plan)
	var a := Vector3(-60, 0, -74)
	var b := Vector3(-60, 0, 74)
	var wading := func() -> int: return Array(planner.graph.get_point_path(planner.ids(a, b)[0], planner.ids(a, b)[-1])).filter(func(p: Vector3) -> bool: return Vector2(p.x + 75, p.z).length() < 26.0).size()
	var dry: int = wading.call()
	planner.set_water(Vector3(-75, 0, 26), 1.0)
	var wet: int = wading.call()
	planner.set_water(Vector3(-75, 0, 26), 0.0)
	check(dry > 0 and wet < dry and wading.call() == dry, "walkers go round deep water and come back when it dries (%d, then %d paces in it)" % [dry, wet])


## Browsers have no system fonts to fall back on, so every character we show must be in ours.
func _letters() -> void:
	print("letters")
	var font: FontFile = load("res://ui/fonts/Mukta-Regular.ttf")
	var missing := {}
	for dir: String in ["res://ui", "res://world", "res://missions", "res://stories", "res://sport", "res://story", "res://story/dialogue", "res://story/lives"]:
		for file in DirAccess.get_files_at(dir):
			if file.get_extension() in ["gd", "json"]:
				for line in FileAccess.get_file_as_string(dir.path_join(file)).split("\n"):
					for c in line.get_slice("##", 0):
						var code := c.unicode_at(0)
						if code > 126 and code != 0x200D and not font.has_char(code):
							missing[c] = file
	check(missing.is_empty(), "our font can draw every character we use %s" % [missing])

extends Mission
## Carry six lunches. Any order you like. Afterwards the map shows your route beside the shortest one possible.

const DOORS := [["A", "Sunita Tai, deco building, first floor", Vector3(9.2, 0.17, -33.6)], ["K", "Kabir's office, over the bookshop", Vector3(72.6, 0.17, -6.9)], ["M", "The temple pujari", Vector3(46.0, 0.17, 71.2)], ["R", "Golden Tailors, chawl ground floor", Vector3(-39.0, 0.17, -6.9)],
	["G", "Shinde's desk, by the signal", Vector3(-9.0, 0.17, -9.6)], ["P", "Driving school", Vector3(60.0, 0.17, 6.9)], ["T", "Tower watchman", Vector3(50.0, 0.17, -38.4)], ["S", "School office, outer road", Vector3(-30.8, 0.17, 75.4)], ["N", "Neha's parlour", Vector3(9.3, 0.17, 54.0)], ["C", "Champion Sports", Vector3(-69.6, 0.17, -38.0)]]

var stops: Array = []
var done: Array[int] = []
var trail: PackedVector3Array = []
var walked := 0.0
var clock := 0.0
var limit := 0.0
var m: Array = []
var _last := Vector3.ZERO
var _rings := {}
var _tray: Node3D


func begin() -> void:
	id = "dabba"
	var who := "Vitthal"
	var pick: int = await hud.ask(who, "My knee is on strike. Six dabbas, hot lunch, hungry people. Take the tray? Any order you like. The lids know where they live.", ["Give it here.", "Why not put the address on them?", "Later, Vitthal."])
	if pick == 2:
		finish()
		return
	if pick == 1:
		Game.say(who, "There is an address. One letter, one colour. Four hands read it, and not one needs a school certificate. Go, go.")
		await get_tree().create_timer(4.0).timeout
	var pool := range(DOORS.size())
	pool.shuffle()
	stops = [player().global_position]
	for i in 6:
		stops.append(DOORS[pool[i]][2])
	m = Game.planner.matrix(stops)
	var best := RoutePlanner.length(RoutePlanner.optimal(m), m)
	limit = best / 3.1 + 55.0
	_tray = load("res://props/street/kit/dabba_tray.glb").instantiate()
	_tray.scale = Vector3(0.62, 0.8, 0.8)
	player().pick_up(_tray)
	_last = player().global_position
	trail.append(_last)
	for i in 6:
		var d: Array = DOORS[pool[i]]
		var ring := beacon(d[2], Look.MARIGOLD, d[0])
		_rings[i + 1] = ring
		var at: int = i + 1
		own(Interactable.make(ring, d[2], "Deliver to %s" % d[1], func() -> void: _deliver(at), 2.2))
		hud.map.markers.append({"at": d[2], "color": Look.MARIGOLD, "icon": d[0], "stop": at})
	set_process(true)
	_status()


func _status() -> void:
	Game.objective_changed.emit("डबा · Lunch run", "%d of 6 delivered   %s left   %d m walked" % [done.size(), "%d:%02d" % [int(maxf(0, limit - clock)) / 60, int(maxf(0, limit - clock)) % 60], int(walked)])


func _process(delta: float) -> void:
	if stops.is_empty() or done.size() == 6:
		return
	clock += delta
	var at := player().global_position
	var d := at.distance_to(_last)
	if d > 1.0:
		walked += d
		_last = at
		trail.append(at)
		hud.map.routes = [{"points": trail, "color": Color(Look.MARIGOLD, 0.8)}]
	if Engine.get_process_frames() % 20 == 0:
		_status()


func _deliver(i: int) -> void:
	if i in done:
		return
	done.append(i)
	_rings[i].queue_free()
	hud.map.markers = hud.map.markers.filter(func(k: Dictionary) -> bool: return k.get("stop") != i)
	Sound.play("coin")
	Sound.play("voice_%d" % (i % 4), stops[i], -8.0)
	Game.earn(15, ["Still hot!", "On time, as always.", "Bless you, beta.", "Methi today? Finally."][done.size() % 4])
	Game.discover("graph")
	_status()
	if done.size() == 6:
		_compare()


func _compare() -> void:
	player().put_down()
	var order: Array = [0]
	order.append_array(done)
	var greedy := RoutePlanner.nearest_neighbour(m)
	var best := RoutePlanner.optimal(m)
	var yours := RoutePlanner.length(order, m)
	var top := RoutePlanner.length(best, m)
	var line: PackedVector3Array = []
	for k in best.size() - 1:
		line.append_array(Game.planner.path(stops[best[k]], stops[best[k + 1]]))
	hud.map.routes = [{"points": line, "color": Look.GREEN, "width": 5.0}, {"points": trail, "color": Color(Look.MARIGOLD, 0.8)}]
	Game.discover("optimise")
	Game.warm("vitthal", 0.35)
	var late := clock > limit
	if not late:
		Game.earn(60, "Every lunch on time")
	var extra := int(yours - top)
	var text := ""
	if extra < 12:
		text = "That order? That is my order. Twenty-two years it took me. Who told you?"
	elif RoutePlanner.length(greedy, m) <= yours + 1:
		text = "You went to the near door each time, no? Everyone does. Then one fellow on the far side waits, and you walk %d metres for him alone." % extra
	else:
		text = "Good legs. %d metres of it was sightseeing. Look at the green line on your map." % extra
	if late:
		text += " And two of them ate biscuits."
	Game.say("Vitthal", text, 9.0)
	Game.objective_changed.emit("डबा · Lunch run", "Your order: %d m.  Shortest possible: %d m (green line).  The journal shows why." % [int(yours), int(top)])
	var result := {"yours": yours, "greedy": RoutePlanner.length(greedy, m), "best": top, "late": late}
	stops = []
	await get_tree().create_timer(14.0).timeout
	finish(result)

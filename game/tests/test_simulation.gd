extends SceneTree
## Mumbai Pulse, traffic and the learning models, without a single mesh.
## godot --headless --path game --script res://tests/test_simulation.gd

var _failures := 0


func _init() -> void:
	var plan: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://world/city_layout.json"))
	_pulse()
	_chain()
	_persistence()
	_traffic(plan)
	_demand_model()
	_learner(plan)
	_routes(plan)
	_report_map(plan)
	_kirana()
	print("FAILED: %d" % _failures if _failures else "ALL PASSED")
	quit(1 if _failures else 0)


func check(ok: bool, what: String) -> void:
	print("  ", "ok   " if ok else "FAIL ", what)
	_failures += 0 if ok else 1


func _pulse() -> void:
	print("pulse")
	var a := PulseSim.new(3)
	var b := PulseSim.new(3)
	a.advance(3000)
	b.advance(3000)
	check(a.shops.chai.sold_today == b.shops.chai.sold_today and a.rain == b.rain, "same seed, same city")
	check(a.day == 3, "days roll over")
	check(a.shops.vadapav.history.size() == 2, "each day is written to the stall's ledger")
	for shop: PulseSim.Shop in a.shops.values():
		check(shop.stock >= 0.0 and shop.stock <= shop.capacity, "%s stock stays in range (%.0f)" % [shop.id, shop.stock])
	var s := PulseSim.new(1)
	var chai: PulseSim.Shop = s.shops.chai
	var fruit: PulseSim.Shop = s.shops.fruit
	check(s.demand_rate(chai, 17.0, 1.0, 0, false, false) > s.demand_rate(chai, 17.0, 0.0, 0, false, false) * 1.5, "rain sells chai")
	check(s.demand_rate(fruit, 17.0, 1.0, 0, false, false) < s.demand_rate(fruit, 17.0, 0.0, 0, false, false) * 0.6, "rain empties the fruit market")
	check(s.demand_rate(chai, 3.0, 0, 0, false, false) == 0.0, "nobody buys chai at 3 am")


func _chain() -> void:
	print("cause and effect")
	var wet := PulseSim.new(9)
	var dry := PulseSim.new(9)
	for s: PulseSim in [wet, dry]:
		s.minute = 1020.0
		s.next_train = 1021.0
		s.weather_locked = true
	wet.rain = 1.0
	dry.rain = 0.0
	var late := [0.0, 0.0]
	var peak := [0.0, 0.0]
	for i in 180:
		wet.advance(1)
		dry.advance(1)
		for k in 2:
			var s: PulseSim = [wet, dry][k]
			late[k] += s.train_delay
			peak[k] = maxf(peak[k], s.shops.chai.demand_now)
	check(late[0] > late[1] * 3.0, "rain delays trains (%.0f vs %.0f)" % [late[0] / 180, late[1] / 180])
	check(peak[0] > peak[1] * 1.3, "late trains and rain crowd the chai stall (%.0f vs %.0f an hour)" % [peak[0], peak[1]])
	var times := []
	for jam: float in [0.0, 1.0]:
		var s := PulseSim.new(4)
		s.minute = 700.0
		s.weather_locked = true
		s.congestion = jam
		s.shops.vadapav.stock = 5.0
		var t := 0
		s.advance(1)
		while s.shops.vadapav.waiting_delivery and t < 400:
			s.advance(1)
			t += 1
		times.append(t)
	check(times[1] > times[0] * 2, "jammed roads delay the stall's delivery (%d vs %d min)" % [times[1], times[0]])


func _persistence() -> void:
	print("save and load")
	var a := PulseSim.new(8)
	a.advance(2000)
	var text := JSON.stringify(a.to_dict())
	var b := PulseSim.new(99)
	b.from_dict(JSON.parse_string(text))
	a.advance(300)
	b.advance(300)
	check(absf(a.minute - b.minute) < 0.01 and a.day == b.day, "clock survives")
	check(absf(a.shops.kirana.stock - b.shops.kirana.stock) < 40.0, "stock survives")
	var c := PulseSim.new(1)
	c.from_dict({"minute": 99999, "day": -4, "rain": 7.0, "schedule": "nonsense" if false else [1, 2], "shops": {"nobody": {"stock": 5}}})
	check(c.minute < 1440.0 and c.day >= 1 and c.rain <= 1.0 and c.schedule.size() == 24, "a damaged save is clamped, not trusted")


func _fill(sim: TrafficSim, n: int) -> void:
	for i in n:
		sim.add_car(["auto", "taxi", "car_hatch", "scooter", "bus"][i % 5], [2.7, 4.0, 3.7, 1.9, 10.5][i % 5], [8.5, 10.5, 11.0, 10.0, 8.5][i % 5])


func _traffic(plan: Dictionary) -> void:
	print("traffic")
	var sim := TrafficSim.new(plan, 2, true)
	check(sim.lanes.size() == 24 and TrafficSim.new(plan, 2).lanes.size() == 62, "core streets and whole city both load")
	for lane in sim.lanes:
		if lane.exits.is_empty():
			check(false, "lane without an exit")
	_fill(sim, 34)
	check(sim.cars.size() == 34, "all vehicles found a gap")
	var overlaps := 0
	var ran_red := 0
	var worst := 0.0
	for i in 6000:
		var before := {}
		for car in sim.cars:
			before[car.id] = car.arc.is_empty()
		sim.step(0.1)
		for car in sim.cars:
			if before[car.id] and not car.arc.is_empty():
				var lane := sim.lanes[car.lane]
				if lane.b == sim.signal_node and sim.light_for(lane.axis) == "red":
					ran_red += 1
			worst = maxf(worst, car.waited)
		for lane in sim.lanes:
			for k in lane.cars.size() - 1:
				var gap := lane.cars[k].s - lane.cars[k + 1].s - (lane.cars[k].length + lane.cars[k + 1].length) * 0.5
				if gap < -0.4:
					overlaps += 1
	check(overlaps == 0, "nobody drives through the vehicle ahead (%d)" % overlaps)
	check(ran_red == 0, "nobody jumps the red (%d)" % ran_red)
	check(sim.served > 250, "traffic keeps flowing for ten minutes (%d junction passes)" % sim.served)
	check(worst < 90.0, "no gridlock (longest wait %.0f s)" % worst)
	var one := TrafficSim.new(plan, 3, true)
	var car := one.add_car("auto", 2.7, 9.0, 0, 10.0)
	var at := one.lanes[0].from + one.lanes[0].dir * 35.0
	one.obstacles = [Vector3(at.x, at.y, 0.4)]
	for i in 200:
		one.step(0.1)
	check(car.v < 0.1 and car.s < 35.0 and car.blocked_by_person, "a driver stops for someone in the road")


func _demand_model() -> void:
	print("demand model")
	var history := []
	var r := RandomNumberGenerator.new()
	r.seed = 2
	for i in 40:
		var rec := {"rain": r.randf(), "match": float(r.randi_range(0, 1)), "weekend": float(i % 7 > 4)}
		var truth: float = 180.0 + 90.0 * rec.rain + 70.0 * rec["match"] + 25.0 * rec.weekend + r.randfn(0, 4)
		rec.sold = minf(truth, 230.0)
		rec.lost = maxf(0.0, truth - 230.0)
		history.append(rec)
	var m := DemandModel.new()
	check(m.fit(history), "fits")
	check(absf(m.weights[1] - 90.0) < 9.0 and absf(m.weights[2] - 70.0) < 6.0, "recovers the true effects (rain %.0f, match %.0f)" % [m.weights[1], m.weights[2]])
	check(not DemandModel.new().fit(history.slice(0, 2)), "refuses to guess from two days")
	var err := 0.0
	var naive := 0.0
	for seed_value in 12:  # a dozen different monsoons: learn from 45 days, judge on the next 15
		var s := PulseSim.new(21 + seed_value)
		s.shops.vadapav.capacity = 5000.0
		for d in 60:
			s.shops.vadapav.stock = 5000.0
			s.advance(1440)
		var live := DemandModel.new()
		var days: Array = s.shops.vadapav.history
		live.fit(days.slice(0, 45))
		var mean := 0.0
		for d: Dictionary in days.slice(0, 45):
			mean += (d.sold + d.lost) / 45.0
		for d: Dictionary in days.slice(45):
			err += absf(live.predict(d) - d.sold - d.lost) / 180.0
			naive += absf(mean - d.sold - d.lost) / 180.0
	check(err < naive * 0.95, "on unseen days the model beats guessing the average (off by %.0f vs %.0f)" % [err, naive])


func _learner(plan: Dictionary) -> void:
	print("signal learner")
	for load: int in [34, 50]:  # a normal afternoon and a bad one
		var learner := SignalLearner.new(4)
		for e in 120:
			var sim := TrafficSim.new(plan, 100 + e, true)
			_fill(sim, load)
			learner.train_episode(sim, 240.0)
		var timer := 0.0
		var learned := 0.0
		for k in 8:  # traffic it has never seen
			var a := TrafficSim.new(plan, 900 + k, true)
			var b := TrafficSim.new(plan, 900 + k, true)
			_fill(a, load)
			_fill(b, load)
			timer += SignalLearner.evaluate(a, null) / 8.0
			learned += SignalLearner.evaluate(b, learner) / 8.0
		check(learned < timer * 0.95, "%d vehicles: learned control beats the fixed timer (%.2f vs %.2f waiting, %d states)" % [load, learned, timer, learner.q.size()])


func _routes(plan: Dictionary) -> void:
	print("routes")
	var planner := RoutePlanner.new(plan)
	var isolated := 0
	for i in planner.graph.get_point_count():
		if planner.graph.get_id_path(0, i).is_empty():
			isolated += 1
	check(isolated == 0, "every footpath connects to every other")
	var r := RandomNumberGenerator.new()
	var beat := 0
	for t in 12:
		r.seed = t
		var stops := [Vector3(93, 0, 5)]
		for k in 6:
			stops.append(planner.graph.get_point_position(r.randi_range(0, planner.graph.get_point_count() - 1)))
		var m := planner.matrix(stops)
		var greedy := RoutePlanner.nearest_neighbour(m)
		var better := RoutePlanner.two_opt(greedy, m)
		var exact := RoutePlanner.optimal(m)
		var lg := RoutePlanner.length(greedy, m)
		var lb := RoutePlanner.length(better, m)
		var lx := RoutePlanner.length(exact, m)
		if lx > lb + 0.01 or lb > lg + 0.01 or exact.size() != 7:
			check(false, "optimum <= 2-opt <= greedy")
		beat += 1 if lg > lx * 1.02 else 0
	check(beat > 0, "greedy is beatable on %d of 12 rounds, so the mission has something to teach" % beat)


func _report_map(plan: Dictionary) -> void:
	print("report map")
	var m := ReportMap.new(plan)
	var lane := ReportMap.cell_at(45, -126)
	var booth := ReportMap.cell_at(-7.9, -93.6)
	var only := m.score(true, false, false)
	var full := m.score(true, true, true)
	check(m.cells[lane].truth > m.cells[booth].truth, "more really happens in the dark lane (%d) than at the booth (%d)" % [m.cells[lane].truth, m.cells[booth].truth])
	check(only[booth] > only[lane], "but a map made of reports blames the booth (%.2f, lane %.2f)" % [only[booth], only[lane]])
	check(full[lane] > full[booth], "add lamps and people and it finds the lane (%.2f, booth %.2f)" % [full[lane], full[booth]])
	print("       worst five found: reports %d, lamps %d, people %d, reports+lamps %d, all %d" % [m.found(only), m.found(m.score(false, true, false)), m.found(m.score(false, false, true)), m.found(m.score(true, true, false)), m.found(full)])
	check(m.found(full) >= m.found(only) + 2, "of the five worst squares, reports alone find %d, all three together %d" % [m.found(only), m.found(full)])
	check(lane in m.hidden(10) and booth not in m.hidden(10), "hiding small groups also hides the lane, which is the price of privacy")
	var fixed := ReportMap.new(plan, true)
	check(fixed.cells[lane].truth < m.cells[lane].truth * 0.6, "lamps do more than the map did (%d, then %d)" % [m.cells[lane].truth, fixed.cells[lane].truth])


func _kirana() -> void:
	print("kirana")
	var k := KiranaSim.new()
	var book := k.ledger()
	k.learn(book)
	var off := {"average": 0.0, "model": 0.0, "kaka": 0.0}
	for item: String in KiranaSim.GOODS:
		for rain: float in [0.0, 0.2, 0.4, 0.55]:
			var g := k.guesses(item, book, rain, false)
			for who: String in off:
				off[who] += absf(g[who] - KiranaSim.demand(item, rain, 0.0, false))
	check(off.model < off.kaka and off.kaka < off.average, "on evenings like the ones it has seen: model, then Kaka, then the average (off by %.0f, %.0f, %.0f)" % [off.model, off.kaka, off.average])
	var storm := k.guesses("bread", book, 1.0, false)
	var dry_road := KiranaSim.demand("bread", 1.0, 0.0, false)
	var flooded := KiranaSim.demand("bread", 1.0, 0.9, false)
	check(storm.model > flooded * 1.8, "in a flood it is badly wrong: it says %.0f, %.0f people get through" % [storm.model, flooded])
	check(absf(storm.model - dry_road) < 14.0, "and if somebody had cleared the drains it would have been nearly right (%.0f)" % dry_road)
	check(KiranaSim.settle("bread", 80, 40).profit < KiranaSim.settle("bread", 45, 40).profit, "unsold bread costs money")

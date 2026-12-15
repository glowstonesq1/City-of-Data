extends Story
## THE SHOP BEFORE THE RAIN. One evening's order, four ways to guess it, and a road that may or may not be there.

const SHELF := Vector3(38.4, 0.17, -9.1)
const KERB := Vector3(39.6, 0.17, -5.9)

var shop := KiranaSim.new()
var book := {}
var _busy_counter := 0


func _init() -> void:
	who = "prakash_kaka"
	chapters = [&"_shutter_up", &"_what_the_street_says", &"_four_ways_to_guess", &"_the_wholesale_run", &"_the_rain", &"_the_count"]
	book = shop.ledger()
	shop.learn(book)


func _shutter_up() -> void:
	await pass_time(362.0, "सकाळ  ·  Six o'clock")
	await talk("wake")
	goal("Open the shop", SHELF, ["Raise the shutter", "Bring in three crates", "Serve the morning"], "Shree Ganesh Kirana, in the long chawl on Station Road.")
	await use("Raise the shutter", spot("kirana_counter"), 2.4, &"pickup")
	Sound.play("door", SHELF, 2.0)
	tick(0)
	aside("crates")
	var piles: Array[Node3D] = []
	for k in 3:
		var c: Node3D = load("res://props/cc0/plastic_crate_0%d.glb" % (2 + k % 2)).instantiate()
		world.add_child(c)
		c.global_position = KERB + Vector3(k * 0.75, 0, 0.15)
		own(c)
		piles.append(c)
	for k in 3:
		Game.goal.at = piles[k].global_position
		await use("Lift the crate", piles[k].global_position, 1.9, &"pickup")
		piles[k].visible = false
		var held: Node3D = load("res://props/cc0/plastic_crate_0%d.glb" % (2 + k % 2)).instantiate()
		player().pick_up(held)
		Game.goal.at = SHELF
		await use("Set it on the shelf", SHELF, 2.0, &"")
		player().put_down()
		Sound.play("thud", SHELF, -10.0)
	tick(1)
	for c: String in ["chintu", "sunita_tai", "aaji"]:
		bring(c, spot("kirana") + Vector3(0.3, 0, -0.5), PI, &"idle")
		Game.goal.at = spot("kirana")
		await approach(c)
		var did := await talk("c_" + c.trim_suffix("_tai"))
		if did in ["kind", "right", "pay"]:
			Game.warm(c, 0.15)
		give_back(c)
		await wait(1.2)
	tick(2)


func _what_the_street_says() -> void:
	await pass_time(640.0, "Twenty to eleven")
	await talk("ledger")
	bring("raju", spot("chai_counter"), PI, &"interact")
	bring("shinde", spot("signal"), 0.8, &"call")
	bring("aaji", spot("chawl_steps"), 0.0, &"idle")
	var asked: Array[String] = []
	goal("Ask the street about tonight", spot("signal"), ["Shinde, at the signal", "Raju, at his stall", "Aaji, on the chawl steps"], "All three are within shouting distance of the main crossing.")
	var people := ["shinde", "raju", "aaji"]
	var taps := {}
	for p: String in people:
		var i := Interactable.make(cast(p), cast(p).global_position, "Ask %s" % cast(p).display, func() -> void: taps[p] = true, 2.8, func() -> bool: return not taps.has(p))
		i.position = Vector3.ZERO
		own(i)
	while asked.size() < 3:
		await until(func() -> bool: return taps.size() > asked.size())
		for p: String in taps:
			if p not in asked:
				asked.append(p)
				face_off(cast(p))
				await talk("ask_" + p)
				tick(people.find(p))
				give_back(p)
		for p: String in people:
			if p not in asked:
				Game.goal.at = cast(p).global_position


func _four_ways_to_guess() -> void:
	Game.pulse.call_storm(16.0)
	goal("Back to the counter. The phone is ringing", spot("kirana_counter"))
	await reach(spot("kirana_counter"), 3.0)
	await talk("nephew")
	await talk("order")
	var sheet := OrderSheet.new()
	sheet.shop = shop
	sheet.book = book
	sheet.forecast = _forecast()
	sheet.weekend = Game.pulse.is_weekend()
	Game.goal["busy"] = true
	player().mode = Player.Mode.BUSY
	world.add_child(sheet)
	own(sheet)
	record.order = await sheet.closed
	player().mode = Player.Mode.WALK
	Game.goal.erase("busy")
	await go_on()
	record.forecast = sheet.forecast
	record.weekend = sheet.weekend
	record.guesses = {}
	for item: String in KiranaSim.GOODS:
		record.guesses[item] = shop.guesses(item, book, sheet.forecast, sheet.weekend)
	Game.discover("forecast")


func _forecast() -> float:
	return minf(0.6, Game.pulse._mean(Game.pulse.forecast, 17, 22))


func _the_wholesale_run() -> void:
	await pass_time(900.0, "Three in the afternoon, and dark")
	Game.pulse.call_storm(16.0)
	await talk("to_bazaar")
	var scooters := get_tree().get_nodes_in_group(&"parked").filter(func(v: Node3D) -> bool: return v.global_position.distance_to(Vector3(35, 0, -6.4)) < 3.0)
	for v: Node3D in scooters:
		v.set_meta("settled", true)  # his own
	var dealer := extra("x_clerk", spot("wholesaler") + Vector3(0.6, 0, 0.4), -1.2, &"talk")
	dealer.display = "Wholesaler"
	goal("Wholesale depot, Kapad Bazaar", spot("wholesaler"), ["Get there", "Agree a price", "Bring it home dry"], "West along Station Road, over Khadda Chowk, then the second covered lane.")
	await reach(spot("wholesaler"))
	tick(0)
	var deal := await talk("haggle")
	if deal == "walk":
		await wait(0.6)
	record.discount = {"list": 0.0, "over": -0.10, "walk": 0.05}.get(deal, 0.0)
	tick(1)
	aside("carry_back")
	var load_up: Node3D = load("res://props/cc0/plastic_crate_03.glb").instantiate()
	if player().mode == Player.Mode.WALK:
		player().pick_up(load_up)
	Game.pulse.rain = maxf(Game.pulse.rain, 0.5)
	if Game.pulse.minute < 1010.0:  # loading took a while; the sky did not wait
		await hud.fade(true, "Loading up")
		Game.skip_to(1010.0)
		await hud.fade(false)
	Game.goal.at = spot("kirana_counter")
	var worst := 0.0
	var chowk := Vector2(Game.plan.flood[0], Game.plan.flood[1])
	while here().distance_to(spot("kirana_counter")) > 3.2:
		if Vector2(here().x, here().z).distance_to(chowk) < float(Game.plan.flood[2]) - 3.0:
			worst = maxf(worst, Game.pulse.water)
		await get_tree().process_frame
		await go_on()
	player().put_down()
	tick(2)
	record.wet = int(roundf(clampf((worst - 0.25) * 1.4, 0.0, 0.8) * int(record.order.bread)))
	record.order.bread = int(record.order.bread) - int(record.wet)
	vars.lost = record.wet
	await talk("soaked" if record.wet > 0 else "dry")


func _the_rain() -> void:
	await pass_time(1075.0, "Five to six")
	await talk("open")
	goal("Serve the evening", spot("kirana_counter"), [], "People come to the counter. Some of them have more on their mind than bread.")
	Game.goal["busy"] = true
	put_player(SHELF + Vector3(0, 0, 0.5), 0.0)
	player().rig.snap(0.35)  # seen from the road, the way his customers see him
	player().mode = Player.Mode.BUSY
	var stock: Dictionary = record.order.duplicate()
	var wanted := {}
	var owed := {}
	for item: String in KiranaSim.GOODS:
		wanted[item] = 0.0
		owed[item] = 0.0
	var rain := 0.0
	var water := 0.0
	var ticks := 0
	var told := 0
	Game.minutes_per_second = 9.0
	while Game.pulse.minute < 1320.0 and Game.pulse.minute > 600.0:
		var dt := get_process_delta_time() * Game.minutes_per_second
		rain += Game.pulse.rain
		water += Game.pulse.water
		ticks += 1
		for item: String in KiranaSim.GOODS:
			owed[item] += KiranaSim.demand(item, Game.pulse.rain, Game.pulse.water, record.weekend) * dt / 245.0
			while owed[item] >= 1.0:
				owed[item] -= 1.0
				wanted[item] += 1.0
				if stock[item] > 0:
					stock[item] = int(stock[item]) - 1
		if ticks % 8 == 0:
			Game.objective_changed.emit("दुकान · %s" % Game.pulse.clock_text(), "\n".join(KiranaSim.GOODS.keys().map(func(i: String) -> String: return "%s: %d left, %d asked" % [KiranaSim.GOODS[i].name, int(stock[i]), int(wanted[i])])) + "\nKhadda Chowk: %s" % ("under water" if Game.pulse.water > 0.35 else ("puddles" if Game.pulse.water > 0.08 else "dry")))
		if told == 0 and Game.pulse.minute > 1150.0:
			told = 1
			Game.minutes_per_second = 0.0
			var m := extra("x_girl", spot("kirana") + Vector3(0.2, 0, -0.7), PI, &"idle")
			var child := extra("x_boy", spot("kirana") + Vector3(0.9, 0, -0.4), PI, &"idle")
			var did := await talk("stuck")
			record.mother = did
			if did == "lend":
				stock.umbrella = maxi(0, int(stock.umbrella) - 2)
				Game.city.regard(0.08)
				Game.city.mark("kaka_lent_umbrellas")
			m.queue_free()
			child.queue_free()
			Game.minutes_per_second = 9.0
		if told == 1 and Game.pulse.minute > 1235.0:
			told = 2
			Game.minutes_per_second = 0.0
			get_tree().call_group(&"shop_lights", &"set_visible", false)
			bring("sunita_tai", spot("kirana") + Vector3(-0.3, 0, -0.5), PI, &"talk")
			record.candles = await talk("dark")
			Game.city.regard(0.05 if record.candles == "give" else -0.02)
			give_back("sunita_tai")
			get_tree().call_group(&"shop_lights", &"set_visible", true)
			Game.minutes_per_second = 9.0
		await get_tree().process_frame
		await go_on()
	Game.minutes_per_second = 1.0
	player().mode = Player.Mode.WALK
	Game.goal.erase("busy")
	Game.objective_changed.emit("", "")
	record.rain = rain / maxi(1, ticks)
	record.water = water / maxi(1, ticks)
	record.wanted = wanted
	record.profit = 0
	for item: String in KiranaSim.GOODS:
		record.profit = int(record.profit) + int(KiranaSim.settle(item, record.order[item], wanted[item]).profit)


func finish(result := {}) -> void:
	Game.minutes_per_second = 1.0
	super.finish(result)


func _the_count() -> void:
	goal("Count it up", spot("kirana_counter"), [], "The ledger is on the counter.")
	await reach(spot("kirana_counter"), 3.4)
	player().rig.snap(0.35)
	var g: Dictionary = record.guesses.bread
	var want := int(record.wanted.bread)
	vars.model = int(g.model)
	vars.wanted = want
	vars.yours = int(record.order.bread) + int(record.get("wet", 0))
	vars.profit = int(record.profit)
	await talk("count_in")
	await talk("count_flood" if float(record.water) > 0.25 else "count_dry")
	var off := {"the notebook's average": absi(int(g.average) - want), "my stomach": absi(int(g.kaka) - want), "the laptop": absi(int(g.model) - want), "me, listening to everyone": absi(int(vars.yours) - want)}
	vars.best = off.keys().reduce(func(a: String, b: String) -> String: return a if off[a] <= off[b] else b)
	record.off = off
	Game.objective_changed.emit("हिशोब · Bread, off by", "\n".join(off.keys().map(func(k: String) -> String: return "%s: %d" % [k, off[k]])))
	await talk("count_best")
	await talk("count_you")
	await talk("count_you2")
	Game.earn(clampi(int(record.profit) / 10, 0, 200), "From the cash box")
	if float(record.water) > 0.25:
		Game.discover("extrapolate")
	while true:
		match await talk("whatif"):
			"drains":
				vars.was = want
				vars.wanted = int(KiranaSim.demand("bread", record.rain, 0.0, record.weekend))
				vars.off = absi(int(vars.model) - int(vars.wanted))
				await talk("whatif_drains")
				Game.discover("extrapolate")
			"drizzle":
				vars.wanted = int(KiranaSim.demand("bread", 0.3, 0.0, record.weekend))
				vars.model = int(shop.guesses("bread", book, 0.3, record.weekend).model)
				await talk("whatif_drizzle")
				vars.model = int(g.model)
			"laptop":
				var s := KiranaSim.settle("bread", g.model, want)
				vars.left = int(s.left)
				vars.profit = int(s.profit)
				vars.yours = int(KiranaSim.settle("bread", record.order.bread, want).profit)
				await talk("whatif_laptop")
			_:
				break
	await talk("note")
	Game.objective_changed.emit("", "")
	var left := int(record.order.bread) - want
	Game.city.clear("kaka_sold_out")
	Game.city.clear("kaka_leftover")
	Game.city.mark("kaka_leftover" if left > 12 else "kaka_sold_out")
	bring("aaji", spot("kirana") + Vector3(0.2, 0, -0.4), PI, &"idle")
	goal("Aaji is at the counter", spot("kirana"))
	await approach("aaji")
	await talk("end_left" if left > 12 else "end_sold")
	give_back("aaji")
	if Game.city.has("kaka_lent_umbrellas"):
		aside("end_seven")
		await wait(5.0)
	Game.discover("tools")
	Game.toast.emit("The Neighbourhood Business: done. Word of tonight will get around.")

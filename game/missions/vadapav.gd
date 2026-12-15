extends Mission
## Decide how much batter to make before the day happens. First by gut, then with the ledger's help.

const TRAY := 40
const MARGIN := 12
const WASTE := 8

var trays := 0
var rounds: Array[Dictionary] = []
var _ready_to_open := false
var _tub: Interactable
var _bell: Interactable


func begin() -> void:
	id = "vadapav"
	var pick: int = await hud.ask("Anand", "Every morning the same headache. Make too little, people walk away. Make too much, I eat vada for dinner. Three mornings, you decide how many trays. Profit, we split.", ["Deal. Where are the trays?", "How do you decide now?", "Not today."])
	if pick == 2:
		finish()
		return
	if pick == 1:
		await hud.ask("Anand", "I look at the sky, I look at the maidan, I look at my wife's face. Two of these are in the ledger.", ["Show me the trays."])
	for i in 3:
		await _morning(i)
	await _settle()


func _morning(i: int) -> void:
	var pulse := Game.pulse
	var shop: PulseSim.Shop = pulse.shops.vadapav
	await hud.fade(true, ["पहिला दिवस  ·  Day one", "दुसरा दिवस  ·  Day two", "तिसरा दिवस  ·  Day three"][i])
	_skip_to(360.0)
	shop.waiting_delivery = true  # no rescue truck: this is the whole day's stock
	shop.stock = 0.0
	player().global_position = Vector3(9.4, 0.3, -4.6) + Vector3(0, 0, -0.4)
	trays = 0
	_ready_to_open = false
	var expect := {"rain": pulse._mean(pulse.forecast, 16, 21), "match": 1.0 if pulse.has_match(pulse.day) else 0.0, "weekend": 1.0 if pulse.is_weekend() else 0.0}
	await hud.fade(false)
	var sky: String = "heavy rain" if expect.rain > 0.45 else ("some rain" if expect.rain > 0.12 else "dry")
	var facts := "Radio says %s this evening. %s%s" % [sky, "Match at the maidan. " if expect["match"] else "No match. ", "Weekend crowd." if expect.weekend else "Working day."]
	Game.say("Anand", facts + (" Your call." if i == 0 else ""), 6.0)
	var guess := 0.0
	if i == 1:
		Game.discover("data")
		await get_tree().create_timer(3.5).timeout
		await hud.ask("Anand", "My nephew says the ledger can count for itself. Four weeks: how many wanted, rain, match, weekend. Want to ask it?", ["Let the ledger vote."])
		Game.discover("regression")
	if i >= 1:
		Game.demand.fit(shop.history)
		guess = Game.demand.predict(expect)
		var w := Game.demand.weights
		var why := "Plain day %d" % int(w[0])
		if expect.rain > 0.05:
			why += ", rain %+d" % int(w[1] * expect.rain)
		if expect["match"]:
			why += ", match %+d" % int(w[2])
		if expect.weekend:
			why += ", weekend %+d" % int(w[3])
		Game.say("The ledger", "%s. I say %d, usually off by %d." % [why, int(guess), int(Game.demand.train_error)], 9.0)
	var stall := get_tree().get_first_node_in_group(&"vadapav_stall") as Node3D
	var side := stall.global_position + Vector3(-1.9, 0, 1.0)
	var ring := beacon(side, Look.RED, "")
	var update := func() -> void:
		Game.objective_changed.emit("वडापाव · How many today?", "%d trays = %d vadas%s\nForecast: %s%s" % [trays, trays * TRAY, "   (ledger: %d)" % int(guess) if guess else "", sky, ", match day" if expect["match"] else ""])
	update.call()
	_tub = Interactable.make(stall, side, "Add a tray of 40", func() -> void:
		trays = mini(trays + 1, 20)
		Sound.play("door", side, -6.0)
		player().actor.play_once(&"pickup", 1.6)
		update.call(), 2.4)
	_bell = Interactable.make(stall, stall.global_position + Vector3(1.5, 0, 1.1), "Open the stall", func() -> void: _ready_to_open = true, 2.0, func() -> bool: return trays > 0)
	while not _ready_to_open:
		await get_tree().process_frame
	_tub.queue_free()
	_bell.queue_free()
	ring.queue_free()
	shop.stock = trays * TRAY
	shop.sold_today = 0.0
	shop.lost_today = 0.0
	await _time_lapse(shop)
	var wanted := int(shop.sold_today + shop.lost_today)
	var left := int(shop.stock)
	var profit := int(shop.sold_today) * MARGIN - left * WASTE
	rounds.append({"made": trays * TRAY, "wanted": wanted, "left": left, "lost": int(shop.lost_today), "profit": profit, "guess": guess, "rain_said": expect.rain, "rain_was": pulse._mean(pulse.schedule, 16, 21)})
	Game.earn(maxi(0, profit / 12), "Your share")
	var verdict := "Sold out, and %d people left hungry." % int(shop.lost_today) if shop.lost_today > 20 else ("%d left over. Dinner is decided." % left if left > 40 else "Almost perfect. Suspicious.")
	Game.objective_changed.emit("वडापाव · Day %d" % (i + 1), "Made %d, wanted %d, left %d, turned away %d.\nProfit ₹%d" % [trays * TRAY, wanted, left, int(shop.lost_today), profit])
	await hud.ask("Anand", verdict, ["Next morning." if i < 2 else "So, how did we do?"])


func _time_lapse(shop: PulseSim.Shop) -> void:
	var p := player()
	p.mode = Player.Mode.BUSY
	Game.minutes_per_second = 115.0
	Sound.play("ui_open")
	while Game.pulse.minute < 1370.0:
		Game.objective_changed.emit("वडापाव · Selling", "%s     sold %d,  left %d,  turned away %d" % [Game.pulse.clock_text(), int(shop.sold_today), int(shop.stock), int(shop.lost_today)])
		await get_tree().process_frame
	Game.minutes_per_second = 1.0
	p.mode = Player.Mode.WALK


func _skip_to(minute: float) -> void:
	var pulse := Game.pulse
	if pulse.minute > minute:
		pulse.advance(PulseSim.DAY - pulse.minute + 0.5)
	pulse.advance(minute - pulse.minute)


func _settle() -> void:
	var shop: PulseSim.Shop = Game.pulse.shops.vadapav
	shop.waiting_delivery = false
	Game.discover("overfit")
	var gut := absi(rounds[0].made - rounds[0].wanted)
	var helped := (absi(rounds[1].made - rounds[1].wanted) + absi(rounds[2].made - rounds[2].wanted)) / 2
	var slipped := absf(rounds[2].rain_said - rounds[2].rain_was) > 0.18 or absf(rounds[1].rain_said - rounds[1].rain_was) > 0.18
	if slipped:
		Game.discover("uncertainty")
	var text := "By gut you were off by %d. With the ledger, off by %d." % [gut, helped]
	text += " And the radio lied about the rain. The ledger believed the radio. Remember that." if slipped else (" The ledger has no tongue, but it can count." if helped < gut else " Today your gut beat the ledger. It happens. Ask again after a hundred days.")
	Game.warm("anand", 0.4)
	await hud.ask("Anand", text, ["What does the ledger say about people?", "Give me one to eat."])
	Game.discover("privacy")
	Game.say("Anand", "How many, yes. Who, never. What a man eats at 6 pm is between him and God.", 5.0)
	await hud.fade(true, "")
	_skip_to(1000.0)
	await hud.fade(false)
	finish({"rounds": rounds})

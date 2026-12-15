class_name PulseSim
extends RefCounted
## MUMBAI PULSE. The city's connected state: clock, weather, trains, shops, deliveries, demand.
## No nodes, no rendering. Step it by game minutes; identical seeds give identical cities.

signal happened(kind: StringName, text: String)

const DAY := 1440.0
const OPEN_FROM := 360.0
const OPEN_TO := 1380.0

## Hour-by-hour appetite, 0-23. A vada pav does not sell at 4 am.
const CURVES := {
	"snack": [0, 0, 0, 0, 0, 0.1, 0.5, 1.0, 1.2, 0.7, 0.6, 0.8, 1.1, 1.0, 0.6, 0.7, 1.2, 1.9, 2.1, 1.7, 1.2, 0.8, 0.4, 0.1],
	"chai": [0, 0, 0, 0, 0.1, 0.5, 1.3, 1.8, 1.7, 1.2, 1.1, 0.9, 0.6, 0.6, 0.9, 1.4, 1.8, 1.7, 1.4, 1.1, 0.8, 0.5, 0.2, 0],
	"fruit": [0, 0, 0, 0, 0, 0.1, 0.6, 1.1, 1.3, 1.2, 1.2, 1.0, 0.7, 0.5, 0.5, 0.8, 1.2, 1.5, 1.6, 1.2, 0.6, 0.2, 0, 0],
	"grocer": [0, 0, 0, 0, 0, 0, 0.3, 0.8, 1.0, 1.1, 1.2, 1.2, 0.8, 0.6, 0.6, 0.8, 1.1, 1.4, 1.7, 1.8, 1.4, 0.7, 0.2, 0],
}


class Shop:
	var id: String
	var title: String
	var curve: String
	var base_rate: float  ## customers per hour at appetite 1.0
	var stock: float
	var capacity: float
	var price: float
	var rain_effect: float  ## demand multiplier added per unit of rain
	var crowd_effect: float  ## extra demand per unit of station surge
	var match_effect: float  ## extra demand while a match is on
	var reorder_at: float
	var sold_today := 0.0
	var lost_today := 0.0
	var revenue := 0.0
	var waiting_delivery := false
	var demand_now := 0.0
	var carry := 0.0
	var history: Array[Dictionary] = []

	func _init(values: Dictionary) -> void:
		for key: String in values:
			set(key, values[key])


class Delivery:
	var shop: Shop
	var amount: float
	var eta: float
	var late := 0.0


var rng := RandomNumberGenerator.new()
var minute := 990.0  ## 16:30
var day := 1
var shops := {}
var deliveries: Array[Delivery] = []
var rain := 0.0
var cloud := 0.35
var schedule: Array[float] = []  ## tomorrow is already decided; nobody in the city knows it
var forecast: Array[float] = []  ## what the radio says, which is not the same thing
var congestion := 0.2  ## 0 free flow, 1 jammed. Written by the traffic simulation
var surge := 0.0  ## people pouring out of the station
var next_train := 996.0
var train_delay := 0.0
var trains_run := 0
var match_on := false
var feed: Array[Dictionary] = []
var weather_locked := false
var water := 0.0  ## standing at Khadda Chowk, the lowest junction: 0 dry, 1 knee deep
var drains := 0.45  ## share of the street grates not blocked with plastic
var storm_day := 0  ## the day of the last big monsoon afternoon
var _was_flooded := false
var _was_raining := false
var _queue_note := 0.0


func _init(seed_value := 47) -> void:
	rng.seed = seed_value
	_add({"id": "vadapav", "title": "Anand Vada Pav", "curve": "snack", "base_rate": 8.5, "stock": 90.0, "capacity": 260.0, "price": 20.0, "rain_effect": 0.55, "crowd_effect": 0.9, "match_effect": 0.65, "reorder_at": 30.0})
	_add({"id": "chai", "title": "Raju Cutting Chai", "curve": "chai", "base_rate": 16.0, "stock": 160.0, "capacity": 300.0, "price": 12.0, "rain_effect": 0.95, "crowd_effect": 1.1, "match_effect": 0.35, "reorder_at": 50.0})
	_add({"id": "fruit", "title": "Bhaji Market", "curve": "fruit", "base_rate": 13.0, "stock": 180.0, "capacity": 320.0, "price": 40.0, "rain_effect": -0.60, "crowd_effect": 0.4, "match_effect": 0.0, "reorder_at": 60.0})
	_add({"id": "kirana", "title": "Shree Ganesh Kirana", "curve": "grocer", "base_rate": 12.0, "stock": 220.0, "capacity": 400.0, "price": 60.0, "rain_effect": -0.25, "crowd_effect": 0.3, "match_effect": 0.0, "reorder_at": 80.0})
	schedule = _make_weather()
	for h in 24:  # arrive to a dry afternoon; the first shower comes after dark
		schedule[h] = 0.0 if h < 19 or h > 22 else [0.35, 0.8, 0.7, 0.3][h - 19]
	forecast = _make_forecast(schedule)


func _add(values: Dictionary) -> void:
	shops[values.id] = Shop.new(values)


func hour() -> float:
	return minute / 60.0


func clock_text() -> String:
	var h := int(minute / 60.0) % 24
	return "%d:%02d %s" % [((h + 11) % 12) + 1, int(minute) % 60, "am" if h < 12 else "pm"]


func is_weekend() -> bool:
	return day % 7 in [6, 0]


## Advance the city. Any step size is fine; it is cut into one-minute ticks.
func advance(minutes: float) -> void:
	while minutes > 0.0:
		var step := minf(1.0, minutes)
		minutes -= step
		_tick(step)


func _tick(dt: float) -> void:
	minute += dt
	if minute >= DAY:
		minute -= DAY
		_new_day()
	_weather(dt)
	_water(dt)
	_trains(dt)
	_match()
	_deliveries(dt)
	for shop: Shop in shops.values():
		_trade(shop, dt)


func _new_day() -> void:
	for shop: Shop in shops.values():
		shop.history.append({"day": day, "sold": shop.sold_today, "lost": shop.lost_today, "rain": _mean(schedule, 16, 21), "match": 1.0 if has_match(day) else 0.0, "weekend": 1.0 if is_weekend() else 0.0})
		if shop.history.size() > 60:
			shop.history.pop_front()
		shop.sold_today = 0.0
		shop.lost_today = 0.0
	day += 1
	schedule = _make_weather()
	forecast = _make_forecast(schedule)
	next_train -= DAY
	if day % 4 == 2:  # every few days the sky means it
		call_storm(15.0)


# ---------------------------------------------------------------- weather


func _make_weather() -> Array[float]:
	## Monsoon days come in showers: a wet spell starts, swells and passes.
	var out: Array[float] = []
	out.resize(24)
	out.fill(0.0)
	var spells := 0 if rng.randf() < 0.30 else rng.randi_range(1, 3)
	for i in spells:
		var centre := rng.randf_range(5.0, 23.0)
		var width := rng.randf_range(0.8, 2.6)
		var strength := rng.randf_range(0.35, 1.0)
		for h in 24:
			out[h] = minf(1.0, out[h] + strength * exp(-pow((h - centre) / width, 2.0)))
	for h in 24:
		if out[h] < 0.12:
			out[h] = 0.0
	return out


func _make_forecast(actual: Array[float]) -> Array[float]:
	## Right about whether it rains more often than about when: timing slips, strength blurs with lead time.
	var out: Array[float] = []
	var slip := rng.randi_range(-2, 2)
	for h in 24:
		var seen: float = actual[clampi(h + slip, 0, 23)]
		out.append(clampf(seen * rng.randf_range(0.6, 1.25) + rng.randfn(0.0, 0.07 + 0.004 * h), 0.0, 1.0))
	return out


func _weather(dt: float) -> void:
	if weather_locked:
		return
	var h := hour()
	var i := int(h) % 24
	var target := lerpf(schedule[i], schedule[(i + 1) % 24], fmod(h, 1.0))
	rain = move_toward(rain, target, dt * 0.05)
	cloud = move_toward(cloud, clampf(0.25 + target * 1.1 + 0.15 * sin(day * 1.7 + h * 0.5), 0.1, 1.0), dt * 0.02)
	if rain > 0.15 and not _was_raining:
		_was_raining = true
		say(&"rain", "Rain over Dadar. Umbrellas up, carts under plastic.")
	elif rain < 0.06 and _was_raining:
		_was_raining = false
		say(&"rain", "Rain easing off. The market breathes out.")


func set_weather(amount: float) -> void:
	## Force a spell from now, for missions, photo mode and tests.
	for k in 24:
		schedule[k] = amount if absi(k - int(hour())) <= 3 else schedule[k]
	rain = amount
	cloud = maxf(cloud, amount)


## One monsoon afternoon: five hours of it, and the radio saw about half. Every story that needs the storm calls this one.
func call_storm(from_hour: float) -> void:
	if storm_day == day:
		return
	storm_day = day
	for h in 24:
		var t := h - from_hour
		if t >= -1.0 and t <= 7.0:
			schedule[h] = clampf([0.25, 0.7, 1.0, 1.0, 0.95, 0.8, 0.5, 0.3, 0.1][int(t + 1.0)], 0.0, 1.0)
			forecast[h] = schedule[h] * 0.55


## The sea pushes back through the drains twice a day.
func tide() -> float:
	return 0.5 + 0.5 * sin((day * 24.0 + hour() - 13.0) / 12.42 * TAU)


## Rain runs downhill to one junction. It leaves through the grates, slower when they are choked or the tide is in.
func _water(dt: float) -> void:
	water = clampf(water + (rain * rain * 0.020 - (0.003 + 0.034 * drains) * (1.0 - 0.5 * tide())) * dt, 0.0, 1.0)
	if water > 0.35 and not _was_flooded:
		_was_flooded = true
		say(&"water", "Khadda Chowk is under water. Buses crawling, shoes in hand.")
	elif water < 0.1 and _was_flooded:
		_was_flooded = false
		say(&"water", "The water at Khadda Chowk has gone down.")


# ---------------------------------------------------------------- trains, matches


func _trains(dt: float) -> void:
	surge = move_toward(surge, 0.0, dt * 0.075)
	if minute < next_train:
		return
	trains_run += 1
	var h := int(hour())
	var rush: float = 1.0 if h in [8, 9, 10, 17, 18, 19, 20] else (0.45 if h > 5 else 0.05)
	surge = minf(1.6, surge + rush * (1.0 + train_delay / 12.0))  # a late train arrives fuller
	train_delay = maxf(0.0, rng.randfn(1.0, 1.5) + rain * rain * 16.0)
	next_train = minute + (9.0 if rush > 0.9 else 16.0) + train_delay
	if train_delay > 8.0:
		say(&"train", "Heavy rain on the line. Next local is %d minutes late, and the platform is filling." % int(train_delay))


func has_match(on_day: int) -> bool:
	return on_day % 3 != 2


func _match() -> void:
	var on := has_match(day) and minute > 975.0 and minute < 1125.0 and rain < 0.35
	if on and not match_on:
		say(&"match", "Gully match at the maidan. Anand doubles the batter.")
	elif match_on and not on and rain >= 0.35:
		say(&"match", "Rain stops play. The whole team lands at the chai stall.")
		(shops.chai as Shop).carry += 9.0
	match_on = on


# ---------------------------------------------------------------- shops and supply


func demand_rate(shop: Shop, at_hour: float, with_rain: float, with_surge: float, with_match: bool, weekend: bool) -> float:
	## Customers per hour. The forecasting mission learns this function from sales history.
	var i := int(at_hour) % 24
	var curve: Array = CURVES[shop.curve]
	var appetite := lerpf(curve[i], curve[(i + 1) % 24], fmod(at_hour, 1.0))
	var rate := shop.base_rate * appetite
	rate *= maxf(0.1, 1.0 + shop.rain_effect * with_rain)
	rate *= 1.0 + shop.crowd_effect * with_surge * 0.6
	if with_match:
		rate *= 1.0 + shop.match_effect
	return rate * (1.15 if weekend else 1.0)


func _trade(shop: Shop, dt: float) -> void:
	shop.demand_now = demand_rate(shop, hour(), rain, surge, match_on, is_weekend())
	shop.carry += shop.demand_now * dt / 60.0
	while shop.carry >= 1.0:
		shop.carry -= 1.0
		var want := float(rng.randi_range(1, 3))
		var got := minf(want, shop.stock)
		shop.stock -= got
		shop.sold_today += got
		shop.revenue += got * shop.price
		shop.lost_today += want - got
	if shop.stock <= 0.5 and _queue_note <= 0.0:
		_queue_note = 90.0
		say(&"shop", "%s has run out. Customers walk on." % shop.title)
	_queue_note -= dt
	if shop.stock < shop.reorder_at and not shop.waiting_delivery and minute > OPEN_FROM and minute < OPEN_TO:
		var d := Delivery.new()
		d.shop = shop
		d.amount = shop.capacity * 0.7
		d.eta = 35.0
		shop.waiting_delivery = true
		deliveries.append(d)


func _deliveries(dt: float) -> void:
	for d: Delivery in deliveries.duplicate():
		var pace := 1.0 / (1.0 + 1.6 * congestion + 0.8 * rain + 1.2 * water)  # the same road the player is stuck on
		d.eta -= dt * pace
		d.late += dt * (1.0 - pace)
		if d.eta <= 0.0:
			d.shop.stock = minf(d.shop.capacity, d.shop.stock + d.amount)
			d.shop.waiting_delivery = false
			deliveries.erase(d)
			if d.late > 22.0:
				say(&"delivery", "%s restocked, %d minutes late. Traffic, rain, the usual." % [d.shop.title, int(d.late)])


func say(kind: StringName, text: String) -> void:
	feed.push_front({"time": clock_text(), "kind": kind, "text": text})
	if feed.size() > 40:
		feed.pop_back()
	happened.emit(kind, text)


func _mean(values: Array[float], from: int, to: int) -> float:
	var total := 0.0
	for i in range(from, to):
		total += values[i]
	return total / maxf(1.0, to - from)


# ---------------------------------------------------------------- persistence


func to_dict() -> Dictionary:
	var saved := {"minute": minute, "day": day, "rain": rain, "cloud": cloud, "schedule": schedule, "forecast": forecast, "next_train": next_train, "water": water, "storm_day": storm_day, "rng": str(rng.state), "shops": {}}
	for shop: Shop in shops.values():
		saved.shops[shop.id] = {"stock": shop.stock, "sold_today": shop.sold_today, "lost_today": shop.lost_today, "revenue": shop.revenue, "history": shop.history}
	return saved


func from_dict(d: Dictionary) -> void:
	minute = clampf(float(d.get("minute", minute)), 0.0, DAY - 1.0)
	day = maxi(1, int(d.get("day", day)))
	rain = clampf(float(d.get("rain", 0.0)), 0.0, 1.0)
	cloud = clampf(float(d.get("cloud", 0.3)), 0.0, 1.0)
	water = clampf(float(d.get("water", 0.0)), 0.0, 1.0)
	storm_day = int(d.get("storm_day", 0))
	next_train = float(d.get("next_train", minute + 5.0))
	if d.has("rng"):
		rng.state = str(d.rng).to_int()
	for key: String in ["schedule", "forecast"]:
		var list: Array = d.get(key, [])
		if list.size() == 24:
			var typed: Array[float] = []
			typed.assign(list)
			set(key, typed)
	var saved_shops: Dictionary = d.get("shops", {})
	for id: String in saved_shops:
		if shops.has(id):
			var shop: Shop = shops[id]
			var s: Dictionary = saved_shops[id]
			shop.stock = clampf(float(s.get("stock", shop.stock)), 0.0, shop.capacity)
			shop.sold_today = float(s.get("sold_today", 0.0))
			shop.lost_today = float(s.get("lost_today", 0.0))
			shop.revenue = float(s.get("revenue", 0.0))
			shop.history.assign(s.get("history", []))

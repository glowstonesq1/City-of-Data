class_name ReportMap
extends RefCounted
## What a map of trouble looks like depending on what you feed it. Unpleasant incidents are drawn from how dark and how empty
## each square is; a report is only filed if there is someone nearby to tell. The club sees reports. It never sees the truth.

const CELL := 24.0

var cells := {}  ## Vector2i -> {dark, people, truth, reports, staffed}
var walkers := {}  ## Vector2i -> how many different people walked there in the sample


## lamps: lit lamp positions. dead: broken ones. places: staffed spots where reporting is easy.
func _init(plan: Dictionary, lane_fixed := false, seed_value := 12) -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = seed_value
	var lit: Array = plan.lamps.map(func(l: Array) -> Vector2: return Vector2(l[0], l[1]))
	if lane_fixed:
		lit.append_array(plan.dead_lamps.map(func(l: Array) -> Vector2: return Vector2(l[0], l[1])))
	var staffed: Array = ["booth", "station", "signal", "kirana", "chai", "temple"].map(func(p: String) -> Vector2: return Vector2(plan.places[p][1], plan.places[p][2]))
	var busy: Array = plan.places.values().map(func(p: Array) -> Vector2: return Vector2(p[1], p[2]))
	for n: Array in plan.walk_nodes:
		if n[0] < -75.0 or n[0] > 92.0 or n[1] > 70.0 or n[1] < -215.0:
			continue
		var c := cell_at(n[0], n[1])
		if cells.has(c):
			continue
		var mid := (Vector2(c) + Vector2(0.5, 0.5)) * CELL
		var lamp := INF
		for l: Vector2 in lit:
			lamp = minf(lamp, l.distance_to(mid))
		var help := INF
		for s: Vector2 in staffed:
			help = minf(help, s.distance_to(mid))
		var near := 0.0
		for b: Vector2 in busy:
			near += exp(-pow(b.distance_to(mid) / 26.0, 2.0))
		var main_road := exp(-pow(mid.x / 16.0, 2.0)) + exp(-pow(mid.y / 16.0, 2.0))
		var dark := clampf((lamp - 13.0) / 20.0, 0.0, 1.0)
		var people := maxi(1, int(6.0 + 46.0 * near + 60.0 * main_road))
		if dark > 0.5:
			people = maxi(1, people / 10)  # nobody who can choose walks there
		# some trouble follows crowds, and far more of it, per person, waits where it is dark and empty
		var rate := 0.00018 * people + 0.10 * dark
		var truth := 0
		var reports := 0
		for night in 240:
			if rng.randf() < rate:
				truth += 1
				if rng.randf() < 0.03 + 0.72 * exp(-pow(help / 22.0, 2.0)):
					reports += 1
		cells[c] = {"dark": dark, "people": people, "truth": truth, "reports": reports, "help": help}


static func cell_at(x: float, z: float) -> Vector2i:
	return Vector2i(floori(x / CELL), floori(z / CELL))


## The club's score for each square, 0 calm to 1 worrying, from whichever data they chose to use.
func score(use_reports: bool, use_lamps: bool, use_people: bool) -> Dictionary:
	var top := 1.0
	for c: Dictionary in cells.values():
		top = maxf(top, c.reports)
	var out := {}
	for k: Vector2i in cells:
		var c: Dictionary = cells[k]
		var v := 0.0
		var parts := 0
		if use_reports:
			v += float(c.reports) / top
			parts += 1
		if use_lamps:
			v += c.dark * 2.0
			parts += 2
		if use_people:
			v += clampf(1.0 - c.people / 30.0, 0.0, 1.0)
			parts += 1
		out[k] = v / maxf(1, parts)
	return out


## Of the squares where the most really happened, how many are among the n this map worries about most?
func found(scores: Dictionary, n := 5) -> int:
	var by_score := cells.keys()
	by_score.sort_custom(func(x: Vector2i, y: Vector2i) -> bool: return scores[x] > scores[y])
	var by_truth := cells.keys()
	by_truth.sort_custom(func(x: Vector2i, y: Vector2i) -> bool: return cells[x].truth > cells[y].truth)
	var top := by_score.slice(0, n)
	return by_truth.slice(0, n).filter(func(k: Vector2i) -> bool: return k in top).size()


## The worst square according to a score.
func worst(scores: Dictionary) -> Vector2i:
	var best: Vector2i = scores.keys()[0]
	for k: Vector2i in scores:
		if scores[k] > scores[best]:
			best = k
	return best


## Squares that must be left blank if nobody may be picked out of a group smaller than k.
func hidden(k: int) -> Array:
	return cells.keys().filter(func(c: Vector2i) -> bool: return cells[c].people < k)

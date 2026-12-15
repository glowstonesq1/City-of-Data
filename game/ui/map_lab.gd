class_name MapLab
extends Bench
## The coding club's map of worry. Choose what it is fed and what it may keep, and watch the colours move.

var data: ReportMap
var _use := {"reports": true, "lamps": false, "people": false}
var _blur := false
var _map := Control.new()
var _says: Label


func _ready() -> void:
	super._ready()
	text("A map of worry, version 0.1", 25, true, Look.ENAMEL)
	var row := HFlowContainer.new()
	row.add_theme_constant_override("h_separation", 6)
	row.add_theme_constant_override("v_separation", 6)
	body.add_child(row)
	for k: Array in [["reports", "Complaints filed"], ["lamps", "Which lamps work"], ["people", "How many people walk there"]]:
		var b := Button.new()
		b.toggle_mode = true
		b.button_pressed = _use[k[0]]
		b.text = k[1]
		b.custom_minimum_size.y = 48
		b.toggled.connect(func(on: bool) -> void:
			_use[k[0]] = on
			Sound.play("ui_tick")
			_show())
		row.add_child(b)
	var p := Button.new()
	p.toggle_mode = true
	p.text = "Hide squares with under 10 people"
	p.custom_minimum_size.y = 48
	p.toggled.connect(func(on: bool) -> void:
		_blur = on
		Sound.play("ui_tick")
		_show())
	row.add_child(p)
	_map.custom_minimum_size = Vector2(0, 300)
	_map.draw.connect(_draw_map)
	body.add_child(_map)
	_says = text("", 16)
	button("Show this one to the society", func() -> void:
		choice = {"reports": _use.reports, "lamps": _use.lamps, "people": _use.people, "blur": _blur, "found": data.found(scores())}
		done())
	_show()


func scores() -> Dictionary:
	return data.score(_use.reports, _use.lamps, _use.people)


func _show() -> void:
	_map.queue_redraw()
	var s := scores()
	var w := data.worst(s)
	var lane := ReportMap.cell_at(45, -126)
	var booth := ReportMap.cell_at(-7.9, -93.6)
	var line := "With nothing switched on, every square looks fine. So does a blindfold." if not (_use.reports or _use.lamps or _use.people) else ""
	if line == "":
		line = "Complaints at Kadam Madam's booth: %d. Complaints from the garden lane: %d." % [data.cells[booth].reports, data.cells[lane].reports] if _use.reports else "Nobody's complaint is on this map."
		line += "  The map worries most about %s." % _nearest(w)
		if s[booth] > s[lane]:
			line += "  It thinks the booth is worse than the lane."
	if _blur:
		line += "  %d squares are blank now, the lane among them." % data.hidden(10).size() if lane in data.hidden(10) else "  %d squares are blank now." % data.hidden(10).size()
	_says.text = line


## The place people would call this square by.
func _nearest(c: Vector2i) -> String:
	var mid := (Vector2(c) + Vector2(0.5, 0.5)) * ReportMap.CELL
	if Rect2(14, -190, 78, 104).has_point(mid):
		return "the garden lane"
	var best := ""
	var d := INF
	for id: String in Game.plan.places:
		var p: Array = Game.plan.places[id]
		if Vector2(p[1], p[2]).distance_to(mid) < d:
			d = Vector2(p[1], p[2]).distance_to(mid)
			best = p[0]
	return best


func _draw_map() -> void:
	var s := scores()
	var top := 0.05
	for v: float in s.values():
		top = maxf(top, v)
	var k := minf(_map.size.x / 290.0, _map.size.y / 194.0)  # north to the left, so it fits a wide sheet
	var at := func(x: float, z: float) -> Vector2: return Vector2((z + 217.0) * k, (97.0 - x) * k)
	_map.draw_rect(Rect2(Vector2.ZERO, Vector2(290, 194) * k), Color(0.20, 0.20, 0.22))
	for b: Array in Game.plan.buildings:
		if b[1] > -78 and b[1] < 94 and b[2] > -215 and b[2] < 84:
			_map.draw_circle(at.call(b[1], b[2]), 4.0 * k, Color(0.42, 0.38, 0.32))
	var blank := data.hidden(10) if _blur else []
	for c: Vector2i in s:
		var a: Vector2 = at.call(c.x * ReportMap.CELL, c.y * ReportMap.CELL)
		var r := Rect2(a + Vector2(0, -ReportMap.CELL * k), Vector2.ONE * ReportMap.CELL * k).grow(-1.0)
		if c in blank:
			_map.draw_rect(r, Color(0.75, 0.73, 0.68, 0.55), false, 1.0)
		else:
			_map.draw_rect(r, Color(Look.GREEN.lerp(Look.RED, clampf(s[c] / top, 0.0, 1.0)), 0.25 + 0.6 * clampf(s[c] / top, 0.0, 1.0)))
	for mark: Array in [["Garden lane", 45, -126], ["Booth", -7.9, -93.6], ["Station", 92, 0], ["College", -39, -165]]:
		var p: Vector2 = at.call(mark[1], mark[2])
		_map.draw_circle(p, 5.0, Look.CREAM)
		_map.draw_string_outline(Look.bold(), p + Vector2(8, 5), mark[0], HORIZONTAL_ALIGNMENT_LEFT, -1, 15, 5, Look.INK)
		_map.draw_string(Look.bold(), p + Vector2(8, 5), mark[0], HORIZONTAL_ALIGNMENT_LEFT, -1, 15, Look.CREAM)

class_name Phone
extends CanvasLayer
## The optional in-game phone: journal at three depths, the live Pulse, the map, and settings. Pauses the world.

static var _concepts: Dictionary

var _root := Control.new()
var _body := VBoxContainer.new()
var _tabs := HBoxContainer.new()
var _tab := "journal"
var _open_concept := ""
var _waiting_key := ""


static func concepts() -> Dictionary:
	if _concepts.is_empty():
		_concepts = JSON.parse_string(FileAccess.get_file_as_string("res://story/concepts.json"))
	return _concepts


func _ready() -> void:
	layer = 20
	process_mode = Node.PROCESS_MODE_ALWAYS
	visible = false
	_root.theme = Look.theme()
	_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(_root)
	var shade := ColorRect.new()
	shade.color = Color(0.05, 0.04, 0.03, 0.55)
	shade.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root.add_child(shade)
	var frame := Look.panel(Look.plate(Color("1b1714"), Look.CREAM, 26, 22, 4))
	frame.set_anchors_preset(Control.PRESET_FULL_RECT)
	frame.name = "Frame"
	_root.add_child(frame)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 12)
	frame.add_child(column)
	_tabs.add_theme_constant_override("separation", 8)
	column.add_child(_tabs)
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	column.add_child(scroll)
	_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_body.add_theme_constant_override("separation", 10)
	scroll.add_child(_body)
	get_viewport().size_changed.connect(_fit)


func _fit() -> void:
	var view := get_viewport().get_visible_rect().size
	var f: Control = _root.get_node("Frame")
	var w := minf(view.x - 32.0, 860.0)
	var h := minf(view.y - 32.0, 720.0)
	f.offset_left = (view.x - w) / 2
	f.offset_right = -(view.x - w) / 2
	f.offset_top = (view.y - h) / 2
	f.offset_bottom = -(view.y - h) / 2


func toggle(tab := "") -> void:
	visible = not visible
	get_tree().paused = visible
	Sound.play("ui_open", Vector3.INF, -8.0)
	if visible:
		if tab:
			_tab = tab
		_fit()
		_draw_tab()
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE if visible or Controls.touch_mode else Input.MOUSE_MODE_CAPTURED


func _unhandled_input(event: InputEvent) -> void:
	if _waiting_key and event is InputEventKey and event.pressed:
		Controls.rebind(_waiting_key, event)
		_waiting_key = ""
		_draw_tab()
		get_viewport().set_input_as_handled()
	elif visible and (event.is_action_pressed("phone") or event.is_action_pressed("pause")):
		toggle()
		get_viewport().set_input_as_handled()


func _draw_tab() -> void:
	for c in _tabs.get_children():
		c.queue_free()
	for c in _body.get_children():
		c.queue_free()
	for id: String in ["journal", "pulse", "map", "people", "settings"]:
		var b := Button.new()
		b.text = Words.t(id)
		b.custom_minimum_size.y = 44
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		if id == _tab:
			b.add_theme_stylebox_override("normal", Look.plate(Look.MARIGOLD, Look.CREAM, 8, 8))
			b.add_theme_color_override("font_color", Look.INK)
		b.pressed.connect(func() -> void:
			_tab = id
			_open_concept = ""
			Sound.play("ui_tick")
			_draw_tab())
		_tabs.add_child(b)
	var close := Button.new()
	close.text = " × "
	close.custom_minimum_size = Vector2(48, 44)
	close.pressed.connect(toggle)
	_tabs.add_child(close)
	call("_tab_" + _tab)


func _text(t: String, size := 18, color := Look.CREAM, strong := false) -> Label:
	var l := Look.label(t, size, color, strong)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_body.add_child(l)
	return l


func _tab_journal() -> void:
	var all := concepts()
	if _open_concept:
		var c: Dictionary = all[_open_concept]
		_text(c.title, 30, Look.MARIGOLD, true)
		_text(c.hi, 20, Color(Look.CREAM, 0.75))
		_text(c.found, 16, Color(Look.CREAM, 0.6))
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 8)
		_body.add_child(row)
		for d: String in ["everyday", "student", "engineer"]:
			var b := Button.new()
			b.text = Words.t(d)
			b.toggle_mode = true
			b.button_pressed = Game.settings.depth == d
			b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			b.custom_minimum_size.y = 44
			b.pressed.connect(func() -> void:
				Game.set_setting("depth", d)
				_draw_tab())
			row.add_child(b)
		_text(c[Game.settings.depth], 21)
		Game.concepts[_open_concept] = Game.settings.depth
		if _open_concept in ["optimise", "regression", "reward"]:
			_evidence(_open_concept)
		var back := Button.new()
		back.text = "‹  " + Words.t("back")
		back.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
		back.pressed.connect(func() -> void:
			_open_concept = ""
			_draw_tab())
		_body.add_child(back)
		return
	if Game.concepts.is_empty():
		_text(Words.t("empty_journal"), 20, Color(Look.CREAM, 0.7))
	for id: String in all:
		if Game.concepts.has(id):
			var b := Button.new()
			b.text = all[id].title + ("" if Game.concepts[id] else "   •")
			b.alignment = HORIZONTAL_ALIGNMENT_LEFT
			b.custom_minimum_size.y = 50
			b.pressed.connect(func() -> void:
				_open_concept = id
				_draw_tab())
			_body.add_child(b)
	_text("%d / %d" % [Game.concepts.size(), all.size()], 16, Color(Look.CREAM, 0.5))


## The journal shows the player's own numbers, not a textbook's.
func _evidence(id: String) -> void:
	var chart := Chart.new()
	chart.custom_minimum_size = Vector2(0, 190)
	match id:
		"optimise":
			if not Game.missions.has("dabba"):
				return
			var r: Dictionary = Game.missions.dabba
			chart.bars = [["You", r.yours, Look.MARIGOLD], ["Nearest door first", r.greedy, Color("8fb3d9")], ["Shortest possible", r.best, Look.GREEN]]
			chart.unit = " m"
		"regression":
			if Game.demand.weights.is_empty():
				return
			var w := Game.demand.weights
			chart.bars = [["A plain day", w[0], Color("8fb3d9")], ["+ if it rains hard", w[1], Look.MARIGOLD], ["+ if there is a match", w[2], Look.GREEN], ["+ on a weekend", w[3], Look.RED]]
			chart.unit = " vadas"
		"reward":
			if not Game.missions.has("signal"):
				return
			var r: Dictionary = Game.missions.signal
			chart.bars = [["You", r.yours, Look.MARIGOLD], ["Fixed timer", r.timer, Color("8fb3d9")], ["After practice", r.learned, Look.GREEN]]
			chart.unit = " waiting"
			chart.decimals = 1
	_body.add_child(chart)


func _tab_pulse() -> void:
	var p := Game.pulse
	_text("मुंबई पल्स  ·  %s" % p.clock_text(), 26, Look.MARIGOLD, true)
	var chart := Chart.new()
	chart.custom_minimum_size = Vector2(0, 170)
	chart.bars = []
	for shop: PulseSim.Shop in p.shops.values():
		chart.bars.append([shop.title, shop.demand_now, Look.MARIGOLD if shop.stock > shop.reorder_at else Look.RED])
	chart.unit = " customers/hour"
	_body.add_child(chart)
	for shop: PulseSim.Shop in p.shops.values():
		_text("%s:  %d in stock,  %d sold today%s%s" % [shop.title, int(shop.stock), int(shop.sold_today), ",  %d turned away" % int(shop.lost_today) if shop.lost_today > 0 else "", ",  delivery on the way" if shop.waiting_delivery else ""], 17)
	_text("Roads %d%% jammed   ·   Next local in %d min%s   ·   Platform crowd %s" % [int(p.congestion * 100), maxi(0, int(p.next_train - p.minute)), " (%d late)" % int(p.train_delay) if p.train_delay > 2 else "", ["thin", "steady", "packed"][clampi(int(p.surge * 2), 0, 2)]], 17)
	var line := Chart.new()
	line.custom_minimum_size = Vector2(0, 130)
	line.series = p.forecast
	line.marker = p.hour()
	line.title = "Radio forecast: chance and strength of rain, midnight to midnight"
	_body.add_child(line)
	for f: Dictionary in p.feed.slice(0, 8):
		_text("%s   %s" % [f.time, f.text], 16, Color(Look.CREAM, 0.85))


func _tab_map() -> void:
	var m := Minimap.new()
	m.full = true
	m.span = 100.0
	m.custom_minimum_size = Vector2(0, 560)
	m.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var hud := get_tree().get_first_node_in_group(&"hud_map") as Minimap
	if hud:
		m.markers = hud.markers
		m.routes = hud.routes
	for s: Array in [["station", "S"], ["maidan", "M"], ["market", "B"], ["temple", "T"], ["chai", "C"], ["vadapav", "V"]]:
		m.markers.append({"at": Game.spot(s[0]), "color": Look.CREAM, "icon": s[1]})
	_body.add_child(m)
	_text("S station   M maidan   B bhaji market   T mandir   C chai   V vada pav", 16, Color(Look.CREAM, 0.7))


func _tab_people() -> void:
	var names: Dictionary = preload("res://crowd/crowd.gd").NAMES
	for id: String in names:
		if id == Game.cast_id:
			continue
		var warmth := float(Game.friends.get(id, 0.0))
		_text("%s     %s" % [names[id], "a stranger, for now" if warmth == 0.0 else ("knows your face" if warmth < 0.35 else ("knows your chai order" if warmth < 0.75 else "family"))], 19)


func _tab_settings() -> void:
	_option("quality", ["auto", "high", "medium", "low"], ["Auto", "High", "Medium", "Low"])
	_option("language", ["en", "hi", "mr"], ["English", "हिन्दी", "मराठी"])
	_toggle("subtitles")
	_toggle("invert_y")
	_slider("text_scale", 0.8, 1.6)
	_slider("sensitivity", 0.3, 2.5)
	_slider("camera_motion", 0.0, 1.0)
	for bus: String in ["master", "ambience", "effects", "music"]:
		_slider(bus, 0.0, 1.0)
	if not Controls.touch_mode:
		_text(Words.t("controls"), 22, Look.MARIGOLD, true)
		var grid := GridContainer.new()
		grid.columns = 4
		_body.add_child(grid)
		for action: String in Controls.ACTIONS:
			grid.add_child(Look.label(action.capitalize(), 17))
			var b := Button.new()
			b.text = "press a key" if _waiting_key == action else Controls.key_name(action)
			b.custom_minimum_size = Vector2(130, 40)
			b.pressed.connect(func() -> void:
				_waiting_key = action
				_draw_tab())
			grid.add_child(b)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	_body.add_child(row)
	var save := Button.new()
	save.text = Words.t("save")
	save.pressed.connect(func() -> void: save.text = "✓" if Game.save_game() else "Could not save")
	row.add_child(save)
	if not OS.has_feature("web") and not OS.has_feature("mobile"):
		var quit := Button.new()
		quit.text = Words.t("quit")
		quit.pressed.connect(func() -> void:
			Game.save_game()
			get_tree().quit())
		row.add_child(quit)


func _row(key: String) -> HBoxContainer:
	var row := HBoxContainer.new()
	var l := Look.label(Words.t(key), 18)
	l.custom_minimum_size.x = 210
	row.add_child(l)
	_body.add_child(row)
	return row


func _option(key: String, values: Array, names: Array) -> void:
	var o := OptionButton.new()
	for n: String in names:
		o.add_item(n)
	o.select(values.find(Game.settings[key]))
	o.custom_minimum_size = Vector2(200, 42)
	o.item_selected.connect(func(i: int) -> void:
		Game.set_setting(key, values[i])
		if key == "language":
			_draw_tab())
	_row(key).add_child(o)


func _toggle(key: String) -> void:
	var c := CheckButton.new()
	c.button_pressed = Game.settings[key]
	c.toggled.connect(func(on: bool) -> void: Game.set_setting(key, on))
	_row(key).add_child(c)


func _slider(key: String, lo: float, hi: float) -> void:
	var s := HSlider.new()
	s.min_value = lo
	s.max_value = hi
	s.step = 0.05
	s.value = Game.settings[key]
	s.custom_minimum_size = Vector2(240, 40)
	s.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	s.drag_ended.connect(func(_c: bool) -> void: Game.set_setting(key, s.value))
	_row(key).add_child(s)

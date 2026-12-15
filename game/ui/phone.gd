class_name Phone
extends CanvasLayer
## The optional in-game phone: journal at three depths, the live Pulse, the map, and settings. Pauses the world.

static var _concepts: Dictionary

var _root := Control.new()
var _body := VBoxContainer.new()
var _tabs := HFlowContainer.new()
var _tab := "story"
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
	_tabs.add_theme_constant_override("h_separation", 6)
	_tabs.add_theme_constant_override("v_separation", 6)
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
	for id: String in ["story", "people", "map", "journal", "notes", "pulse", "settings"]:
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
		if _open_concept in ["optimise", "regression", "reward", "prediction", "forecast"]:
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
		"prediction":
			var me: Dictionary = Game.stories.get("aarav", {})
			var reads := int(me.get("reads", 0))
			if reads < 3:
				return
			chart.bars = [["They guessed your move", 100.0 * int(me.hits) / reads, Look.MARIGOLD], ["Blind luck", 33.3, Color("8fb3d9")]]
			chart.unit = "%%  of %d" % reads
		"forecast":
			if not Game.stories.get("prakash_kaka", {}).has("off"):
				return
			var off: Dictionary = Game.stories.prakash_kaka.off
			chart.bars = []
			for k: String in off:
				chart.bars.append([k.capitalize(), float(off[k]), Look.GREEN if off[k] == off.values().min() else Color("8fb3d9")])
			chart.unit = " breads off"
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
	m.span = 215.0
	m.custom_minimum_size = Vector2(0, 560)
	m.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var hud := get_tree().get_first_node_in_group(&"hud_map") as Minimap
	if hud:
		m.markers = hud.markers.duplicate()
		m.routes = hud.routes
	for s: Array in [["station", "S"], ["maidan", "M"], ["market", "B"], ["temple", "T"], ["chai", "C"], ["quad", "V"], ["garden", "G"], ["koli_lane", "K"], ["promenade", "P"], ["cloth_lane", "Z"], ["court", "W"], ["mill_gate", "L"], ["plaza", "O"]]:
		m.markers.append({"at": Game.place(s[0]), "color": Look.CREAM, "icon": s[1]})
	_body.add_child(m)
	_text("S station   M maidan   B bhaji market   T mandir   C chai   V Vidya Nagar college   G Baug Circle   K Koliwada   P Sagar Face   Z Kapad Bazaar   W Chawl Wadi   L Girangaon mill   O Glass Compound", 16, Color(Look.CREAM, 0.7))


func _button(text: String, on_press: Callable) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size.y = 48
	b.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	b.pressed.connect(on_press)
	_body.add_child(b)
	return b


func _tab_story() -> void:
	var world := get_parent()
	var me: Dictionary = Game.lives.lives[Game.cast_id].profile
	_text(me.name, 30, Look.MARIGOLD, true)
	_text(me.occupation, 17, Color(Look.CREAM, 0.75))
	_text("Wants: %s\nBut: %s" % [me.goal, me.problem], 18)
	var arc: Dictionary = me.arc
	var saved: Dictionary = Game.stories.get(Game.cast_id, {})
	_text("%s.  %s" % [arc.title, arc.logline], 21, Look.CREAM, true)
	if arc.status != "playable":
		_text("This story is written but not playable yet. You can still live this life: walk, work, play, talk to people.", 17, Color(Look.CREAM, 0.75))
	else:
		for i in arc.chapters.size():
			var now := int(saved.get("chapter", 0))
			_text("%s   %s" % ["√" if i < now or saved.get("done", false) else ("›" if i == now else "·"), arc.chapters[i]], 18, Look.MARIGOLD if i == now and not saved.get("done", false) else Look.CREAM)
		if world.story:
			_text("Now:  %s" % Game.goal.get("text", ""), 19, Look.MARIGOLD)
			if Game.goal.get("hint", ""):
				_text("Hint: %s" % Game.goal.hint, 16, Color(Look.CREAM, 0.8))
			if not Game.goal.get("busy", false):
				_button(Words.t("aside"), func() -> void:
					toggle()
					world.story.put_aside())
		elif world.mission == null:
			_button(Words.t("start"), func() -> void:
				toggle()
				world.start_story())
	if Game.heard.size():
		_text("What people just said", 17, Color(Look.CREAM, 0.6), true)
		for line: Array in Game.heard.slice(-8):
			_text("%s:  %s" % line, 16, Color(Look.CREAM, 0.85))


func _tab_notes() -> void:
	var all := CityNotes.all()
	_button(Words.t("photo") + "  ", func() -> void:
		toggle()
		await get_tree().create_timer(0.4).timeout
		get_parent().street.snap_photo())
	if Game.notes.is_empty():
		_text("True things about the city turn up here as you find them. Stand somewhere interesting.", 20, Color(Look.CREAM, 0.7))
	for id: String in all:
		if Game.notes.has(id):
			_text(all[id].title, 21, Look.MARIGOLD, true)
			_text(all[id].text, 18)
			_text("Source: " + all[id].source, 13, Color(Look.CREAM, 0.5))
	_text("%d / %d" % [Game.notes.size(), all.size()], 16, Color(Look.CREAM, 0.5))


func _tab_people() -> void:
	var world := get_parent()
	for id: String in Game.lives.lives:
		var me: Dictionary = Game.lives.lives[id].profile
		if id == Game.cast_id:
			continue
		var warmth := float(Game.friends.get(id, 0.0))
		_text("%s   ·   %s" % [me.name, "a stranger, for now" if warmth == 0.0 else ("knows your face" if warmth < 0.35 else ("knows your chai order" if warmth < 0.75 else "family"))], 20, Look.MARIGOLD, true)
		if warmth > 0.0 or Game.lives.lives[Game.cast_id].profile.relationships.has(id):
			_text("%s. Right now: %s (%s)." % [me.occupation, Game.lives.doing(id), Game.lives.where(id)], 16, Color(Look.CREAM, 0.85))
		else:
			_text(me.occupation + ".", 16, Color(Look.CREAM, 0.85))
		if preload("res://crowd/crowd.gd").NAMES.has(id) and world.mission == null and not Game.goal.get("busy", false):
			_button("%s %s%s" % [Words.t("be"), me.name, "   ◊ %s" % me.arc.title if me.arc.status == "playable" else ""], func() -> void:
				toggle()
				world.become(id))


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
	save.pressed.connect(func() -> void: save.text = "√" if Game.save_game() else "Could not save")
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

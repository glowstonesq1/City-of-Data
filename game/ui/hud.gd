class_name Hud
extends CanvasLayer
## What you see while playing: time, weather, rupees, minimap, the current job, prompts, speech and choices.

signal chosen(index: int)

var map := Minimap.new()
var touch: TouchPad
var _root := Control.new()
var _clock := Look.label("", 22, Look.CREAM, true)
var _weather := Look.label("", 15)
var _money := Look.label("", 20, Look.INK, true)
var _prompt := Look.panel(Look.plate(Color(Look.INK, 0.82), Color(Look.CREAM, 0.6), 22, 10))
var _prompt_text := RichTextLabel.new()
var _job := Look.panel(Look.plate(Look.CREAM, Look.RED, 4, 12, 3))
var _job_title := Look.label("", 17, Look.RED, true)
var _job_detail := Look.label("", 16, Look.INK)
var _right := VBoxContainer.new()  ## the story goal, and under it whatever job is running
var _goal := Look.panel(Look.plate(Color(Look.INK, 0.80), Color(Look.MARIGOLD, 0.8), 8, 12, 2))
var _goal_who := Look.label("", 13, Look.MARIGOLD, true)
var _goal_text := Look.label("", 18, Look.CREAM, true)
var _goal_steps := Look.label("", 15, Look.CREAM)
var _goal_hint := Look.label("", 14, Color(Look.CREAM, 0.75))
var _goal_age := 0.0
var _hint_asked := false
var _district := ""
var _news := ""
var _district_age := 0.0
var _speech := Look.panel(Look.plate(Color(Look.INK, 0.86), Color(Look.MARIGOLD, 0.8), 12, 16))
var _speaker := Look.label("", 17, Look.MARIGOLD, true)
var _words := Look.label("", 21)
var _choices := VBoxContainer.new()
var _toasts := VBoxContainer.new()
var _fade := ColorRect.new()
var _caption := Look.label("", 34, Look.CREAM, true)
var _speech_left := 0.0
var _options := 0


func _ready() -> void:
	layer = 5
	_root.theme = Look.theme()
	_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_root)
	_build()
	Game.toast.connect(toast)
	Game.subtitle.connect(_say)
	Game.money_changed.connect(func(v: int) -> void: _money.text = "₹ %d" % v)
	Game.objective_changed.connect(objective)
	Game.concept_found.connect(_found)
	Game.goal_changed.connect(_show_goal)
	Game.note_found.connect(func(id: String) -> void:
		Sound.play("discover", Vector3.INF, -12.0)
		toast("%s: %s" % [Words.t("note"), CityNotes.all()[id].title], true))
	Game.pulse.happened.connect(func(kind: StringName, text: String) -> void:
		if kind in [&"rain", &"water", &"match"] and text != _news:  # the rest is in the phone, under Pulse
			_news = text
			toast(text, true))
	_money.text = "₹ %d" % Game.money
	get_viewport().size_changed.connect(_layout)
	_layout()


func _pin(c: Control, preset: Control.LayoutPreset, at: Vector2, grow := Vector2(1, 1)) -> void:
	_root.add_child(c)
	c.set_anchors_and_offsets_preset(preset)
	c.grow_horizontal = [Control.GROW_DIRECTION_BEGIN, Control.GROW_DIRECTION_BOTH, Control.GROW_DIRECTION_END][int(grow.x) + 1]
	c.grow_vertical = [Control.GROW_DIRECTION_BEGIN, Control.GROW_DIRECTION_BOTH, Control.GROW_DIRECTION_END][int(grow.y) + 1]
	c.set_meta("at", at)
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE


func _build() -> void:
	var plate := Look.panel(Look.plate(Color(Look.ENAMEL, 0.94), Look.CREAM, 10, 10, 3))
	var stack := VBoxContainer.new()
	stack.add_theme_constant_override("separation", -4)
	stack.add_child(_clock)
	stack.add_child(_weather)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 14)
	row.add_child(stack)
	var note := Look.panel(Look.plate(Look.MARIGOLD, Color.TRANSPARENT, 6, 7))
	note.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	note.add_child(_money)
	row.add_child(note)
	plate.add_child(row)
	_pin(plate, Control.PRESET_TOP_LEFT, Vector2(22, 20))
	map.custom_minimum_size = Vector2(190, 190)
	_pin(map, Control.PRESET_BOTTOM_LEFT, Vector2(22, -22), Vector2(1, -1))
	var lines := VBoxContainer.new()
	lines.add_theme_constant_override("separation", 0)
	_job_detail.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_job_detail.custom_minimum_size.x = 290
	lines.add_child(_job_title)
	lines.add_child(_job_detail)
	_job.add_child(lines)
	var ask := VBoxContainer.new()
	ask.add_theme_constant_override("separation", 1)
	for l: Label in [_goal_who, _goal_text, _goal_steps, _goal_hint]:
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.custom_minimum_size.x = 290
		ask.add_child(l)
	_goal.add_child(ask)
	_goal.mouse_filter = Control.MOUSE_FILTER_STOP  # tapping the goal asks for a hint
	_goal.gui_input.connect(func(e: InputEvent) -> void:
		if e is InputEventMouseButton and e.pressed or e is InputEventScreenTouch and e.pressed:
			_hint_asked = true)
	_right.add_theme_constant_override("separation", 8)
	_right.add_child(_goal)
	_right.add_child(_job)
	for c: Control in [_goal, _job]:
		c.size_flags_horizontal = Control.SIZE_SHRINK_END
	_pin(_right, Control.PRESET_TOP_RIGHT, Vector2(-22, 20), Vector2(-1, 1))
	_goal.visible = false
	_job.visible = false
	var way := Waypoint.new()
	_root.add_child(way)
	way.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_prompt_text.bbcode_enabled = true
	_prompt_text.fit_content = true
	_prompt_text.autowrap_mode = TextServer.AUTOWRAP_OFF
	_prompt_text.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_prompt.add_child(_prompt_text)
	_pin(_prompt, Control.PRESET_CENTER_BOTTOM, Vector2(0, -176), Vector2(0, -1))
	_prompt.visible = false
	var talk := VBoxContainer.new()
	talk.add_theme_constant_override("separation", 2)
	_words.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_words.custom_minimum_size.x = 640
	_choices.add_theme_constant_override("separation", 6)
	talk.add_child(_speaker)
	talk.add_child(_words)
	talk.add_child(_choices)
	_speech.add_child(talk)
	_pin(_speech, Control.PRESET_CENTER_BOTTOM, Vector2(0, -34), Vector2(0, -1))
	_speech.visible = false
	_toasts.add_theme_constant_override("separation", 6)
	_toasts.alignment = BoxContainer.ALIGNMENT_BEGIN
	_pin(_toasts, Control.PRESET_TOP_LEFT, Vector2(22, 112))
	_fade.color = Color(0.03, 0.025, 0.02, 0)
	_fade.set_anchors_preset(Control.PRESET_FULL_RECT)
	_fade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(_fade)
	_caption.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_pin(_caption, Control.PRESET_CENTER, Vector2.ZERO, Vector2(0, 0))
	touch = TouchPad.new()
	_root.add_child(touch)
	touch.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	touch.visible = Controls.touch_mode


## Keep clear of notches and reflow for narrow or touch screens.
func _layout() -> void:
	var view := get_viewport().get_visible_rect().size
	var safe := Rect2(Vector2.ZERO, view)
	if OS.has_feature("mobile"):
		var area := DisplayServer.get_display_safe_area()
		var window := Vector2(DisplayServer.window_get_size())
		safe = Rect2(Vector2(area.position) / window * view, Vector2(area.size) / window * view)
	var narrow := view.x < 1000.0
	var tiny := view.y < 560.0
	var side := 120.0 if tiny else (150.0 if narrow or Controls.touch_mode else 190.0)
	map.custom_minimum_size = Vector2(side, side)
	map.size = Vector2(side, side)
	_words.custom_minimum_size.x = minf(640.0, view.x * 0.62)
	for l: Label in [_job_detail, _goal_who, _goal_text, _goal_steps, _goal_hint]:
		l.custom_minimum_size.x = 190.0 if view.x < 700.0 else (220.0 if narrow else 290.0)
	for c: Control in _root.get_children():
		if not c.has_meta("at"):
			continue
		var at: Vector2 = c.get_meta("at")
		if c == map and Controls.touch_mode:  # the left thumb lives at the bottom, so the map moves up
			c.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT, Control.PRESET_MODE_MINSIZE)
			c.offset_left = -side - 22 - (view.x - safe.end.x)
			c.offset_top = 20 + safe.position.y
			c.offset_right = c.offset_left + side
			c.offset_bottom = c.offset_top + side
			continue
		if c == _right and Controls.touch_mode:
			at = Vector2(-22, side + 34) if view.x < view.y else Vector2(-side - 40, 20)
		if c == _toasts and view.x < view.y:
			at = Vector2(22, side + 34)
		if c == _speech and view.x < view.y:
			at = Vector2(0, -300)  # above the thumbs
		if c == _prompt and view.x < view.y:
			at = Vector2(0, -330)
		var inset := Vector2(safe.position.x if at.x > 0 else (-(view.x - safe.end.x) if at.x < 0 else 0.0), safe.position.y if at.y > 0 else (-(view.y - safe.end.y) if at.y < 0 else 0.0))
		var shift := at + inset
		c.offset_left = shift.x
		c.offset_right = shift.x
		c.offset_top = shift.y
		c.offset_bottom = shift.y


func _process(delta: float) -> void:
	var pulse := Game.pulse
	_clock.text = pulse.clock_text()
	var sky := "Heavy rain" if pulse.rain > 0.6 else ("Rain" if pulse.rain > 0.12 else ("Cloudy" if pulse.cloud > 0.6 else "Clear"))
	_weather.text = "Day %d  ·  %s" % [pulse.day, sky]
	_goal_age += delta
	var hint: String = Game.goal.get("hint", "")
	_goal_hint.visible = hint != "" and (_hint_asked or _goal_age > 45.0)
	if Input.is_action_just_pressed("hint"):
		_hint_asked = true
	_district_age -= delta
	if _district_age <= 0.0:
		_district_age = 1.0
		_name_district()
	if _speech_left > 0.0 and not Game.asking:
		_speech_left -= delta
		if _speech_left <= 0.0:
			_speech.visible = false


func show_prompt(target: Interactable, vehicle: Node3D) -> void:
	var text := ""
	var p := Game.player as Player
	if p.mode == Player.Mode.DRIVE:
		text = "" if p.vehicle.velocity.length() > 3.0 else _key("vehicle") + Words.t("leave")
	elif Game.asking or p.mode == Player.Mode.BUSY:
		text = ""
	elif target:
		text = _key("interact") + target.label
	elif vehicle and not p.carrying:
		text = _key("vehicle") + Words.t("drive")
	_prompt.visible = text != ""
	_prompt_text.text = text
	if touch:
		touch.context(target != null, vehicle != null or p.mode == Player.Mode.DRIVE, p.mode == Player.Mode.DRIVE)


func _key(action: String) -> String:
	var k := Controls.key_name(action)
	return "" if k == "" else "[bgcolor=#f5a524][color=#15120f][b]  %s  [/b][/color][/bgcolor]   " % k


func _show_goal(g: Dictionary) -> void:
	_goal.visible = not g.is_empty()
	if g.is_empty():
		return
	var fresh: bool = _goal_text.text != g.text
	_goal_who.text = "%s  ·  %s" % [str(g.who).to_upper(), g.title]
	_goal_text.text = g.text
	_goal_steps.text = "\n".join(g.steps.map(func(s: Array) -> String: return ("√  " if s[1] else "•  ") + s[0]))
	_goal_steps.visible = not g.steps.is_empty()
	_goal_hint.text = "Hint: " + str(g.hint)
	if fresh:
		_goal_age = 0.0
		_hint_asked = false
		_goal.modulate = Color(1.6, 1.5, 1.2)
		create_tween().tween_property(_goal, "modulate", Color.WHITE, 0.8)
		_layout.call_deferred()


## Say where we are when we cross into somewhere new.
func _name_district() -> void:
	var p := Game.player
	if p == null:
		return
	for key: String in Game.plan.districts:
		var d: Array = Game.plan.districts[key]
		for b: String in d[3]:
			var r: Array = Game.plan.blocks[b]
			if p.global_position.x > r[0] and p.global_position.x < r[2] and p.global_position.z > r[1] and p.global_position.z < r[3]:
				if key != _district:
					if _district != "" and not Game.asking:
						toast("%s  ·  %s\n%s" % [d[1], d[0], d[2]])
					_district = key
				return


func objective(title: String, detail: String) -> void:
	_job.visible = title != ""
	_job_title.text = title
	_job_detail.text = detail


func toast(text: String, quiet := false) -> void:
	var p := Look.panel(Look.plate(Color(Look.INK, 0.78), Color(Look.MARIGOLD if not quiet else Look.CREAM, 0.35), 8, 9))
	var l := Look.label(text, 16)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.custom_minimum_size.x = 300
	p.add_child(l)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_toasts.add_child(p)
	while _toasts.get_child_count() > 3:
		_toasts.get_child(0).free()
	p.modulate.a = 0.0
	var tw := p.create_tween()
	tw.tween_property(p, "modulate:a", 1.0, 0.2)
	tw.tween_interval(4.5)
	tw.tween_property(p, "modulate:a", 0.0, 0.6)
	tw.tween_callback(p.queue_free)


func _found(id: String) -> void:
	var concepts: Dictionary = Phone.concepts()
	if concepts.has(id):
		Sound.play("discover", Vector3.INF, -8.0)
		var k := Controls.key_name("phone")
		toast("%s: %s%s" % [Words.t("found"), concepts[id].title, "  (%s)" % k if k else ""])


func _say(speaker: String, text: String, seconds: float) -> void:
	if not Game.settings.subtitles and not Game.asking:
		return
	_speaker.text = speaker
	Game.remember_line(speaker, text)
	_words.text = text
	_speech.visible = true
	_speech.reset_size()
	_speech_left = seconds
	_layout()


## Ask and wait: `var pick: int = await hud.ask("Anand", "How many?", ["80", "120"])`
func ask(speaker: String, text: String, options: Array) -> int:
	Game.asking = true
	_options = options.size()
	_say(speaker, text, 9999.0)
	for c in _choices.get_children():  # the button just pressed is still busy telling us so
		_choices.remove_child(c)
		c.queue_free()
	for i in options.size():
		var b := Button.new()
		b.text = "%d   %s" % [i + 1, options[i]]
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		b.custom_minimum_size.y = 46
		b.pressed.connect(func() -> void: chosen.emit(i))
		_choices.add_child(b)
	_prompt.visible = false
	var held := Input.mouse_mode
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	(_choices.get_child(0) as Button).grab_focus()
	_layout()
	var pick: int = await chosen
	Sound.play("ui_tick")
	for c in _choices.get_children():
		c.queue_free()
	Game.asking = false
	_speech_left = 0.1
	Input.mouse_mode = held
	return pick


func _unhandled_key_input(event: InputEvent) -> void:
	if Game.asking and event.is_pressed() and event is InputEventKey:
		var n: int = event.keycode - KEY_1
		if n >= 0 and n < _options:
			chosen.emit(n)
			get_viewport().set_input_as_handled()


func busy() -> bool:
	return Game.asking


func fade(dark: bool, caption := "", seconds := 0.5) -> void:
	_caption.text = caption
	_layout()
	var tw := create_tween().set_parallel(true)
	tw.tween_property(_fade, "color:a", 0.96 if dark else 0.0, seconds)
	tw.tween_property(_caption, "modulate:a", 1.0 if dark else 0.0, seconds)
	await tw.finished


func set_shown(on: bool) -> void:
	_root.visible = on

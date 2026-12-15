extends Node3D
## Title and character choice, set in the actual street at golden hour.

const CAST := ["aarav", "ira", "ronnie", "kabir", "prakash_kaka", "sunita_tai", "aaji", "vitthal", "raju", "zoya", "chintu", "shinde"]
const BIO := {"aarav": "College student. Five minutes behind since birth.", "ira": "Codes, sketches, notices everything.", "ronnie": "Raunak to his mother. Ronnie to the street.", "kabir": "Working professional. The 8:12 owes him an apology.", "prakash_kaka": "Shopkeeper. Taught half of Dadar to drive. Regrets a quarter.", "sunita_tai": "Society secretary. Undefeated at bargaining.",
	"aaji": "Forty years in the chawl. Her knee predicts rain.", "vitthal": "Dabbawala. Four hands, no mistakes. Almost.", "raju": "Cutting chai, full news.", "zoya": "Fast bowler. State trials next month.", "chintu": "Captain, age eleven. It is his bat.", "shinde": "Traffic havaldar. The whistle is an extension of the man."}

var index := 0
var _actor: Actor
var _name := Look.label("", 44, Look.CREAM, true)
var _bio := Look.label("", 20)
var _story := Look.label("", 17, Look.MARIGOLD, true)
var _turn := 0.35
var _camera := Camera3D.new()


func _ready() -> void:
	add_child(_camera)
	_camera.fov = 38.0
	_camera.look_at_from_position(Vector3(-13.15, 1.45, 5.0 + 11.3), Vector3(-14.3, 1.22, 10.8))
	_camera.make_current()
	$Atmosphere.set_now(17.5, 0.0, 0.35, 0.0)
	$Atmosphere.add_to_group(&"atmosphere")
	Quality.apply()
	CityPaint.apply(get_tree())
	index = maxi(0, CAST.find(Game.cast_id))
	_ui()
	_show()
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE


func _ui() -> void:
	var layer := CanvasLayer.new()
	add_child(layer)
	var root := Control.new()
	root.theme = Look.theme()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	layer.add_child(root)
	var shade := TextureRect.new()  # keeps the words readable against a sunlit wall
	var ramp := GradientTexture2D.new()
	ramp.gradient = Gradient.new()
	ramp.gradient.set_color(0, Color(0.06, 0.04, 0.03, 0.80))
	ramp.gradient.set_color(1, Color(0.06, 0.04, 0.03, 0.0))
	shade.texture = ramp
	shade.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	shade.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	shade.anchor_right = 0.55
	shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(shade)
	var v_box := VBoxContainer.new()
	var side := MarginContainer.new()
	side.set_anchors_preset(Control.PRESET_LEFT_WIDE)
	side.custom_minimum_size.x = 520
	var fit := func() -> void:  # tall screens: the words sit under the person instead of beside them
		var view := get_viewport().get_visible_rect().size
		var tall := view.x < view.y
		v_box.alignment = BoxContainer.ALIGNMENT_END if tall else BoxContainer.ALIGNMENT_CENTER
		shade.anchor_right = 1.0 if tall else 0.55
		_camera.look_at_from_position(Vector3(-13.15, 1.45, 5.0 + 11.3), Vector3(-13.75, 0.25, 10.8) if tall else Vector3(-14.3, 1.22, 10.8))
		_camera.fov = 52.0 if tall else 38.0
		if v_box.has_node("Motto"):  # short screens keep the buttons and lose the poetry
			(v_box.get_node("Motto") as Control).visible = view.y > 800.0
		v_box.add_theme_constant_override("separation", 10 if view.y > 800.0 else 5)
	for m: String in ["left", "top", "bottom"]:
		side.add_theme_constant_override("margin_" + m, 48 if m == "left" else 22)
	root.add_child(side)
	var v := v_box
	v.add_theme_constant_override("separation", 10)
	side.add_child(v)
	get_tree().root.size_changed.connect(fit)
	fit.call()
	var plate := Look.panel(Look.plate(Look.ENAMEL, Look.CREAM, 16, 20, 6))
	plate.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	var words := VBoxContainer.new()
	words.add_theme_constant_override("separation", -12)
	words.add_child(Look.label("मुंबई", 62, Look.CREAM, true))
	words.add_child(Look.label("MUMBAI UNLOCKED", 30, Look.MARIGOLD, true))
	plate.add_child(words)
	v.add_child(plate)
	var motto := Look.label("The city is your playground.", 20)
	motto.name = "Motto"
	v.add_child(motto)
	var gap := Control.new()
	gap.custom_minimum_size.y = 4
	v.add_child(gap)
	v.add_child(Look.label(Words.t("who"), 18, Look.MARIGOLD, true))
	v.add_child(_name)
	_bio.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_bio.custom_minimum_size = Vector2(400, 56)
	v.add_child(_bio)
	v.add_child(_story)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	v.add_child(row)
	for b: Array in [["‹", -1], ["›", 1]]:
		var button := _button(b[0], func() -> void: _step(b[1]))
		button.custom_minimum_size = Vector2(64, 52)
		row.add_child(button)
	var looks := HBoxContainer.new()
	looks.add_theme_constant_override("separation", 8)
	v.add_child(looks)
	for choice: String in ["outfit", "skin", "hair", "height"]:
		looks.add_child(_button(Words.t(choice), func() -> void:
			Game.style[choice] = int(Game.style[choice]) + 1
			_actor.apply_style(Game.style)))
	var play := _button(Words.t("continue" if Game.has_save() else "play"), func() -> void: _go(Game.has_save()))
	play.add_theme_stylebox_override("normal", Look.plate(Look.MARIGOLD, Look.CREAM, 8, 12))
	for state: String in ["font_color", "font_focus_color", "font_hover_color", "font_pressed_color"]:
		play.add_theme_color_override(state, Look.INK)
	play.add_theme_font_size_override("font_size", 24)
	if Game.has_save():  # carrying on is the easy thing to press; starting over asks twice
		var again := _button(Words.t("new_game"), Callable())
		again.pressed.connect(func() -> void:
			if again.has_meta("sure"):
				_go(false)
			again.set_meta("sure", true)
			again.text = Words.t("sure"))
		v.add_child(play)
		v.add_child(again)
	else:
		v.add_child(play)
	var lang := HBoxContainer.new()
	lang.add_theme_constant_override("separation", 8)
	v.add_child(lang)
	for l: Array in [["English", "en"], ["हिन्दी", "hi"], ["मराठी", "mr"]]:
		lang.add_child(_button(l[0], func() -> void:
			Game.set_setting("language", l[1])
			get_tree().reload_current_scene()))
	fit.call()
	play.grab_focus.call_deferred()


func _button(text: String, on_press: Callable) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size.y = 52
	b.pressed.connect(func() -> void:
		Sound.play("ui_tick")
		if on_press.is_valid():
			on_press.call())
	return b


func _step(by: int) -> void:
	index = wrapi(index + by, 0, CAST.size())
	Game.style = {"outfit": 0, "skin": 0, "hair": 0, "height": 0}
	_show()


func _show() -> void:
	if _actor:
		_actor.queue_free()
	_actor = Actor.new()
	_actor.cast_id = CAST[index]
	add_child(_actor)
	_actor.position = Vector3(-13.75, 0.17, 12.4)
	_actor.rotation.y = _turn
	_actor.set_smile(0.45)
	_actor.play({"ronnie": &"fold_arms", "kabir": &"phone", "shinde": &"fold_arms"}.get(CAST[index], &"idle"))
	_actor.apply_style(Game.style)
	Game.cast_id = CAST[index]
	_name.text = preload("res://crowd/crowd.gd").NAMES[CAST[index]]
	_bio.text = BIO[CAST[index]]
	var arc: Dictionary = Game.lives.lives[CAST[index]].profile.arc
	_story.text = "◊  %s" % arc.title if arc.status == "playable" else "Free life. Their story comes later: %s" % arc.title


func _input(event: InputEvent) -> void:
	if event is InputEventMouseMotion and event.button_mask & MOUSE_BUTTON_MASK_LEFT or event is InputEventScreenDrag:
		_turn += event.relative.x * 0.01
		_actor.rotation.y = _turn


func _go(resume: bool) -> void:
	var at: Variant = null
	if resume:
		at = Game.load_game()
	var world: Node3D = load("res://world/world.tscn").instantiate()
	if at != null:
		world.set_meta("start", at)
	var tree := get_tree()
	tree.root.remove_child(self)  # two cities at once would wire the game to the stalls of the one being thrown away
	tree.root.add_child(world)
	tree.current_scene = world
	queue_free()

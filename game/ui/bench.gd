class_name Bench
extends CanvasLayer
## A small sheet of paper the player works on: switches on one side, the consequence on the other, changing as they touch it.
## `await bench.closed` gives back what they chose.

signal closed(choice: Dictionary)

var root := Control.new()
var sheet := Look.panel(Look.plate(Color("f3ead2"), Color("6b4a2f"), 6, 16, 3))
var body := VBoxContainer.new()
var choice := {}


func _ready() -> void:
	layer = 12
	root.theme = Look.theme()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(root)
	root.add_child(sheet)
	var scroll := ScrollContainer.new()
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	sheet.add_child(scroll)
	body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	body.add_theme_constant_override("separation", 8)
	scroll.add_child(body)
	get_viewport().size_changed.connect(_fit)
	_fit()
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE


func _fit() -> void:
	var view := get_viewport().get_visible_rect().size
	var s := Vector2(minf(view.x - 24.0, 760.0), minf(view.y - 24.0, 640.0))
	sheet.size = s
	sheet.position = (view - s) / 2.0


func text(t: String, size := 17, strong := false, color := Look.INK) -> Label:
	var l := Look.label(t, size, color, strong)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	body.add_child(l)
	return l


func button(t: String, on_press: Callable, parent: Control = null) -> Button:
	var b := Button.new()
	b.text = t
	b.custom_minimum_size = Vector2(56, 50)
	b.pressed.connect(func() -> void:
		Sound.play("ui_tick")
		on_press.call())
	(parent if parent else body).add_child(b)
	return b


func done() -> void:
	if not Controls.touch_mode:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	closed.emit(choice)
	queue_free()

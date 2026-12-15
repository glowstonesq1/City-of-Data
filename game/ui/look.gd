class_name Look
extends RefCounted
## One visual language for every screen: enamel plates, ticket stubs, marigold.

const INK := Color("15120f")
const CREAM := Color("fff4da")
const MARIGOLD := Color("f5a524")
const ENAMEL := Color("123a7a")
const RED := Color("c8201c")
const GREEN := Color("2e8b57")

static var _theme: Theme


static func bold() -> Font:
	return load("res://ui/fonts/Mukta-Bold.ttf")


static func regular() -> Font:
	return load("res://ui/fonts/Mukta-Regular.ttf")


static func plate(fill: Color, border := Color.TRANSPARENT, radius := 10, pad := 12, width := 2) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = fill
	s.set_corner_radius_all(radius)
	s.set_content_margin_all(pad)
	s.anti_aliasing_size = 0.8
	if border.a > 0.0:
		s.border_color = border
		s.set_border_width_all(width)
	return s


static func theme() -> Theme:
	if _theme:
		return _theme
	var t := Theme.new()
	t.default_font = regular()
	t.default_font_size = 18
	for kind: String in ["Label", "Button", "CheckButton", "OptionButton", "RichTextLabel"]:
		t.set_color("font_color", kind, CREAM)
	t.set_font("font", "Button", bold())
	t.set_font("bold_font", "RichTextLabel", bold())
	t.set_font("normal_font", "RichTextLabel", regular())
	t.set_color("default_color", "RichTextLabel", CREAM)
	for state: Array in [["normal", plate(Color(ENAMEL, 0.92), Color(CREAM, 0.55), 8, 10)], ["hover", plate(Color(ENAMEL.lightened(0.12), 0.97), CREAM, 8, 10)], ["pressed", plate(MARIGOLD, CREAM, 8, 10)], ["focus", plate(Color.TRANSPARENT, MARIGOLD, 8, 10, 3)], ["disabled", plate(Color(INK, 0.5), Color(CREAM, 0.2), 8, 10)]]:
		for kind: String in ["Button", "OptionButton"]:
			t.set_stylebox(state[0], kind, state[1])
	t.set_color("font_pressed_color", "Button", INK)
	t.set_color("font_hover_color", "Button", Color.WHITE)
	var rail := plate(Color(CREAM, 0.22), Color.TRANSPARENT, 4, 0)
	rail.content_margin_top = 4
	rail.content_margin_bottom = 4
	t.set_stylebox("slider", "HSlider", rail)
	t.set_stylebox("grabber_area", "HSlider", plate(MARIGOLD, Color.TRANSPARENT, 4, 0))
	t.set_stylebox("grabber_area_highlight", "HSlider", plate(MARIGOLD, Color.TRANSPARENT, 4, 0))
	t.set_stylebox("panel", "PopupMenu", plate(INK, CREAM, 8, 8))
	_theme = t
	return t


static func label(text: String, size := 18, color := CREAM, strong := false) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	if strong:
		l.add_theme_font_override("font", bold())
	return l


static func panel(style: StyleBox) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", style)
	return p

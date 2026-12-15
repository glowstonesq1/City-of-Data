class_name TouchPad
extends Control
## Left thumb: floating joystick. Right side: drag to look. Buttons sized for thumbs, at least 64 px.

const BUTTONS := [["jump", Vector2(-86, -96), 44.0], ["sprint", Vector2(-190, -78), 38.0], ["interact", Vector2(-104, -206), 46.0], ["vehicle", Vector2(-210, -184), 40.0], ["phone", Vector2(-50, -306), 32.0], ["horn", Vector2(-190, -78), 38.0]]
const ICONS := {"jump": "jump", "sprint": "run", "interact": "use", "vehicle": "drive", "phone": "phone", "horn": "horn"}

var _stick_id := -1
var _origin := Vector2.ZERO
var _at := Vector2.ZERO
var _look_id := -1
var playing := false:  ## a sport is on, so the action buttons stay up
	set(on):
		playing = on
		_show.interact = on
		queue_redraw()
var _pressed := {}  ## touch index -> action
var _show := {"interact": false, "vehicle": false, "horn": false, "sprint": true, "jump": true, "phone": true}


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	resized.connect(queue_redraw)
	mouse_filter = Control.MOUSE_FILTER_IGNORE


func context(use: bool, vehicle: bool, driving: bool) -> void:
	_show.interact = use or playing
	_show.vehicle = vehicle
	_show.horn = driving
	_show.sprint = not driving
	queue_redraw()


func _spot(i: int) -> Vector2:
	return size + BUTTONS[i][1]


func _input(event: InputEvent) -> void:
	if not visible or not is_visible_in_tree() or get_tree().paused:
		return
	if event is InputEventScreenTouch:
		if event.pressed:
			for i in BUTTONS.size():
				if _show[BUTTONS[i][0]] and event.position.distance_to(_spot(i)) < BUTTONS[i][2] + 8.0:
					_pressed[event.index] = BUTTONS[i][0]
					Controls.tap(BUTTONS[i][0], true)
					queue_redraw()
					return
			if event.position.x < size.x * 0.42 and _stick_id < 0 and event.position.y > size.y * 0.3:
				_stick_id = event.index
				_origin = event.position
				_at = event.position
			elif event.position.x >= size.x * 0.42 and _look_id < 0:
				_look_id = event.index
		else:
			if _pressed.has(event.index):
				Controls.tap(_pressed[event.index], false)
				_pressed.erase(event.index)
			if event.index == _stick_id:
				_stick_id = -1
				Controls.stick = Vector2.ZERO
			if event.index == _look_id:
				_look_id = -1
		queue_redraw()
	elif event is InputEventScreenDrag:
		if event.index == _stick_id:
			_at = event.position
			var v := (_at - _origin) / 74.0
			Controls.stick = v.limit_length(1.0) if v.length() > 0.12 else Vector2.ZERO
			queue_redraw()
		elif event.index == _look_id:
			Controls.look += event.relative * 1.6


func _draw() -> void:
	var base := _origin if _stick_id >= 0 else Vector2(132, size.y - 132)
	draw_circle(base, 74, Color(Look.INK, 0.28), true, -1, true)
	draw_arc(base, 74, 0, TAU, 56, Color(Look.CREAM, 0.55), 2.5, true)
	draw_circle(base + ((_at - _origin).limit_length(62) if _stick_id >= 0 else Vector2.ZERO), 31, Color(Look.CREAM, 0.8 if _stick_id >= 0 else 0.45), true, -1, true)
	for i in BUTTONS.size():
		var action: String = BUTTONS[i][0]
		if not _show[action]:
			continue
		var down: bool = action in _pressed.values()
		var r: float = BUTTONS[i][2]
		draw_circle(_spot(i), r, Color(Look.MARIGOLD if down or action in ["interact", "vehicle"] else Look.ENAMEL, 0.9 if down else 0.72), true, -1, true)
		draw_arc(_spot(i), r, 0, TAU, 48, Look.CREAM, 2.5, true)
		var text := Words.t(ICONS[action])
		var w := Look.bold().get_string_size(text, HORIZONTAL_ALIGNMENT_CENTER, -1, 16).x
		draw_string(Look.bold(), _spot(i) + Vector2(-w / 2, 6), text, HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Look.INK if action in ["interact", "vehicle"] or down else Look.CREAM)

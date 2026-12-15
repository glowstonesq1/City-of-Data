extends Node
## Autoload "Controls". Defines every action once, for keyboard, mouse and gamepad, and lets the player rebind keys.
## Touch writes into `stick` and `look`; gameplay never asks which device is in use.

const ACTIONS := {  # name: [key, gamepad button or -1]
	"forward": [KEY_W, -1], "back": [KEY_S, -1], "left": [KEY_A, -1], "right": [KEY_D, -1],
	"sprint": [KEY_SHIFT, JOY_BUTTON_LEFT_STICK], "jump": [KEY_SPACE, JOY_BUTTON_A], "interact": [KEY_E, JOY_BUTTON_X], "vehicle": [KEY_F, JOY_BUTTON_Y],
	"phone": [KEY_TAB, JOY_BUTTON_BACK], "horn": [KEY_H, JOY_BUTTON_RIGHT_SHOULDER], "camera": [KEY_C, JOY_BUTTON_RIGHT_STICK], "kick": [KEY_Q, JOY_BUTTON_B], "pause": [KEY_ESCAPE, JOY_BUTTON_START], "hint": [KEY_G, JOY_BUTTON_DPAD_UP], "photo": [KEY_P, JOY_BUTTON_DPAD_DOWN],
}

var stick := Vector2.ZERO  ## touch joystick, -1..1
var look := Vector2.ZERO  ## accumulated touch look, pixels
var touch_held := {}  ## action -> bool
var touch_mode := false


func _enter_tree() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	for action: String in ACTIONS:
		if not InputMap.has_action(action):
			InputMap.add_action(action, 0.3)
		var key := InputEventKey.new()
		key.physical_keycode = ACTIONS[action][0]
		InputMap.action_add_event(action, key)
		if ACTIONS[action][1] >= 0:
			var pad := InputEventJoypadButton.new()
			pad.button_index = ACTIONS[action][1]
			InputMap.action_add_event(action, pad)
	touch_mode = DisplayServer.is_touchscreen_available() or "--touch" in OS.get_cmdline_user_args()


func rebind(action: String, event: InputEventKey) -> void:
	for old in InputMap.action_get_events(action):
		if old is InputEventKey:
			InputMap.action_erase_event(action, old)
	var key := InputEventKey.new()
	key.physical_keycode = event.physical_keycode
	InputMap.action_add_event(action, key)


func key_name(action: String) -> String:
	if touch_mode:
		return ""
	for e in InputMap.action_get_events(action):
		if e is InputEventKey:
			return OS.get_keycode_string(DisplayServer.keyboard_get_keycode_from_physical(e.physical_keycode)) if DisplayServer.get_name() not in ["headless", "web"] else OS.get_keycode_string(e.physical_keycode)
	return "?"


func move() -> Vector2:
	var v := Input.get_vector("left", "right", "forward", "back")
	for pad in Input.get_connected_joypads():
		var s := Vector2(Input.get_joy_axis(pad, JOY_AXIS_LEFT_X), Input.get_joy_axis(pad, JOY_AXIS_LEFT_Y))
		if s.length() > 0.18:
			v += s
	return (v + stick).limit_length(1.0)


func take_look(delta: float) -> Vector2:
	var out := look
	look = Vector2.ZERO
	for pad in Input.get_connected_joypads():
		var s := Vector2(Input.get_joy_axis(pad, JOY_AXIS_RIGHT_X), Input.get_joy_axis(pad, JOY_AXIS_RIGHT_Y))
		if s.length() > 0.15:
			out += s * s.length() * 900.0 * delta
	return out


func held(action: String) -> bool:
	return Input.is_action_pressed(action) or touch_held.get(action, false)


## Touch buttons raise real input events, so "just pressed" logic works unchanged.
func tap(action: String, down: bool) -> void:
	touch_held[action] = down
	var e := InputEventAction.new()
	e.action = action
	e.pressed = down
	Input.parse_input_event(e)

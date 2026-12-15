extends Node
## Autoload "Game". The session: the Pulse, the player's progress, settings and saving. No rendering.

signal toast(text: String)
signal subtitle(speaker: String, text: String, seconds: float)
signal money_changed(amount: int)
signal concept_found(id: String)
signal objective_changed(title: String, detail: String)
signal settings_changed

const SAVE_PATH := "user://save.json"
const SETTINGS_PATH := "user://settings.json"
const SAVE_VERSION := 1

var pulse := PulseSim.new()
var plan: Dictionary
var planner: RoutePlanner
var learner := SignalLearner.new()
var demand := DemandModel.new()

var player: Node3D  ## set by the player scene
var traffic: Node3D
var time_running := true
var minutes_per_second := 1.0

var cast_id := "aarav"
var style := {"outfit": 0, "skin": 0, "hair": 0, "height": 0}
var money := 240
var concepts := {}  ## id -> depth last read
var missions := {}  ## id -> best result
var friends := {}  ## cast id -> warmth 0..1
var found := {}  ## collectibles
var settings := {
	"quality": "auto", "language": "en", "subtitles": true, "text_scale": 1.0, "camera_motion": 1.0, "sensitivity": 1.0, "invert_y": false, "master": 0.9, "ambience": 0.8, "effects": 0.9, "music": 0.5, "depth": "everyday",
}


func _enter_tree() -> void:
	plan = JSON.parse_string(FileAccess.get_file_as_string("res://world/city_layout.json"))
	planner = RoutePlanner.new(plan)
	_read_settings()
	_practise_history()
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--playtest="):
			var tester: Node = load("res://dev/play_test.gd").new()
			tester.dir = arg.trim_prefix("--playtest=")
			add_child(tester)
		elif arg.begins_with("--uitest="):
			var tester: Node = load("res://dev/ui_test.gd").new()
			tester.dir = arg.trim_prefix("--uitest=")
			add_child(tester)
		elif arg.begins_with("--missions="):
			var tester: Node = load("res://dev/mission_test.gd").new()
			tester.dir = arg.trim_prefix("--missions=")
			add_child(tester)


## The stall has been trading for weeks before we arrive, so there is something to learn from.
func _practise_history() -> void:
	var past := PulseSim.new(1974)
	past.shops.vadapav.capacity = 2000.0
	for d in 28:
		past.shops.vadapav.stock = 2000.0
		past.advance(1440)
	pulse.shops.vadapav.history.assign(past.shops.vadapav.history)


func _process(delta: float) -> void:
	if time_running:
		if traffic:
			pulse.congestion = lerpf(pulse.congestion, traffic.sim.congestion(), minf(1.0, delta * 0.3))
		pulse.advance(delta * minutes_per_second)


func spot(id: String) -> Vector3:
	var s: Array = plan.spots[id]
	return Vector3(s[0], s[1], s[2])


func earn(amount: int, why := "") -> void:
	money = maxi(0, money + amount)
	money_changed.emit(money)
	if why:
		toast.emit("%s  ₹%+d" % [why, amount])


func discover(id: String) -> void:
	if not concepts.has(id):
		concepts[id] = ""
		concept_found.emit(id)


func warm(id: String, amount: float) -> void:
	friends[id] = clampf(float(friends.get(id, 0.0)) + amount, 0.0, 1.0)


func say(speaker: String, text: String, seconds := 0.0) -> void:
	subtitle.emit(speaker, text, seconds if seconds > 0.0 else 1.6 + text.length() * 0.055)


# ---------------------------------------------------------------- saving


func save_game() -> bool:
	var at := player.global_position if player else spot("home")
	var data := {"version": SAVE_VERSION, "pulse": pulse.to_dict(), "learner": learner.to_dict(), "cast": cast_id, "style": style, "money": money, "concepts": concepts, "missions": missions,
		"friends": friends, "found": found, "position": [at.x, at.y, at.z]}
	var tmp := SAVE_PATH + ".tmp"  # write beside, then swap, so a crash cannot leave half a save
	var f := FileAccess.open(tmp, FileAccess.WRITE)
	if f == null:
		return false
	f.store_string(JSON.stringify(data))
	f.close()
	return DirAccess.rename_absolute(tmp, SAVE_PATH) == OK


func has_save() -> bool:
	return FileAccess.file_exists(SAVE_PATH)


## Returns the saved position, or null. A damaged file is ignored rather than trusted.
func load_game() -> Variant:
	if not has_save():
		return null
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(SAVE_PATH))
	if not data is Dictionary or int(data.get("version", 0)) != SAVE_VERSION:
		return null
	if data.get("pulse") is Dictionary:
		pulse.from_dict(data.pulse)
	if data.get("learner") is Dictionary:
		learner.from_dict(data.learner)
	if ResourceLoader.exists("res://characters/%s/%s.glb" % [str(data.get("cast", "")).validate_filename(), str(data.get("cast", "")).validate_filename()]):
		cast_id = data.cast
	if data.get("style") is Dictionary:
		for key: String in style:
			style[key] = int(data.style.get(key, 0))
	money = maxi(0, int(data.get("money", money)))
	for key: String in ["concepts", "missions", "friends", "found"]:
		if data.get(key) is Dictionary:
			set(key, data[key])
	money_changed.emit(money)
	var p: Variant = data.get("position")
	if p is Array and p.size() == 3:
		var at := Vector3(p[0], p[1], p[2])
		if at.is_finite() and absf(at.x) < 130 and absf(at.z) < 130:
			return at
	return null


func set_setting(key: String, value: Variant) -> void:
	settings[key] = value
	var f := FileAccess.open(SETTINGS_PATH, FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify(settings))
	settings_changed.emit()


func _read_settings() -> void:
	if not FileAccess.file_exists(SETTINGS_PATH):
		return
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(SETTINGS_PATH))
	if data is Dictionary:
		for key: String in settings:
			if data.has(key) and typeof(data[key]) == typeof(settings[key]):
				settings[key] = data[key]

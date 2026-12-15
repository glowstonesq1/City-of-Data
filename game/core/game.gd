extends Node
## Autoload "Game". The session: the Pulse, the player's progress, settings and saving. No rendering.

signal toast(text: String)
signal subtitle(speaker: String, text: String, seconds: float)
signal money_changed(amount: int)
signal concept_found(id: String)
signal objective_changed(title: String, detail: String)
signal goal_changed(goal: Dictionary)  ## who, text, steps, at, hint. Empty when nothing is asked of you
signal note_found(id: String)
signal settings_changed

const SETTINGS_PATH := "user://settings.json"
const SAVE_VERSION := 1

var save_path := "user://save.json"  ## automated runs switch to their own file, never the player's
var pulse := PulseSim.new()
var plan: Dictionary
var planner: RoutePlanner
var learner := SignalLearner.new()
var demand := DemandModel.new()
var city := WorldState.new()  ## what has happened; shared by every story
var lives: LivesSim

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
var stories := {}  ## cast id -> {chapter, done, and whatever the story remembers}
var notes := {}  ## city notes found
var styles := {}  ## cast id -> style, so everyone keeps their own clothes
var goal := {}
var heard: Array[Array] = []  ## the last things anyone said, newest last
var _total := 0.0
var _water_shown := 0.0
var settings := {
	"quality": "auto", "language": "en", "subtitles": true, "text_scale": 1.0, "camera_motion": 1.0, "sensitivity": 1.0, "invert_y": false, "master": 0.6, "ambience": 0.45, "effects": 0.9, "music": 0.5, "depth": "everyday",
}


func _enter_tree() -> void:
	plan = JSON.parse_string(FileAccess.get_file_as_string("res://world/city_layout.json"))
	planner = RoutePlanner.new(plan)
	lives = LivesSim.new(plan, planner, pulse, city)
	_read_settings()
	_practise_history()
	city.changed.connect(func(_flag: String) -> void: city.apply_to(pulse))
	for arg in OS.get_cmdline_user_args():
		if arg.get_slice("=", 0) in ["--playtest", "--uitest", "--missions", "--stories"]:
			save_path = "user://automated_test_save.json"
		if arg.begins_with("--playtest="):
			var tester: Node = load("res://dev/play_test.gd").new()
			tester.dir = arg.trim_prefix("--playtest=")
			add_child(tester)
		elif arg.begins_with("--uitest="):
			var tester: Node = load("res://dev/ui_test.gd").new()
			tester.dir = arg.trim_prefix("--uitest=")
			add_child(tester)
		elif arg.begins_with("--stories="):
			var tester: Node = load("res://dev/story_test.gd").new()
			tester.dir = arg.trim_prefix("--stories=")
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
			traffic.sim.flood = pulse.water
		pulse.advance(delta * minutes_per_second)
	city.day = pulse.day
	var total := pulse.day * 1440.0 + pulse.minute
	if absf(total - _total) > 30.0:
		lives.settle()  # time was skipped, so nobody should be seen hurrying through the gap
	else:
		lives.advance(total - _total, player.global_position if player else Vector3.INF)
	_total = total
	if absf(pulse.water - _water_shown) > 0.05:
		_water_shown = pulse.water
		planner.set_water(Vector3(plan.flood[0], plan.flood[1], plan.flood[2]), pulse.water)


## Move the clock on to this minute of the day, tomorrow if it has already passed.
func skip_to(minute: float) -> void:
	pulse.advance(fposmod(minute - pulse.minute, PulseSim.DAY))


func place(id: String) -> Vector3:
	return lives.spot(id)


func set_goal(next: Dictionary) -> void:
	goal = next
	goal_changed.emit(goal)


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


func note(id: String) -> void:
	if not notes.has(id):
		notes[id] = pulse.day
		note_found.emit(id)


func remember_line(speaker: String, text: String) -> void:
	heard.append([speaker, text])
	if heard.size() > 30:
		heard.pop_front()


func say(speaker: String, text: String, seconds := 0.0) -> void:
	subtitle.emit(speaker, text, seconds if seconds > 0.0 else 1.6 + text.length() * 0.055)


# ---------------------------------------------------------------- saving


func save_game() -> bool:
	var at := player.global_position if player else spot("home")
	var data := {"version": SAVE_VERSION, "pulse": pulse.to_dict(), "learner": learner.to_dict(), "cast": cast_id, "style": style, "money": money, "concepts": concepts, "missions": missions,
		"friends": friends, "found": found, "stories": stories, "notes": notes, "styles": styles, "city": city.to_dict(), "lives": lives.to_dict(), "position": [at.x, at.y, at.z]}
	var tmp := save_path + ".tmp"  # write beside, then swap, so a crash cannot leave half a save
	var f := FileAccess.open(tmp, FileAccess.WRITE)
	if f == null:
		return false
	f.store_string(JSON.stringify(data))
	f.close()
	return DirAccess.rename_absolute(tmp, save_path) == OK


func has_save() -> bool:
	return FileAccess.file_exists(save_path)


## Returns the saved position, or null. A damaged file is ignored rather than trusted.
func load_game() -> Variant:
	if not has_save():
		return null
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(save_path))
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
	for key: String in ["concepts", "missions", "friends", "found", "stories", "notes", "styles"]:
		if data.get(key) is Dictionary:
			set(key, data[key])
	if data.get("city") is Dictionary:
		city.from_dict(data.city)
	city.apply_to(pulse)
	lives.from_dict(data.lives if data.get("lives") is Dictionary else {})
	_total = pulse.day * 1440.0 + pulse.minute
	money_changed.emit(money)
	var p: Variant = data.get("position")
	if p is Array and p.size() == 3:
		var at := Vector3(p[0], p[1], p[2])
		if at.is_finite() and at.x > -246 and at.x < 130 and absf(at.z) < 232:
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

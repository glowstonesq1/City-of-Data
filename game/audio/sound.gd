extends Node
## Autoload "Sound". Buses, one-shots, engines, and an ambience bed that listens to where you are and what the Pulse says.

const PITCH_WANDER := 0.06
var _streams := {}
var _beds := {}
var _crow := 6.0
var _step := 0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	for bus: String in ["Ambience", "Effects", "Music"]:
		if AudioServer.get_bus_index(bus) < 0:
			AudioServer.add_bus()
			AudioServer.set_bus_name(AudioServer.bus_count - 1, bus)
			AudioServer.set_bus_send(AudioServer.bus_count - 1, "Master")
	Game.settings_changed.connect(_volumes)
	_volumes()
	for bed: String in ["crowd", "rain", "wind", "train", "sizzle", "theme"]:
		var p := AudioStreamPlayer.new()
		p.stream = looped(bed)
		p.bus = "Music" if bed == "theme" else "Ambience"
		p.volume_db = -60.0
		add_child(p)
		_beds[bed] = p
	if DisplayServer.get_name() != "headless":
		for p: AudioStreamPlayer in _beds.values():
			p.play()
	add_to_group(&"thunder_listeners")


func _volumes() -> void:
	for pair: Array in [["Master", "master"], ["Ambience", "ambience"], ["Effects", "effects"], ["Music", "music"]]:
		AudioServer.set_bus_volume_db(AudioServer.get_bus_index(pair[0]), linear_to_db(maxf(0.0001, float(Game.settings[pair[1]]))))


func stream(id: String) -> AudioStream:
	if not _streams.has(id):
		_streams[id] = load("res://audio/%s.wav" % id)
	return _streams[id]


func looped(id: String) -> AudioStream:
	var s: AudioStreamWAV = stream(id).duplicate()
	s.loop_mode = AudioStreamWAV.LOOP_FORWARD
	s.loop_end = int(s.get_length() * s.mix_rate)
	return s


func play(id: String, at := Vector3.INF, volume := 0.0, pitch := 1.0) -> void:
	if DisplayServer.get_name() == "headless":
		return
	if at == Vector3.INF:
		var flat := AudioStreamPlayer.new()
		flat.stream = stream(id)
		flat.bus = "Effects"
		flat.volume_db = volume
		flat.pitch_scale = pitch
		flat.finished.connect(flat.queue_free)
		add_child(flat)
		flat.play()
		return
	var p := AudioStreamPlayer3D.new()
	p.stream = stream(id)
	p.bus = "Effects"
	p.volume_db = volume
	p.unit_size = 7.0
	p.max_distance = 90.0
	p.pitch_scale = pitch * randf_range(1.0 - PITCH_WANDER, 1.0 + PITCH_WANDER)
	p.finished.connect(p.queue_free)
	add_child(p)
	p.global_position = at
	p.play()


func engine(owner_node: Node3D, kind: String) -> AudioStreamPlayer3D:
	var id: String = {"auto": "engine_auto", "scooter": "engine_bike", "motorbike": "engine_bike", "bus": "engine_bus", "bicycle": "engine_bicycle"}.get(kind, "engine_car")
	var p := AudioStreamPlayer3D.new()
	p.stream = looped(id)
	p.bus = "Effects"
	p.volume_db = -80.0
	p.unit_size = 5.0
	owner_node.add_child(p)
	if DisplayServer.get_name() != "headless":
		p.play()
	return p


func footstep(at: Vector3) -> void:
	_step = (_step + 1) % 4
	play(("splash_%d" if Game.pulse.rain > 0.2 else "step_%d") % _step, at, -13.0)


func thunder(delay: float) -> void:
	await get_tree().create_timer(delay).timeout
	play("thunder", Vector3.INF, -5.0, randf_range(0.8, 1.1))


func _process(delta: float) -> void:
	var p := Game.player
	var pulse := Game.pulse
	if p == null:
		_bed("theme", -8.0, delta)
		return
	var at := p.global_position
	var awake := clampf(sin((pulse.hour() - 5.0) / 18.0 * PI), 0.12, 1.0)
	var busy := maxf(exp(-at.distance_to(Vector3(46, 0, 35)) / 24.0), maxf(exp(-at.distance_to(Vector3(93, 0, 0)) / 22.0) * (0.5 + pulse.surge * 0.5), 0.30))
	_bed("crowd", linear_to_db(clampf(busy * awake * (1.0 - 0.35 * pulse.rain), 0.02, 1.0)) - 9.0, delta)
	_bed("rain", linear_to_db(maxf(0.001, pulse.rain)) - 5.0, delta)
	_bed("wind", -30.0 + 10.0 * pulse.rain, delta)
	_bed("sizzle", linear_to_db(clampf(1.0 - at.distance_to(Vector3(10.2, 0, -6.6)) / 11.0, 0.001, 1.0)) - 14.0, delta)
	_bed("theme", -20.0, delta)
	_crow -= delta
	if _crow < 0.0:
		_crow = randf_range(6.0, 19.0)
		if pulse.hour() > 5.4 and pulse.hour() < 19.0 and pulse.rain < 0.5:
			var where := at + Vector3(randf_range(-22, 22), 9, randf_range(-22, 22))
			play(["crow", "crow", "koel", "cooker"][randi() % 4], where, -7.0)


func _bed(id: String, goal: float, delta: float) -> void:
	var p: AudioStreamPlayer = _beds[id]
	p.volume_db = move_toward(p.volume_db, clampf(goal, -60.0, 6.0), delta * 18.0)


## Railway sound follows the visible train.
func rail(near: float, delta: float) -> void:
	_bed("train", linear_to_db(clampf(near, 0.0005, 1.0)) - 3.0, delta)

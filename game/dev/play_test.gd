extends Node
## Drives the real game with real input events and photographs it. Autostarted by `-- --playtest=/abs/dir`.

var dir := ""
var world: Node3D


func _ready() -> void:
	_run.call_deferred()


func shot(label: String) -> void:
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png("%s/play_%s.png" % [dir, label])
	print("SHOT ", label, " fps ", Engine.get_frames_per_second(), " at ", Game.player.global_position.snapped(Vector3.ONE * 0.1) if Game.player else "")


func wait(s: float) -> void:
	await get_tree().create_timer(s).timeout


func key(code: Key, down: bool) -> void:
	var e := InputEventKey.new()
	e.physical_keycode = code
	e.keycode = code
	e.pressed = down
	Input.parse_input_event(e)


func tap(code: Key) -> void:
	key(code, true)
	await wait(0.08)
	key(code, false)
	await wait(0.08)


func _run() -> void:
	DirAccess.make_dir_recursive_absolute(dir)
	await wait(2.5)
	await shot("title")
	get_tree().current_scene._go(false)
	await wait(4.0)
	world = get_tree().current_scene
	var p := Game.player as Player
	await shot("start")
	var from := p.global_position
	p.rig.yaw = -0.6
	key(KEY_W, true)
	await wait(1.6)
	await shot("walk")
	key(KEY_SHIFT, true)
	await wait(1.2)
	await shot("sprint")
	await tap(KEY_SPACE)
	await wait(0.25)
	await shot("jump")
	key(KEY_SHIFT, false)
	key(KEY_W, false)
	await wait(0.8)
	print("CHECK moved ", p.global_position.distance_to(from) > 5.0, " grounded ", p.is_on_floor(), " height ", p.global_position.y)
	p.global_position = Vector3(-13.2, 0.3, 4.4 + 0.9)
	p.rig.yaw = PI
	await wait(1.0)
	await shot("chai_stall")
	p.global_position = Vector3(84.2, 0.3, 12.6)
	p.rig.yaw = 0.4
	await wait(0.8)
	await tap(KEY_F)
	await wait(0.6)
	print("CHECK driving ", p.mode == Player.Mode.DRIVE)
	key(KEY_W, true)
	await wait(2.6)
	await shot("drive")
	key(KEY_W, false)
	key(KEY_S, true)
	await wait(1.6)
	key(KEY_S, false)
	await wait(0.4)
	await tap(KEY_F)
	await wait(0.5)
	print("CHECK left vehicle ", p.mode == Player.Mode.WALK)
	p.global_position = Vector3(-30, 0.4, 24)
	p.rig.yaw = -2.6 + PI
	await wait(1.0)
	await shot("maidan")
	p.global_position = Vector3(40, 0.4, 27.6)
	p.rig.yaw = PI + 0.5
	await wait(1.5)
	await shot("market")
	await tap(KEY_TAB)
	await wait(0.6)
	Game.discover("cause")
	await shot("phone")
	await tap(KEY_TAB)
	p.global_position = Vector3(3.6, 0.4, 24)
	p.rig.yaw = 0.0
	Game.pulse.weather_locked = true
	Game.pulse.minute = 1235.0
	Game.pulse.rain = 0.9
	Game.pulse.cloud = 1.0
	world.air.set_now(20.6, 0.9, 1.0, 1.0)
	await wait(3.0)
	await shot("night_rain")
	get_tree().quit()

extends Node
## Photographs the interface at phone, tablet and desktop shapes, in all three languages, and drives the touch controls.
## godot --path game -- --touch --uitest=/abs/dir

var dir := ""


func _ready() -> void:
	_run.call_deferred()


func wait(s: float) -> void:
	await get_tree().create_timer(s, true).timeout


func shot(label: String) -> void:
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png("%s/ui_%s.png" % [dir, label])


func finger(index: int, at: Vector2, down: bool) -> void:
	var e := InputEventScreenTouch.new()
	e.index = index
	e.position = get_viewport().get_screen_transform() * at
	e.pressed = down
	Input.parse_input_event(e)


func slide(index: int, at: Vector2, by: Vector2) -> void:
	var e := InputEventScreenDrag.new()
	e.index = index
	e.position = get_viewport().get_screen_transform() * at
	e.relative = by
	Input.parse_input_event(e)


func _run() -> void:
	DirAccess.make_dir_recursive_absolute(dir)
	await wait(2.0)
	var win := get_window()
	var language: String = Game.settings.language
	Game.style = {"outfit": 3, "skin": 4, "hair": 2, "height": 4}
	for lang: String in ["hi", "mr"]:
		Game.settings.language = lang
		get_tree().reload_current_scene()
		await wait(1.6)
		await shot("title_" + lang)
	Game.settings.language = language
	get_tree().current_scene._go(false)
	await wait(2.5)
	var p := Game.player as Player
	for s: Array in [["phone", Vector2i(1560, 720)], ["tablet", Vector2i(1280, 960)]]:
		win.size = s[1]
		await wait(0.8)
		await shot(s[0])
	p.global_position = Vector3(-20, 0.3, 20)
	await wait(0.3)
	var size := get_viewport().get_visible_rect().size
	var from := p.global_position
	var yaw := p.rig.yaw
	var base := Vector2(150, size.y - 150)
	finger(0, base, true)
	await wait(0.05)
	slide(0, base + Vector2(0, -74), Vector2(0, -74))
	finger(1, size * Vector2(0.6, 0.4), true)  # second thumb at the same time
	for i in 20:
		slide(1, size * Vector2(0.6, 0.4) + Vector2(i * 6, 0), Vector2(6, 0))
		await get_tree().process_frame
	await wait(0.8)
	await shot("touch_moving")
	var pad: TouchPad = get_tree().current_scene.hud.touch
	print("CHECK touch moves the player ", p.global_position.distance_to(from) > 1.5, ", turns the camera ", absf(angle_difference(p.rig.yaw, yaw)) > 0.2)
	finger(2, pad.size + TouchPad.BUTTONS[0][1], true)
	await wait(0.15)
	print("CHECK jump button works with both thumbs down ", p.velocity.y > 1.0)
	for i in 3:
		finger(i, base, false)
	await wait(0.4)
	print("CHECK lifting the thumb stops ", Controls.stick == Vector2.ZERO)
	get_tree().current_scene.hud.ask("Anand", "Every morning the same headache. Make too little, people walk away. Make too much, I eat vada for dinner.", ["Deal. Where are the trays?", "How do you decide now?", "Not today."])
	await wait(0.6)
	await shot("tablet_choice")
	win.size = Vector2i(1560, 720)
	await wait(0.6)
	await shot("phone_choice")
	get_tree().quit()

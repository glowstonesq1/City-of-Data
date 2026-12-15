extends Node
## Photographs the interface at phone, tablet and desktop shapes, in all three languages, and drives the touch controls.
## godot --path game -- --touch --uitest=/abs/dir

const SHAPES := [["phone", Vector2i(1560, 720)], ["phone_portrait", Vector2i(720, 1560)], ["tablet", Vector2i(1280, 960)], ["tablet_portrait", Vector2i(960, 1280)]]

var dir := ""


func _inside(c: Control, what: String) -> void:
	var view := get_viewport().get_visible_rect()
	var r := c.get_global_rect()
	print("CHECK %s fits the screen %s%s" % [what, view.grow(1.0).encloses(r), "" if view.grow(1.0).encloses(r) else "  %s in %s" % [r, view.size]])


## Nothing in the HUD may cover anything else, or a thumb button.
func _overlaps(hud: Hud, what: String) -> void:
	var parts := {"clock": hud._clock.get_parent().get_parent().get_parent(), "map": hud.map, "goal": hud._right, "news": hud._toasts, "speech": hud._speech}
	var bad := []
	for a: String in parts:
		_inside(parts[a], "%s %s" % [what, a])
		for b: String in parts:
			if a < b and parts[a].is_visible_in_tree() and parts[b].is_visible_in_tree() and parts[a].get_global_rect().grow(-2.0).intersects(parts[b].get_global_rect().grow(-2.0)):
				bad.append(a + " over " + b)
		for i in TouchPad.BUTTONS.size():
			var r: float = TouchPad.BUTTONS[i][2]
			if hud.touch.visible and TouchPad.BUTTONS[i][0] != "horn" and parts[a].is_visible_in_tree() and parts[a].get_global_rect().intersects(Rect2(hud.touch._spot(i) - Vector2(r, r), Vector2(r, r) * 2.0)):
				bad.append("%s over button %s" % [a, TouchPad.BUTTONS[i][0]])
	print("CHECK %s nothing overlaps %s %s" % [what, bad.is_empty(), bad if bad.size() else ""])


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
	for s: Array in SHAPES:
		win.size = s[1]
		get_tree().reload_current_scene()
		await wait(1.6)
		var view := get_viewport().get_visible_rect()
		var out := get_tree().current_scene.find_children("*", "Button", true, false).filter(func(b: Button) -> bool: return not view.grow(1.0).encloses(b.get_global_rect()))
		print("CHECK %s title buttons all reachable %s %s" % [s[0], out.is_empty(), out.map(func(b: Button) -> String: return b.text)])
		await shot("title_" + s[0])
	DirAccess.remove_absolute(Game.save_path)
	for saved: bool in [false, true]:
		if saved:
			Game.save_game()
		get_tree().reload_current_scene()
		await wait(1.6)
		var names := get_tree().current_scene.find_children("*", "Button", true, false).map(func(b: Button) -> String: return b.text)
		print("CHECK title offers %s %s" % ["to carry on" if saved else "to begin", (Words.t("continue") in names and Words.t("new_game") in names and Words.t("play") not in names) if saved else (Words.t("play") in names and Words.t("new_game") not in names)])
		if saved:
			var again: Button = get_tree().current_scene.find_children("*", "Button", true, false).filter(func(b: Button) -> bool: return b.text == Words.t("new_game"))[0]
			again.pressed.emit()
			await wait(0.2)
			print("CHECK starting over asks first ", again.text == Words.t("sure") and again.is_inside_tree())
	get_tree().current_scene._go(false)
	await wait(2.5)
	var p := Game.player as Player
	var world: Node3D = get_tree().current_scene
	Game.set_goal({"who": "Aarav", "title": "The College Hustle", "text": "Get Kaka's plastic sheet to the Wadi court", "at": Game.place("kirana"), "steps": [["Kaka's shop, Station Road", true], ["Across Khadda Chowk", false], ["The Wadi court", false]], "hint": "Deep water slows you down. Clearing the drains lets it out."})
	for s: Array in SHAPES:
		win.size = s[1]
		await wait(0.9)
		Game.toast.emit("Khadda Chowk is under water. Buses crawling, shoes in hand.")
		Game.say("Aaji", "I only went for lemons. Now the road has become the Godavari.", 6.0)
		await wait(0.5)
		_overlaps(world.hud, s[0])
		await shot(s[0])
		world.hud.ask("Aaji", "I only went for lemons. Now the road has become the Godavari. Don't stop for me, you have your match.", ["Hold my arm. We'll go slowly.", "I'll send someone, I promise!", "Back out"])
		await wait(0.5)
		_inside(world.hud._speech, s[0] + " question")
		await shot(s[0] + "_choice")
		world.hud.chosen.emit(0)
		await wait(0.2)
		for tab: String in ["story", "people", "notes"]:
			Game.note("bowl")
			world.phone.toggle(tab)
			await get_tree().create_timer(0.4, true).timeout
			_inside(world.phone._root.get_node("Frame"), s[0] + " phone " + tab)
			if tab == "story":
				await shot(s[0] + "_story")
			world.phone.toggle()
		await wait(0.2)
	await _questions(world, p)
	win.size = Vector2i(720, 1560)
	await wait(0.5)
	var m := KabaddiMatch.new()
	m.world = world
	world.add_child(m)
	m.setup(Vector3(-24, 0, 62), 0.4, 8)
	m.one_raid(true)
	await wait(2.2)
	var use: Vector2 = world.hud.touch._spot(2)
	finger(0, use, true)
	await wait(0.06)
	finger(0, use, false)
	var before := m.sim.raider.pos
	var thumb := Vector2(150, get_viewport().get_visible_rect().size.y - 150)
	finger(1, thumb, true)
	slide(1, thumb + Vector2(0, -74), Vector2(0, -74))
	await wait(0.8)
	print("CHECK a thumb drives the raider ", m.sim.raider.pos.x > before.x + 0.8, ", USE is on screen ", world.hud.touch._show.interact)
	await shot("kabaddi_portrait")
	finger(1, thumb, false)
	while m.sim.live:
		await get_tree().process_frame
	m.close()
	Game.set_goal({})
	win.size = Vector2i(1280, 960)
	await wait(0.8)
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


## Answer by pressing the real buttons, and try to break in with the keys a player would hit.
func _questions(world: Node3D, p: Player) -> void:
	var hud: Hud = world.hud
	var raju: Person = world.crowd.named.raju
	p.global_position = raju.global_position + Vector3(0, 0.2, 1.5)
	await wait(0.5)
	var answers := []
	var talk := func() -> void:
		for q in 3:
			answers.append(await hud.ask("Raju", "Question %d" % q, ["Yes", "No"]))
	talk.call()
	await wait(0.3)
	var height := p.global_position.y
	for action: String in ["interact", "jump", "vehicle"]:
		Controls.tap(action, true)
		await wait(0.08)
		Controls.tap(action, false)
	await wait(0.1)
	print("CHECK other keys cannot interrupt a question ", hud._words.text == "Question 0" and answers.is_empty() and absf(p.global_position.y - height) < 0.2)
	for q in 3:
		(hud._choices.get_child(1) as Button).pressed.emit()
		await wait(0.12)
	print("CHECK three questions, three pressed answers ", answers == [1, 1, 1] and not Game.asking)
	p.mode = Player.Mode.BUSY
	world.become("zoya")
	await wait(0.3)
	print("CHECK nobody changes lives from a bench ", Game.cast_id != "zoya")
	p.mode = Player.Mode.WALK

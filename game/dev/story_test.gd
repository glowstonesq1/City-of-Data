extends Node
## Plays the three stories start to finish in the real world scene, through the real prompts, benches and kabaddi.
## It jumps between places instead of walking there, so it proves the stories work, not that the walk is pleasant.
## godot --path game -- --stories=/abs/dir [--who=aarav,ira,prakash_kaka]

const TASTE := {  # words that decide a choice; anything else takes the first option
	"prakash_kaka": ["Take it. Take two", "Candles from under", "List price", "drains were clear"], "aarav": ["Project first", "Hold my arm", "One more raid.", "Vidya Nagar"], "ira": ["Ask her quietly", "All the way", "It's yours to decide", "The lamps."]}

var dir := ""
var world: Node3D
var hud: Hud
var p: Player
var _failures := 0
var _shots := 0
var _last_goal := ""
var _asked := {}
var _stuck := 0.0
var _log: Array[String] = []


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_run.call_deferred()


func check(ok: bool, what: String) -> void:
	print("  ", "ok   " if ok else "FAIL ", what)
	_failures += 0 if ok else 1


func wait(s: float) -> void:
	await get_tree().create_timer(s).timeout


func shot(label: String) -> void:
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_jpg("%s/%s.jpg" % [dir, label], 0.88)


func tap(action: String) -> void:
	for down: bool in [true, false]:
		var e := InputEventAction.new()
		e.action = action
		e.pressed = down
		Input.parse_input_event(e)
		await get_tree().process_frame
		await get_tree().process_frame


func _run() -> void:
	DirAccess.make_dir_recursive_absolute(dir)
	await wait(1.5)
	var only := ["prakash_kaka", "aarav", "ira"]
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--who="):
			only.assign(arg.trim_prefix("--who=").split(","))
	Game.cast_id = only[0]
	Game.stories.clear()
	if get_tree().current_scene.has_method(&"_go"):  # a stray key press may have started the game already
		get_tree().current_scene._go(false)
	await wait(2.5)
	world = get_tree().current_scene
	hud = world.hud
	p = Game.player
	Engine.time_scale = 2.0
	for i in only.size():
		var who: String = only[i]
		if i > 0:
			await world.become(who)
			check(Game.cast_id == who and world.crowd.named.has(only[i - 1]) and not world.crowd.named.has(who), "became %s, and %s went back to their own day" % [who, only[i - 1]])
		await _live(who)
	_ending()
	print("FAILED: %d" % _failures if _failures else "ALL PASSED")
	get_tree().quit(1 if _failures else 0)


func _live(who: String) -> void:
	print(who)
	check(Game.goal.get("at") is Vector3 and world.story == null, "the story waits at a place; nothing has started by itself")
	p.global_position = Game.goal.at + Vector3(0.6, 0.2, 0.6)
	await wait(0.5)
	check(p.target != null and p.target.label.begins_with(Game.lives.lives[who].profile.arc.title), "walking up offers it: %s" % (p.target.label if p.target else "nothing"))
	await tap("interact")
	await wait(0.2)
	check(world.story != null, "and it begins")
	var paused := false
	var t := 0.0
	_last_goal = ""
	_stuck = 0.0
	while world.story and t < 900.0:
		t += get_process_delta_time()
		await _turn(who)
		if who == "aarav" and not paused and world.story and int(world.story.record.chapter) == 3 and not hud.busy() and not Game.goal.get("busy", false) and Game.goal.get("at") is Vector3:
			paused = true
			await _put_down_and_pick_up()
	check(Game.stories.get(who, {}).get("done", false), "%s reaches the end (%d game seconds)" % [Game.lives.lives[who].profile.arc.title, int(t)])
	check(p.mode == Player.Mode.WALK and not p.rig.overriding and Game.minutes_per_second == 1.0, "and the player is free to walk (mode %d, camera held %s, clock %.0f)" % [p.mode, p.rig.overriding, Game.minutes_per_second])
	var held: Array = Game.lives.lives.values().filter(func(l: LivesSim.Life) -> bool: return l.held and l.id != who).map(func(l: LivesSim.Life) -> String: return l.id)
	check(held.is_empty(), "everyone it borrowed has been given back %s" % [held])


## Quit in the middle, save, load, carry on.
func _put_down_and_pick_up() -> void:
	world.story.put_aside()
	await wait(0.4)
	check(world.story == null and Game.goal.text.begins_with("Whenever"), "a story can be put aside")
	Game.save_game()
	var flags := Game.city.flags.size()
	Game.stories = {}
	Game.city.flags = {}
	Game.load_game()
	check(int(Game.stories.aarav.chapter) == 3 and Game.city.flags.size() == flags, "saved and loaded at the same chapter")
	world.start_story()
	await wait(0.3)
	check(world.story != null and int(world.story.record.chapter) == 3, "and picked up where it was")


func _turn(who: String) -> void:
	await get_tree().process_frame
	if not is_instance_valid(world.story):
		return
	var g: Dictionary = Game.goal
	if g.get("text", "") != _last_goal:
		_last_goal = g.get("text", "")
		_stuck = 0.0
		if _last_goal:
			_shots += 1
			await wait(0.35)
			await shot("%s_%02d" % [who, _shots])
	_stuck += get_process_delta_time()
	if _stuck > 240.0:
		check(false, "stuck at '%s' player %s mode %d target %s" % [_last_goal, p.global_position, p.mode, p.target.label if p.target else "none"])
		_stuck = 0.0
		world.story.put_aside()
		return
	if hud.busy():
		await wait(0.25)
		if hud.busy():
			var labels := hud._choices.get_children().map(func(b: Button) -> String: return b.text)
			var pick := 0
			for k in labels.size():
				for word: String in TASTE.get(who, []):
					if word in labels[k] and not _asked.get(word, false):
						pick = k
						if word == "drains were clear":
							_asked[word] = true
			if labels.size() and "drains were clear" in labels[0] and _asked.get("drains were clear", false) and pick == 0:
				pick = labels.size() - 1
			_log.append("%s: %s  >  %s" % [hud._speaker.text, hud._words.text, labels[pick] if labels.size() else ""])
			if hud._speaker.text in ["Meera", "Nephew, on the phone"] and _shots % 2 == 0:
				_shots += 1
				await shot("%s_%02d_talk" % [who, _shots])
			hud.chosen.emit(pick)
			await wait(0.1)
		return
	for n in world.get_children():
		if n is KabaddiMatch:
			await _raid(n)
			return
		if n is Bench:
			await _work(n, who)
			return
	if g.get("busy", false):
		if world.crowd.guests.size():  # the crossing count
			for q: Person in world.crowd.guests:
				if is_instance_valid(q) and not q.has_meta("counted") and absf(q.global_position.z + 137.0) > 5.0 and q.global_position.x < 4.0:
					q.set_meta("counted", true)
					await tap("interact")
					if _shots % 3 == 0:
						_shots += 1
						await shot("aarav_count")
		return
	if g.get("text", "").begins_with("Eat something") and p.mode == Player.Mode.WALK:  # breakfast, then the real bus
		var breakfast: bool = g.steps[0][1]
		p.global_position = Vector3(9.4, 0.3, -5.2) if not breakfast else Game.place("bus_dadar") + Vector3(0.3, 0.2, 0.3)
		p.velocity = Vector3.ZERO
		await wait(0.4)
		await tap("interact")
		await wait(1.5 if not breakfast else 0.3)
		if breakfast:
			while hud.busy() or p.mode == Player.Mode.BUSY:
				await wait(0.2)
				if hud.busy():
					hud.chosen.emit(0)
			check(p.global_position.distance_to(Game.place("bus_campus")) < 4.0, "the bus goes to the college stop")
			p.global_position = Game.place("quad") + Vector3(0, 0.2, 2)
		return
	if g.get("at") is Vector3 and p.mode == Player.Mode.WALK:
		var at: Vector3 = g.at
		if Vector2(p.global_position.x - at.x, p.global_position.z - at.z).length() > 1.6:
			p.global_position = Vector3(at.x, at.y, at.z) + Vector3(0.5, 0.25, 0.9)
			p.velocity = Vector3.ZERO
			await wait(0.3)
		if p.target and p.target.get_parent() != world.street:
			var mine: bool = p.target.get_parent() == world or p.target.get_parent() is Person or p.target.get_parent().get_parent() == world
			if mine and not p.target.label.begins_with("Cutting"):
				await tap("interact")
				await wait(0.15)


var _snapped := {}


func _raid(m: KabaddiMatch) -> void:
	if not m._running:
		return
	var s := m.sim
	var me := s.chosen
	var want := Vector2.ZERO
	var act := ""
	if s.side == 1:
		if s.tags() > 0 or s.clock < 8.0:
			want = Vector2(-1, -0.1 * me.pos.y)
			act = "interact" if s.holders() and randf() < 0.2 else ""
		else:
			var near: KabaddiSim.Body = null
			for d in s.defenders():
				if near == null or d.pos.distance_to(me.pos) < near.pos.distance_to(me.pos):
					near = d
			var to := near.pos - me.pos
			want = (to.normalized() + Vector2(0, 0.5 * sin(s.clock * 3.0))).limit_length(1.0)
			act = "jump" if to.length() < 1.3 else ""
	else:
		var to := s.raider.pos - me.pos
		want = Vector2(clampf(-4.5 - me.pos.x, -1, 1), clampf(to.y, -1, 1))
		act = "interact" if to.length() < 1.2 and s.raider.vel.x > 0.5 else ""
	Controls.stick = Vector2(want.y, -want.x)
	if act:
		await tap(act)
	if s.side == 1 and s.raider.pos.x > 2.6 and not _snapped.has("%d_%d" % [m.get_instance_id(), m.raids_done]):
		_snapped["%d_%d" % [m.get_instance_id(), m.raids_done]] = true
		_shots += 1
		await shot("kabaddi_%02d" % _shots)
	if not s.live:
		Controls.stick = Vector2.ZERO


func _work(b: Bench, who: String) -> void:
	await wait(0.4)
	await shot("%s_bench_a" % who)
	var buttons := b.body.find_children("*", "Button", true, false)
	if b is MapLab:
		check("booth is worse" in b._says.text, "fed complaints only, the map blames the booth")
		for k: Button in buttons:
			if k.text.begins_with("Which lamps") or k.text.begins_with("How many"):
				k.button_pressed = true
		await wait(0.3)
		check("garden lane" in b._says.text, "fed lamps and people as well, it finds the lane")
		await shot("%s_bench_b" % who)
	elif b is OrderSheet:
		for k: Button in buttons:
			if k.text == "-10":
				k.pressed.emit()
				break
		check(b._amount.bread != b.shop.guesses("bread", b.book, b.forecast, b.weekend).average, "the order answers to the buttons")
	(buttons[-1] as Button).pressed.emit()
	await wait(0.2)


func _ending() -> void:
	print("what is left behind")
	var f := Game.city
	if f.has("story_prakash_kaka"):
		var r: Dictionary = Game.stories.prakash_kaka
		print("     bread ordered %s, wanted %s, guesses %s, rain %.2f water %.2f profit %s" % [r.order.bread, r.wanted.bread, r.guesses.bread, r.rain, r.water, r.profit])
		check(f.has("kaka_sold_out") or f.has("kaka_leftover"), "Kaka's evening is remembered")
		check(Game.concepts.has("forecast"), "forecasting was met in the shop")
	if f.has("story_aarav"):
		var r: Dictionary = Game.stories.aarav
		print("     match %s-%s, read %s of %s moves" % [r.us, r.them, r.hits, r.reads])
		check(f.has("aarav_match_won") != f.has("aarav_match_lost"), "the match has one result")
		check(Game.concepts.has("prediction") and Game.concepts.has("analytics"), "prediction was met on the mat")
		check(not f.has("story_prakash_kaka") or _log.any(func(l: String) -> bool: return "already there! I sent it" in l), "Kaka lending umbrellas in his story changed Aarav's")
	if f.has("story_ira"):
		check(f.has("lane_lights") and get_tree().get_nodes_in_group(&"dead_lamps").is_empty(), "the garden lane's lamps are mended for good")
		check(Game.concepts.has("bias") and Game.concepts.has("consent"), "bias and consent were met through the map")
		print("     the lane, incidents in the model: %s before, %s after" % [Game.stories.ira.before, Game.stories.ira.after])
	check(Lines.pick("raju") != "" and Game.save_game(), "saved")
	FileAccess.open(dir + "/transcript.txt", FileAccess.WRITE).store_string("\n".join(_log))

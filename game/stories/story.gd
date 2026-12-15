class_name Story
extends Mission
## One person's storyline. A subclass lists its chapters and writes one function for each; this class runs them in order,
## saves after each, shows the goal, borrows people from the Lives simulation and gives them back.
## Talk lives in story/dialogue/<who>.json: "node": ["Speaker", "Text with {vars}", [["Choice", "next node", "tag"], ...]].

signal _never  ## nobody ever emits this: a story that was put aside waits here until it is freed

var who := ""
var title := ""
var chapters: Array[StringName] = []
var record := {}  ## saved with the game
var vars := {}  ## filled into dialogue
var stopped := false
var _lines := {}
var _held: Array[String] = []
var _followers := {}  ## id -> metres behind
var _walkers := {}  ## id -> goal position


func begin() -> void:
	id = "story_" + who
	record = Game.stories.get_or_add(who, {"chapter": 0, "done": false})
	_lines = JSON.parse_string(FileAccess.get_file_as_string("res://story/dialogue/%s.json" % who))
	title = Game.lives.lives[who].profile.arc.title
	if record.get("done", false):
		record.chapter = 0
		record.done = false
	for i in range(int(record.chapter), chapters.size()):
		await call(chapters[i])
		await go_on()
		record.chapter = i + 1
		Game.save_game()
	record.done = true
	Game.city.mark("story_" + who)
	finish()


## Put the story down. The chapter starts again when it is picked up.
func put_aside() -> void:
	stopped = true
	finish()


func finish(_result := {}) -> void:
	for person in _held.duplicate():
		give_back(person)
	Game.set_goal({})
	super.finish({})


## Every wait in a story passes through here, so one that was put aside never continues.
func go_on() -> void:
	if stopped:
		await _never


func wait(seconds: float) -> void:
	await get_tree().create_timer(seconds, false).timeout
	await go_on()


func until(test: Callable) -> void:
	while not test.call():
		await get_tree().process_frame
		await go_on()


# ---------------------------------------------------------------- talk


## Walks the conversation from a node. Returns the tag of the last tagged choice.
func talk(node: String) -> String:
	var tag := ""
	while node != "":
		var n: Array = _lines[node]
		var choices: Array = n[2] if n.size() > 2 else [["…", ""]]
		var labels := choices.map(func(c: Array) -> String: return str(c[0]).format(vars))
		var pick: int = await hud.ask(n[0], str(n[1]).format(vars), labels)
		await go_on()
		var c: Array = choices[clampi(pick, 0, choices.size() - 1)]
		if c.size() > 2:
			tag = c[2]
		node = c[1] if c.size() > 1 else ""
	return tag


## Something said in passing, without stopping the player.
func aside(node: String) -> void:
	var n: Array = _lines[node]
	Game.say(n[0], str(n[1]).format(vars))


# ---------------------------------------------------------------- goals


## The one thing to do now. Stays on screen until the next one replaces it.
func goal(text: String, at: Variant = null, steps: Array = [], hint := "") -> void:
	Game.set_goal({"who": Game.lives.lives[who].profile.name, "title": title, "text": text.format(vars), "at": at, "steps": steps.map(func(s: String) -> Array: return [s, false]), "hint": hint})


func tick(step: int, done := true) -> void:
	if Game.goal.get("steps", []).size() > step:
		Game.goal.steps[step][1] = done
		Game.goal_changed.emit(Game.goal)
		Sound.play("ui_tick")


func spot(place: String) -> Vector3:
	return Game.place(place)


func here() -> Vector3:
	return player().global_position


## Wait until the player walks (or drives) to a place. No clock runs out.
func reach(at: Vector3, radius := 3.2, marked := true) -> void:
	var ring: Node3D = beacon(at, Look.MARIGOLD) if marked else null
	await until(func() -> bool: return Vector2(here().x - at.x, here().z - at.z).length() < radius and player().mode != Player.Mode.BUSY)
	douse(ring)


## Wait until the player uses something. Returns where they stood.
func use(label: String, at: Vector3, radius := 2.2, clip: StringName = &"interact", marked := true) -> void:
	var done := [false]
	var ring: Node3D = beacon(at, Look.MARIGOLD) if marked else null
	var i := Interactable.make(world, at, label, func() -> void: done[0] = true, radius)
	i.pull = 3.0
	own(i)
	await until(func() -> bool: return done[0])
	i.queue_free()
	douse(ring)
	if clip:
		await act(clip)


## Put a beacon out. Freed a moment later: the renderer complains if a mesh dies in the frame that changed it.
func douse(ring: Node3D) -> void:
	if is_instance_valid(ring):
		ring.visible = false
		get_tree().create_timer(0.3).timeout.connect(func() -> void: if is_instance_valid(ring): ring.queue_free())


## Play an action on the player and hand control back.
func act(clip: StringName, speed := 1.2) -> void:
	player().mode = Player.Mode.BUSY
	await player().actor.play_once(clip, speed)
	player().mode = Player.Mode.WALK
	await go_on()


## Move the clock on behind a fade. Only used when the player has already arrived early.
func pass_time(minute: float, caption: String, days := 0) -> void:
	if days == 0 and Game.pulse.minute >= minute and Game.pulse.minute < minute + 240.0:
		return
	await hud.fade(true, caption)
	if days > 0 and Game.pulse.minute < minute:
		Game.pulse.advance(PulseSim.DAY)
	Game.pulse.advance(PulseSim.DAY * maxi(0, days - 1))
	Game.skip_to(minute)
	world.air.set_now(Game.pulse.hour(), Game.pulse.rain, Game.pulse.cloud, minf(1.0, Game.pulse.rain * 2.0))
	await get_tree().create_timer(0.7).timeout
	await hud.fade(false)
	await go_on()


func curtain(caption: String, seconds := 1.2) -> void:
	await hud.fade(true, caption)
	await get_tree().create_timer(seconds).timeout
	await go_on()


func raise() -> void:
	await hud.fade(false)
	await go_on()


func put_player(at: Vector3, yaw := 0.0) -> void:
	player().global_position = at + Vector3.UP * 0.15
	player().velocity = Vector3.ZERO
	player().actor.rotation.y = yaw
	player().rig.snap(yaw + PI)


# ---------------------------------------------------------------- people


## Borrow somebody and have them be here. They walk over if the player could see them vanish.
func bring(person: String, at: Vector3, yaw := 0.0, clip: StringName = &"idle") -> Person:
	var l := Game.lives.hold(person)
	if person not in _held:
		_held.append(person)
	var p: Person = world.crowd.named[person]
	p.gone = false
	p.visible = true
	p.set_meta("post", "")
	_followers.erase(person)
	var seen := l.state != "in" and p.global_position.distance_to(here()) < 45.0
	if seen and p.global_position.distance_to(at) > 1.0 and p.global_position.distance_to(at) < 60.0:
		_walkers[person] = [at, yaw, clip]
	else:
		_walkers.erase(person)
		p.post(at, yaw, clip)
	return p


func give_back(person: String) -> void:
	_held.erase(person)
	_followers.erase(person)
	_walkers.erase(person)
	if world.crowd.named.has(person):
		Game.lives.release(person, world.crowd.named[person].global_position)


func follow(person: String, gap := 1.5) -> void:
	_walkers.erase(person)
	_followers[person] = gap


func cast(person: String) -> Person:
	return world.crowd.named[person]


## Somebody who is only in this story.
func extra(model: String, at: Vector3, yaw: float, clip: StringName = &"idle") -> Person:
	var p := Person.new()
	world.add_child(p)
	p.setup(model)
	p.post(at, yaw, clip)
	own(p)
	return p


## Walk up and talk to someone the story is holding.
func approach(person: String) -> void:
	var p := cast(person)
	var done := [false]
	var i := Interactable.make(p, p.global_position, "%s %s" % [Words.t("talk"), p.display], func() -> void: done[0] = true, 2.7)
	i.pull = 3.0
	i.position = Vector3.ZERO
	own(i)
	await until(func() -> bool:
		if not Game.goal.is_empty():
			Game.goal.at = p.global_position
		return done[0])
	i.queue_free()
	face_off(p)


## Player and the other person turn to each other.
func face_off(p: Person) -> void:
	var to := p.global_position - here()
	var t := create_tween().set_parallel()
	t.tween_method(func(_x: float) -> void:
		player().actor.rotation.y = lerp_angle(player().actor.rotation.y, atan2(to.x, to.z), 0.2)
		if not str(p.activity).begins_with("sit"):
			p.actor.rotation.y = lerp_angle(p.actor.rotation.y, atan2(-to.x, -to.z), 0.2), 0.0, 1.0, 0.4)


func _process(delta: float) -> void:
	for person: String in _walkers.keys():
		var w: Array = _walkers[person]
		var p := cast(person)
		world.crowd._step_to(p, w[0], delta)
		if Vector2(p.global_position.x - w[0].x, p.global_position.z - w[0].z).length() < 0.4:
			p.post(w[0], w[1], w[2])
			_walkers.erase(person)
	for person: String in _followers:
		var p := cast(person)
		var to := here() - p.global_position
		to.y = 0.0
		if to.length() > 22.0:  # never strand the player waiting for someone stuck behind a wall
			p.global_position = here() - to.normalized() * 4.0
		elif to.length() > float(_followers[person]) + 0.3:
			var v := clampf((to.length() - float(_followers[person])) * 2.2, 0.8, 4.6)
			p.face(here(), delta, 7.0)
			p.global_position += to.normalized() * v * delta
			p.global_position.y = lerpf(p.global_position.y, here().y, 0.2)
			p.actor.locomote(v)
		else:
			p.actor.locomote(0.0)

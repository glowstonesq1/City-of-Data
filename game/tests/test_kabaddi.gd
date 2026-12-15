extends SceneTree
## The rules of the raid, and the thing that learns your habits.
## godot --headless --path game --script res://tests/test_kabaddi.gd

var _failures := 0


func _init() -> void:
	_rules()
	_matches()
	_habits()
	print("FAILED: %d" % _failures if _failures else "ALL PASSED")
	quit(1 if _failures else 0)


func check(ok: bool, what: String) -> void:
	print("  ", "ok   " if ok else "FAIL ", what)
	_failures += 0 if ok else 1


func fresh(quiet := true) -> KabaddiSim:
	var s := KabaddiSim.new(7)
	s.start_raid(true)
	if quiet:
		s.skill = -0.5  # nobody springs, so only the rule under test decides
		for d in s.them:
			d.rest = 99.0
	return s


func run(s: KabaddiSim, stick: Vector2, seconds: float, act: StringName = &"") -> void:
	for i in int(seconds * 60):
		if s.live:
			s.step(1.0 / 60.0, stick, act)


func _rules() -> void:
	print("rules")
	var s := fresh()
	run(s, Vector2.ZERO, 31.0)
	check(not s.live and not s.last.home and s.last.why == "out of breath" and s.score[1] == 1, "thirty seconds and you are out")
	s = fresh()
	run(s, Vector2(0.4, 1), 4.0)
	check(s.last.get("why") == "stepped out", "over the side line and you are out")
	s = fresh()
	run(s, Vector2(1, 0), 0.7)
	run(s, Vector2.ZERO, 6.0)
	run(s, Vector2(-1, 0), 3.0)
	check(s.last.get("why") == "never crossed the baulk line", "you must cross the baulk line")
	s = fresh()
	s.them[2].pos = Vector2(4.0, 0)
	s.raider.pos = Vector2(3.9, 0)
	s.step(1.0 / 60.0, Vector2.ZERO, &"hand")
	check(s.tags() == 1, "a hand in reach is a touch")
	run(s, Vector2(-1, 0), 3.0)
	check(s.last.home and s.score[0] == 1 and s.them[2].out, "touch and get home: one point, and he sits down")
	s = fresh()
	s.raider.pos = Vector2(0.5, 0)
	s.crossed = true
	s.entered = true
	s.them[1].holding = true
	s.them[1].pos = Vector2(0.9, 0)
	for k in 40:
		if s.live:
			s.step(1.0 / 60.0, Vector2(-1, 0), &"hand" if k % 4 == 0 else &"")
	check(s.last.get("home", false) and s.them[1].out, "drag him over the line and he is the one who is out")
	s = fresh()
	s.raider.pos = Vector2(4, 0)
	for k in 3:
		s.them[k].holding = true
	run(s, Vector2(-1, 0), 3.0)
	check(s.last.get("why") == "held", "three of them holding is the end of the raid")
	s = fresh()
	for k in range(1, 5):
		s.them[k].out = true
	s.start_raid(true)
	s.them[0].tagged = true
	s.crossed = true
	s.entered = true
	s.raider.pos = Vector2(0.2, 0)
	run(s, Vector2(-1, 0), 2.0)
	check(s.score[0] == 3 and s.active(s.them).size() == 5, "all out is two extra, and they come back")


## A simple honest player: go for the nearest, touch, run.
func bot(s: KabaddiSim, r: RandomNumberGenerator, weave := 0.0) -> Array:
	var me := s.chosen
	if s.side == 1:
		if s.tags() > 0 or s.clock < 8.0:
			return [Vector2(-1, -0.1 * me.pos.y), &"hand" if s.holders() and r.randf() < 0.14 else &""]
		var near: KabaddiSim.Body = null
		for d in s.defenders():
			if near == null or d.pos.distance_to(me.pos) < near.pos.distance_to(me.pos):
				near = d
		var to := near.pos - me.pos
		return [(to.normalized() + Vector2(0, weave * sin(s.clock * 3.0))).limit_length(1.0), &"foot" if to.length() < 1.35 else &""]
	var to_raider := s.raider.pos - me.pos
	return [Vector2(clampf(-4.5 - me.pos.x, -1, 1), clampf(to_raider.y, -1, 1)), &"hand" if to_raider.length() < 1.2 and s.raider.vel.x > 0.5 else &""]


func _matches() -> void:
	print("matches")
	var margins := {}
	for level: float in [0.15, 0.4, 0.65, 0.9]:
		var margin := 0.0
		var scored := 0
		var caught := 0
		var theirs := 0
		for m in 40:
			var r := RandomNumberGenerator.new()
			r.seed = m + 1
			var s := KabaddiSim.new(100 + m)
			s.skill = level
			for raid in 10:
				s.start_raid(raid % 2 == 0)
				var guard := 0
				while s.live and guard < 2400:
					var a := bot(s, r)
					s.step(1.0 / 60.0, a[0], a[1])
					guard += 1
				if s.live:
					check(false, "a raid never ended")
					return
				if s.side == 1:
					scored += 1 if s.last.home and s.last.gained > 0 else 0
					caught += 0 if s.last.home else 1
				else:
					theirs += 1 if s.last.home and s.last.gained > 0 else 0
			margin += (s.score[0] - s.score[1]) / 40.0
		margins[level] = margin
		print("       skill %.2f: raids scored %d%%, caught %d%%, their raids scored %d%%, average margin %+.1f" % [level, scored * 100 / 200, caught * 100 / 200, theirs * 100 / 200, margin])
		if level == 0.4:
			check(scored > 90 and scored < 170 and caught > 20 and theirs > 40 and theirs < 150, "at practice strength both sides sometimes score and sometimes do not")
	check(margins[0.15] > margins[0.9], "sharper opponents are harder to beat")


func _habits() -> void:
	print("habits")
	var r := RandomNumberGenerator.new()
	r.seed = 3
	var creature := MovePredictor.new()
	var chaotic := MovePredictor.new()
	for i in 300:
		creature.observe([-1, -1, 1][i % 3] if r.randf() < 0.85 else r.randi_range(-1, 1))
		chaotic.observe(r.randi_range(-1, 1))
	check(creature.accuracy() > 0.65, "someone with a habit is read (%d%%)" % int(creature.accuracy() * 100))
	check(chaotic.accuracy() < 0.45, "someone without one is not (%d%%, and blind luck is 33%%)" % int(chaotic.accuracy() * 100))
	var before := creature.guess()
	for i in 60:
		creature.observe([0, 1, 0, -1][i % 4])
	check(creature.guess() != before or creature.counts.size() > 3, "change the habit and it has to learn again")

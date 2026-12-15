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


## A plain player with human hands: sees, decides and taps five times a second, no faster.
const REACTION := 0.2


func bot(s: KabaddiSim) -> Array:
	var me := s.chosen
	if s.side == 1:
		if s.tags() > 0 or s.clock < 8.0:
			return [Vector2(-1, -0.1 * me.pos.y), &"hand" if s.holders() else &""]
		var near: KabaddiSim.Body = null
		for d in s.defenders():
			if near == null or d.pos.distance_to(me.pos) < near.pos.distance_to(me.pos):
				near = d
		var to := near.pos - me.pos
		return [(to.normalized() + Vector2(0, 0.5 * sin(s.clock * 3.0))).limit_length(1.0), &"foot" if to.length() < 1.35 else &""]
	var to_raider := s.raider.pos - me.pos
	return [Vector2(clampf(-4.5 - me.pos.x, -1, 1), clampf(to_raider.y, -1, 1)), &"hand" if to_raider.length() < 1.2 and s.raider.vel.x > 0.5 else &""]


func _matches() -> void:
	print("matches, with human reactions")
	var wins := {}
	var rate := {}
	for level: float in [0.2, 0.35, 0.55, 0.65, 0.9]:
		var ours := 0
		var theirs := 0
		var won := 0
		for m in 80:
			var s := KabaddiSim.new(100 + m)
			s.skill = level
			for raid in 5:
				s.start_raid(raid % 2 == 0)
				var plan := [Vector2.ZERO, &""]
				var until := 0.0
				var guard := 0
				while s.live and guard < 2400:
					guard += 1
					until -= 1.0 / 60.0
					var act := &""
					if until <= 0.0:
						until = REACTION
						plan = bot(s)
						act = plan[1]
					s.step(1.0 / 60.0, plan[0], act, s.side == 1 and s.tags() > 0)
				if s.live:
					check(false, "a raid never ended")
					return
				var good: bool = s.last.home and s.last.gained > 0
				ours += 1 if good and s.side == 1 else 0
				theirs += 1 if good and s.side == -1 else 0
			won += 1 if s.score[0] > s.score[1] else 0
		rate[level] = ours * 100 / 240
		wins[level] = won * 100 / 80
		print("       skill %.2f: our raids score %d%%, theirs %d%%, matches won %d%%" % [level, rate[level], theirs * 100 / 160, wins[level]])
	check(rate[0.35] >= 50 and rate[0.35] <= 85, "practice is kind but not free")
	check(wins[0.65] >= 45 and wins[0.65] <= 88 and wins[0.9] <= 50, "the story's match leans your way but can be lost, and the top level is hard")
	check(wins[0.2] > wins[0.9] + 20, "sharper opponents are harder to beat")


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

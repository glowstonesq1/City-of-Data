class_name KabaddiSim
extends RefCounted
## Five-a-side kabaddi on a 13 x 10 m court. x runs goal to goal (our half is negative), y runs side to side. No nodes.
## Simplified from the standard game: a raid is one breath of 30 seconds; cross the baulk line; touch and get home to score;
## get held, run out of time or step out and the raider is out. Tagged players sit out until their side scores.

const HALF := 6.5
const SIDE := 4.0
const BAULK := 3.75
const BONUS := 4.75
const BREATH := 30.0
const PLAYERS := 5
const HOLD := 2.6  ## how long one pair of hands must keep him; more hands, less time


class Body:
	var pos := Vector2.ZERO
	var vel := Vector2.ZERO
	var face := 0.0
	var out := false
	var tagged := false
	var holding := false
	var lunge := 0.0  ## seconds left of a committed tackle
	var rest := 0.0  ## seconds until the next one
	var reach := 0.0  ## seconds left of a touch attempt
	var long := false  ## the attempt is with the foot: further, slower


var us: Array[Body] = []
var them: Array[Body] = []
var score := [0, 0]
var side := 1  ## 1 we raid, -1 they raid
var raider: Body
var chosen: Body  ## the one the player controls
var clock := 0.0
var live := false
var crossed := false
var entered := false
var bonus := false
var held := 0.0
var skill := 0.5  ## how sharp the other side is, 0..1
var predictor := MovePredictor.new()  ## the other side's read of the player
var events: Array[Array] = []  ## [kind, value], drained by whoever is drawing
var last := {}  ## what the last raid came to
var rng := RandomNumberGenerator.new()
var _sample := 0.0
var _stamina := 1.0
var _aim := 0.0
var _turning := 0.0  ## their raider has to stop and turn before he can run


func _init(seed_value := 0) -> void:
	if seed_value:
		rng.seed = seed_value
	else:
		rng.randomize()
	for i in PLAYERS:
		us.append(Body.new())
		them.append(Body.new())
	_line_up()


func active(team: Array[Body]) -> Array[Body]:
	return team.filter(func(b: Body) -> bool: return not b.out)


func _line_up() -> void:
	for t in 2:
		var team: Array[Body] = [us, them][t]
		var s := -1.0 if t == 0 else 1.0
		var on := active(team)
		for i in on.size():
			var spread := (i - (on.size() - 1) / 2.0) * (6.4 / maxf(1.0, on.size() - 1.0)) if on.size() > 1 else 0.0
			on[i].pos = Vector2(s * (4.5 + absf(spread) * 0.18), spread)
			on[i].vel = Vector2.ZERO
			on[i].face = 0.0 if t == 0 else PI


func start_raid(for_us: bool) -> void:
	side = 1 if for_us else -1
	for b in us + them:
		b.tagged = false
		b.holding = false
		b.lunge = 0.0
		b.rest = rng.randf_range(0.6, 1.6)
		b.reach = 0.0
	_line_up()
	var team := us if for_us else them
	raider = active(team)[0]
	raider.pos = Vector2(-0.9 * side, 0)
	chosen = raider if for_us else active(us)[active(us).size() / 2]
	clock = BREATH
	raider.rest = 0.0
	crossed = false
	entered = false
	bonus = false
	held = 0.0
	live = true
	_sample = 0.7
	_stamina = 1.0
	_turning = 0.75 - 0.35 * skill
	_aim = rng.randf_range(-2.5, 2.5)
	events.append(["raid", side])


func defenders() -> Array[Body]:
	return active(them if side == 1 else us)


func holders() -> int:
	return defenders().filter(func(b: Body) -> bool: return b.holding).size()


func tags() -> int:
	return defenders().filter(func(b: Body) -> bool: return b.tagged).size()


## stick: where the player pushes, in court axes. act: &"", &"hand" or &"foot" (a tackle when defending). burst: sprinting.
func step(dt: float, stick: Vector2, act: StringName = &"", burst := false) -> void:
	if not live:
		return
	clock -= dt
	for b in us + them:
		b.rest = maxf(0.0, b.rest - dt)
		b.reach = maxf(0.0, b.reach - dt)
		b.lunge = maxf(0.0, b.lunge - dt)
	if side == 1:
		_move_raider(dt, stick, act, burst)
		_learn(dt, stick)
	else:
		_raid_by_itself(dt)
	for b in defenders():
		if b == chosen:
			_defend_by_hand(b, dt, stick, act)
		else:
			_defend(b, dt)
	_touches()
	_grabs(dt)
	_referee()


func _drive(b: Body, want: Vector2, dt: float, grip := 12.0) -> void:
	b.vel = b.vel.lerp(want, 1.0 - exp(-grip * dt))
	b.pos += b.vel * dt
	if want.length() > 0.3:
		b.face = lerp_angle(b.face, want.angle(), 1.0 - exp(-10.0 * dt))


func _move_raider(dt: float, stick: Vector2, act: StringName, burst: bool) -> void:
	var r := raider
	_stamina = clampf(_stamina + (-0.75 if burst and stick.length() > 0.3 else 0.28) * dt, 0.0, 1.0)
	var top := 5.4 if burst and _stamina > 0.05 else 3.9
	if r.reach > 0.0:
		top *= 0.45 if r.long else 0.75
	if holders():
		top *= [1.0, 0.46, 0.22, 0.08, 0.03, 0.0][holders()]
		if act != &"":  # fight for the line
			r.pos.x -= 0.26 * side / float(holders())
			events.append(["struggle", holders()])
	elif act != &"" and r.reach <= 0.0 and r.rest <= 0.0:
		r.long = act == &"foot"
		r.reach = 0.34 if r.long else 0.22
		r.rest = 0.75 if r.long else 0.42
		events.append(["reach", r.long])
	_drive(r, stick.limit_length(1.0) * top, dt)


## Every beat in their half, note which way the raider is going. The guess is made before the answer is seen.
func _learn(dt: float, stick: Vector2) -> void:
	_sample -= dt
	if _sample <= 0.0 and raider.pos.x > 1.0 and stick.length() > 0.2:
		_sample = 0.55
		predictor.observe(0 if absf(stick.y) < 0.38 else (1 if stick.y > 0 else -1))


func _raid_by_itself(dt: float) -> void:
	var r := raider
	var want := Vector2.ZERO
	var target: Body = null
	for d in defenders():
		if not d.tagged and (target == null or d.pos.distance_to(r.pos) < target.pos.distance_to(r.pos)):
			target = d
	var home := clock < 9.0 or tags() > 0 or target == null or (crossed and rng.randf() < dt * 0.10)
	if home:
		want = Vector2(-side, -r.pos.y * 0.06).normalized() * (3.7 + 0.6 * skill)
	elif r.pos.x * side < 2.2:
		_aim += rng.randf_range(-6.0, 6.0) * dt
		want = Vector2(side, (clampf(_aim, -2.8, 2.8) - r.pos.y) * 0.5).limit_length(1.0) * 2.8
	else:
		var to := target.pos - r.pos
		want = (to.normalized() * (1.0 if to.length() > 1.0 else -0.4) + Vector2(0, sin(clock * 2.6) * 0.9)).limit_length(1.0) * (3.0 + skill)
		if to.length() < 1.15 and r.rest <= 0.0:
			r.long = rng.randf() < 0.4
			r.reach = 0.3
			r.rest = 1.1 - 0.4 * skill
			events.append(["reach", r.long])
	if tags() > 0 and _turning > 0.0:
		_turning -= dt
		want *= 0.12
	if holders():
		want *= [1.0, 0.30, 0.10, 0.04, 0.02, 0.0][holders()]
	r.pos.y = clampf(r.pos.y, -SIDE + 0.35, SIDE - 0.35)
	_drive(r, want, dt)


## How quick the defending side is, 0..1.
func _sharp() -> float:
	return 0.20 + 0.60 * skill if side == 1 else 0.95 - 0.45 * skill  # a better raider makes the same defence look slower


## Hold a shallow arc, close the side they expect, give ground when he comes, spring when his back is turned.
func _defend(b: Body, dt: float) -> void:
	if b.holding:
		_drive(b, Vector2.ZERO, dt)
		return
	var back := float(side)  # the direction of our own end line, seen from the middle
	var sharp := _sharp()
	var line := defenders()
	var i := line.find(b)
	var slot := (i - (line.size() - 1) / 2.0) * (6.6 / maxf(1.0, line.size() - 1.0)) if line.size() > 1 else 0.0
	var read: Array = predictor.guess() if side == 1 else [0, 0.33]
	var lean := float(read[0]) * maxf(0.0, float(read[1]) - 0.33) * 2.2 * sharp
	var spot := Vector2(back * (4.7 + absf(slot) * 0.20), clampf(slot * 0.86 + raider.pos.y * 0.22 + lean, -SIDE + 0.3, SIDE - 0.3))
	var to := raider.pos - b.pos
	var d := to.length()
	var leaving := raider.vel.x * back < -0.6
	if b.lunge > 0.0:
		_drive(b, (to + raider.vel * 0.12).normalized() * (5.4 + 0.9 * sharp), dt, 20.0)
		return
	if d < 1.9 and not leaving and holders() == 0 and not b.tagged:
		spot = b.pos - to.normalized() * 1.3
		spot.x = back * clampf(absf(spot.x), 1.2, HALF - 0.35)
		spot.y = clampf(spot.y, -SIDE + 0.3, SIDE - 0.3)
	var keen := 0.0
	if raider.pos.x * back > 0.8 and b.rest <= 0.0:
		if holders() > 0 and d < 3.0:
			keen = 0.5 + 1.5 * sharp
		elif b.tagged and d < 2.4:
			keen = 1.2 + 3.0 * sharp  # touched, and the only way back in is to stop him getting home
		elif d < 1.9:
			keen = (1.5 if leaving else (0.22 if side == 1 else 0.75)) * (0.4 + sharp) * (1.7 if raider.rest > 0.15 and raider.reach <= 0.0 else 1.0)
		if absf(raider.pos.y) > 2.9 and d < 2.2:
			keen += 0.8  # trapped against the line
	if rng.randf() < keen * dt:
		b.lunge = 0.44
		b.rest = 1.7 - 0.6 * sharp
		events.append(["lunge", i])
	_drive(b, (spot - b.pos).limit_length(1.0) * (2.7 + sharp), dt)
	b.face = lerp_angle(b.face, to.angle(), 1.0 - exp(-12.0 * dt))


func _defend_by_hand(b: Body, dt: float, stick: Vector2, act: StringName) -> void:
	if b.holding:
		_drive(b, Vector2.ZERO, dt)
		return
	if act != &"" and b.rest <= 0.0:
		b.lunge = 0.40
		b.rest = 1.2
		events.append(["lunge", -1])
	if b.lunge > 0.0:
		_drive(b, (raider.pos - b.pos).normalized() * 5.8, dt, 20.0)
	else:
		_drive(b, stick.limit_length(1.0) * 3.9, dt)
	b.pos.x = clampf(b.pos.x, -HALF + 0.2, -0.1)
	b.pos.y = clampf(b.pos.y, -SIDE + 0.15, SIDE - 0.15)


func _touches() -> void:
	if raider.reach <= 0.0:
		return
	var far := 1.30 if raider.long else 0.98
	for d in defenders():
		if not d.tagged and not d.holding and d.pos.distance_to(raider.pos) < far:
			d.tagged = true
			for other in defenders():  # a touch takes a moment to sink in, and that moment is the raider's
				other.rest = maxf(other.rest, (0.75 if other == d else 0.55) - 0.30 * _sharp())
			events.append(["touch", d])


func _grabs(dt: float) -> void:
	for d in defenders():
		if d.lunge > 0.0 and not d.holding and d.pos.distance_to(raider.pos) < (0.66 if d != chosen else 0.80) and raider.pos.x * side > 0.15:
			d.holding = true
			d.lunge = 0.0
			events.append(["grab", holders()])
	var n := holders()
	if n:
		held += dt * (0.75 + 0.35 * n)
		for d in defenders():
			if d.holding:
				d.pos = d.pos.lerp(raider.pos + (d.pos - raider.pos).normalized() * 0.55, 1.0 - exp(-14.0 * dt))
	if raider.pos.x * side > BAULK and not crossed:
		crossed = true
		events.append(["baulk", 0])
	if raider.pos.x * side > BONUS and not bonus and defenders().size() >= 4:
		bonus = true
		events.append(["bonus", 0])


func _referee() -> void:
	entered = entered or raider.pos.x * side > 0.4
	if raider.pos.x * side < -0.02 and entered:
		for d in defenders():  # anyone still hanging on at the line is out as well
			d.tagged = d.tagged or d.holding
		if tags() == 0 and not crossed:
			_finish(false, "never crossed the baulk line")
		else:
			_finish(true, "")
	elif held > HOLD:
		_finish(false, "held")
	elif clock <= 0.0:
		_finish(false, "out of breath")
	elif absf(raider.pos.y) > SIDE or raider.pos.x * side > HALF:
		_finish(false, "stepped out")


func _finish(home: bool, why: String) -> void:
	live = false
	var mine := 0 if side == 1 else 1  # whose raid it was
	var attackers := us if side == 1 else them
	var defence := them if side == 1 else us
	var gained := 0
	var lost := 0
	if home:
		for d in defenders():
			if d.tagged:
				d.out = true
				gained += 1
		_revive(attackers, gained)
		if bonus:
			gained += 1
	else:
		lost = 2 if defenders().size() <= 2 else 1
		raider.out = true
		_revive(defence, 1)
	if active(defence).is_empty():
		gained += 2
		_revive(defence, PLAYERS)
		events.append(["all_out", mine])
	if active(attackers).is_empty():
		lost += 2
		_revive(attackers, PLAYERS)
		events.append(["all_out", 1 - mine])
	score[mine] += gained
	score[1 - mine] += lost
	last = {"ours": side == 1, "home": home, "why": why, "gained": gained, "lost": lost, "bonus": bonus and home, "seconds": BREATH - clock}
	events.append(["result", last])


## Back in the order they went out matters in the real game; here the lowest number returns first, so the hero is never benched for long.
func _revive(team: Array[Body], n: int) -> void:
	for b in team:
		if n > 0 and b.out:
			b.out = false
			n -= 1

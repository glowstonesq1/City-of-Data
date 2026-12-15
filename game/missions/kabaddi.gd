extends Mission
## A friendly at whichever mat you are standing beside. Anyone can play.

var court := Vector3.ZERO


func begin() -> void:
	id = "kabaddi"
	if Game.pulse.rain > 0.35:
		Game.say("Ronnie", "The mat is soup. Come when it's dry.")
		finish()
		return
	var best: Dictionary = Game.missions.get("kabaddi", {})
	var pick: int = await hud.ask("Someone on the mat", "One short! Four raids, two each way. You in?", ["I'm in.", "How does it work?", "Just watching."])
	if pick == 2:
		finish()
		return
	if pick == 1:
		await explain(hud)
	await hud.fade(true, "कबड्डी कबड्डी कबड्डी")
	var m := KabaddiMatch.new()
	m.world = world
	world.add_child(m)
	m.setup(court, clampf(0.35 + 0.08 * int(best.get("wins", 0)), 0.35, 0.95))
	await hud.fade(false)
	await m.play(4)
	var won: bool = m.sim.score[0] > m.sim.score[1]
	var read := m.sim.predictor
	Game.earn(30 if won else 5, "Winner buys the vada pav" if won else "Loser carries the mats")
	var result := {"us": m.sim.score[0], "them": m.sim.score[1], "wins": int(best.get("wins", 0)) + (1 if won else 0), "read": read.accuracy(), "moves": read.total}
	await hud.fade(true)
	m.close()
	await hud.fade(false)
	if read.total >= 6:
		Game.discover("prediction")
	finish(result)


static func explain(with: Hud) -> void:
	var keys := "Left thumb moves. USE is a hand touch, JUMP is a toe touch: longer reach, slower." if Controls.touch_mode else "%s%s%s%s to move, %s for a hand touch, %s for a toe touch (longer, slower), %s to sprint." % [Controls.key_name("forward"), Controls.key_name("left"), Controls.key_name("back"), Controls.key_name("right"), Controls.key_name("interact"), Controls.key_name("jump"), Controls.key_name("sprint")]
	await with.ask("Ronnie", "One breath, thirty seconds. Cross the middle, cross the first white line, touch someone, come home. Everyone you touched sits down. If they hold you, keep tapping and drag for the line.", ["And the controls?"])
	await with.ask("Ronnie", keys + " When they raid, same buttons: get close and tackle.", ["Got it."])

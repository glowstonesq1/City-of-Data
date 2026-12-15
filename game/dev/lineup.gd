extends Node3D
## Character review: the whole cast, animated, in engine. `-- --shots=/abs/dir`

const CAST := ["aarav", "ira", "ronnie", "prakash_kaka", "sunita_tai", "aaji", "kabir", "vitthal", "raju", "shinde", "zoya", "chintu"]
const POSES := {"aarav": &"walk", "ira": &"phone", "ronnie": &"fold_arms", "prakash_kaka": &"talk", "sunita_tai": &"talk", "aaji": &"idle", "kabir": &"phone",
	"vitthal": &"carry", "raju": &"consume", "shinde": &"call", "zoya": &"throw", "chintu": &"bat_idle"}
const NEW := ["meera", "kadam", "bhau", "bystander", "x_student", "x_clerk", "x_elder", "x_worker", "x_girl", "x_aunty", "x_nurse", "x_boy"]
var _actors: Array[Actor] = []
var _cast: Array = NEW if "--new" in OS.get_cmdline_user_args() else CAST


func _ready() -> void:
	for i in _cast.size():
		var a := Actor.new()
		a.cast_id = _cast[i]
		add_child(a)
		a.position = Vector3((i - 5.5) * 0.95, 0, 0.35 if i % 2 else -0.35)
		a.play(POSES.get(_cast[i], [&"idle", &"talk", &"fold_arms", &"phone"][i % 4]))
		a.talking = POSES.get(_cast[i]) == &"talk"
		_actors.append(a)
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--shots="):
			_shots.call_deferred(arg.trim_prefix("--shots="))


func _shots(dir: String) -> void:
	DirAccess.make_dir_recursive_absolute(dir)
	var cam: Camera3D = $Camera
	for i in 70:
		await RenderingServer.frame_post_draw
	for s: Array in [["lineup", Vector3(0, 1.35, 9.2), Vector3(0, 0.88, 0), 62.0], ["left", Vector3(-3.2, 1.45, 4.0), Vector3(-3.1, 1.0, 0), 50.0],
			["right", Vector3(3.2, 1.45, 4.0), Vector3(3.1, 1.0, 0), 50.0], ["face_aarav", Vector3(-5.0, 1.62, 1.0), Vector3(-5.2, 1.52, -0.35), 30.0],
			["face_kaka", Vector3(-2.2, 1.62, 1.5), Vector3(-2.35, 1.5, 0.35), 34.0], ["face_tai", Vector3(-1.3, 1.5, 0.8), Vector3(-1.42, 1.4, -0.35), 34.0]]:
		cam.fov = s[3]
		cam.look_at_from_position(s[1], s[2])
		for i in 4:
			await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png("%s/cast_%s.png" % [dir, s[0]])
	get_tree().quit()

extends Node3D
## City beauty shots without gameplay. `-- --shots=/abs/dir [--only=name,name]`

const VIEWS := {  # position, target, fov, hour, rain
	"main_south": [Vector3(3.2, 1.75, 34), Vector3(0.5, 5.0, -20), 62.0, 16.4, 0.0],
	"main_north": [Vector3(-3.0, 1.75, -30), Vector3(0, 4.2, 30), 62.0, 8.6, 0.0],
	"station_road": [Vector3(20, 1.8, 2.6), Vector3(80, 4.0, -1), 58.0, 16.8, 0.0],
	"chawl": [Vector3(38, 2.0, 3.8), Vector3(50, 6.4, -9), 62.0, 9.6, 0.0],
	"maidan": [Vector3(-16, 1.9, 20), Vector3(-44, 3.0, 50), 60.0, 17.3, 0.0],
	"market": [Vector3(31, 1.8, 22), Vector3(54, 1.5, 40), 60.0, 11.0, 0.0],
	"temple": [Vector3(41, 1.8, 79), Vector3(46.5, 4.6, 62), 60.0, 18.0, 0.0],
	"irani": [Vector3(2, 1.8, 3.5), Vector3(17, 5.2, -14), 64.0, 9.0, 0.0],
	"monsoon": [Vector3(4.0, 1.75, 22), Vector3(0.5, 3.6, -16), 62.0, 17.2, 1.0],
	"night": [Vector3(-3.6, 1.75, 16), Vector3(6, 4.0, -14), 64.0, 20.6, 0.0],
	"night_rain": [Vector3(22, 1.75, 3.2), Vector3(60, 3.6, -3), 60.0, 20.6, 0.9],
	"platform": [Vector3(109, 2.9, 22), Vector3(112, 2.4, -20), 64.0, 8.2, 0.0],
	"college": [Vector3(-27, 1.9, -108), Vector3(-39, 8.0, -165), 66.0, 9.4, 0.0],
	"garden": [Vector3(24, 1.9, -126), Vector3(48, 3.2, -150), 62.0, 16.8, 0.0],
	"koliwada": [Vector3(-114, 1.9, -116), Vector3(-160, 2.6, -117.5), 62.0, 8.4, 0.0],
	"fishyard": [Vector3(-139, 1.9, -150), Vector3(-158, 2.0, -164), 62.0, 8.0, 0.0],
	"shore": [Vector3(-220, 1.9, -128), Vector3(-233, 1.0, -165), 64.0, 17.8, 0.0],
	"promenade": [Vector3(-213, 1.9, 10), Vector3(-212, 2.4, -50), 64.0, 18.1, 0.0],
	"bazaar": [Vector3(-104, 1.8, 33.2), Vector3(-150, 2.4, 33.6), 66.0, 12.0, 0.0],
	"wadi": [Vector3(-118, 1.9, 163), Vector3(-146, 3.0, 146), 64.0, 17.2, 0.0],
	"mill": [Vector3(-9, 1.8, 124), Vector3(-30, 8.0, 160), 70.0, 16.6, 0.0],
	"office": [Vector3(62, 1.9, 112), Vector3(44, 16.0, 170), 74.0, 17.6, 0.0],
	"aerial_west": [Vector3(-260, 70, 120), Vector3(-120, 0, -30), 56.0, 16.6, 0.0],
	"aerial_north": [Vector3(40, 80, -30), Vector3(-40, 0, -170), 56.0, 16.6, 0.0],
	"aerial": [Vector3(-70, 62, 96), Vector3(8, 0, -8), 52.0, 16.6, 0.0],
}


func _ready() -> void:
	CityPaint.apply(get_tree())
	$Atmosphere.add_to_group(&"atmosphere")
	Quality.apply()
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--shots="):
			_run.call_deferred(arg.trim_prefix("--shots="))


func _run(dir: String) -> void:
	DirAccess.make_dir_recursive_absolute(dir)
	var only: PackedStringArray = []
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--only="):
			only = arg.trim_prefix("--only=").split(",")
	var cam: Camera3D = $Camera
	var air: Atmosphere = $Atmosphere
	for key: String in VIEWS:
		if only.size() and key not in only:
			continue
		var v: Array = VIEWS[key]
		cam.fov = v[2]
		cam.look_at_from_position(v[0], v[1])
		air.set_now(v[3], v[4], 0.4 if v[4] == 0.0 else 1.0, v[4])
		for i in 50:
			await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png("%s/city_%s.png" % [dir, key])
		print("VIEW %s fps %d draws %d prims %d" % [key, Engine.get_frames_per_second(), RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME),
			RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME)])
	get_tree().quit()

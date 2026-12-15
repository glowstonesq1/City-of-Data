class_name Player
extends CharacterBody3D
## The player on foot and at the wheel. Movement is camera-relative; the Actor child is only the visible body.

signal prompt_changed(target: Interactable, vehicle: Node3D)

enum Mode { WALK, DRIVE, BUSY }

const WALK := 1.7
const JOG := 3.9
const SPRINT := 6.1
const JUMP := 4.9
const STEP := 0.34

var mode := Mode.WALK
var actor: Actor
var vehicle: Drivable
var carrying: Node3D
var target: Interactable
var near_vehicle: Node3D
var _air := 0.0
var _landing := 0.0
var _stride := 0.0
var _scan := 0.0
var _prop: BoneAttachment3D

@onready var rig: CameraRig = $CameraRig


func _ready() -> void:
	Game.player = self
	floor_snap_length = 0.35
	collision_layer = 2
	collision_mask = 1 | 4
	var body := CollisionShape3D.new()
	var capsule := CapsuleShape3D.new()
	capsule.radius = 0.27
	capsule.height = 1.72 - STEP
	body.shape = capsule
	body.position.y = STEP + capsule.height / 2.0
	add_child(body)
	var foot := CollisionShape3D.new()  # a ray that rides up kerbs and steps
	var ray := SeparationRayShape3D.new()
	ray.length = STEP + 0.27
	foot.shape = ray
	foot.position.y = STEP + 0.27
	foot.rotation_degrees.x = 90
	add_child(foot)
	dress()


func dress() -> void:
	var heading := actor.rotation.y if actor else PI
	if actor:
		actor.queue_free()
	actor = Actor.new()
	actor.cast_id = Game.cast_id
	add_child(actor)
	actor.rotation.y = heading
	actor.apply_style(Game.style)



func _physics_process(delta: float) -> void:
	match mode:
		Mode.WALK:
			_walk(delta)
		Mode.DRIVE:
			_drive()
		Mode.BUSY:
			velocity.x = move_toward(velocity.x, 0, delta * 12)
			velocity.z = move_toward(velocity.z, 0, delta * 12)
			velocity.y = -2.0 if is_on_floor() else velocity.y - 14.0 * delta
			move_and_slide()
	_scan -= delta
	if _scan <= 0.0:
		_scan = 0.12
		_find_targets()


func _walk(delta: float) -> void:
	var stick := Vector2.ZERO if Game.asking else Controls.move()
	var dir := Vector3(stick.x, 0, stick.y).rotated(Vector3.UP, rig.yaw)
	var top := SPRINT if Controls.held("sprint") else (JOG if stick.length() > 0.72 else WALK)
	if carrying:
		top = minf(top, JOG)
	if Game.pulse.water > 0.15 and Vector2(global_position.x - Game.plan.flood[0], global_position.z - Game.plan.flood[1]).length() < Game.plan.flood[2]:
		top *= lerpf(1.0, 0.42, Game.pulse.water)  # knee deep
	var speed := top * stick.length()
	var grounded := is_on_floor()
	var grip := (11.0 if grounded else 2.6) * lerpf(1.0, 0.72, Game.pulse.rain)  # wet tiles
	var flat := Vector3(velocity.x, 0, velocity.z).lerp(dir.normalized() * speed, 1.0 - exp(-grip * delta))
	velocity.x = flat.x
	velocity.z = flat.z
	if grounded:
		if _air > 0.38:
			_landing = 0.28
			actor.play(&"jump_land", 0.06, 2.2)
		_air = 0.0
		velocity.y = -1.0
		_stride += flat.length() * delta
		if _stride > lerpf(0.72, 1.35, clampf((flat.length() - WALK) / (SPRINT - WALK), 0.0, 1.0)):
			_stride = 0.0
			Sound.footstep(global_position)
	else:
		_air += delta
		velocity.y -= 14.5 * delta
	if Input.is_action_just_pressed("jump") and _air < 0.12 and not carrying and not Game.asking:
		velocity.y = JUMP
		_air = 0.2
		actor.play(&"jump_start", 0.05, 2.4)
	move_and_slide()
	if global_position.y < -6.0:
		global_position = Game.spot("home")
	if flat.length() > 0.2:
		var face := atan2(flat.x, flat.z)
		actor.rotation.y = lerp_angle(actor.rotation.y, face, 1.0 - exp(-12.0 * delta))
	_landing -= delta
	if _air > 0.22:
		if velocity.y < 1.5:
			actor.play(&"jump_air", 0.2)
	elif _landing <= 0.0:
		actor.locomote(flat.length(), &"carry" if carrying else &"walk")


func _drive() -> void:
	global_position = vehicle.seat_position()
	actor.global_rotation.y = vehicle.global_rotation.y
	velocity = vehicle.velocity


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("interact") and mode == Mode.WALK and target and not Game.asking:
		target.action.call()
		get_viewport().set_input_as_handled()
	elif event.is_action_pressed("vehicle") and not Game.asking:
		if mode == Mode.DRIVE:
			leave_vehicle()
		elif mode == Mode.WALK and near_vehicle and not carrying:
			enter_vehicle(near_vehicle)


func _find_targets() -> void:
	var best: Interactable = null
	var best_score := INF
	near_vehicle = null
	if mode == Mode.WALK:
		var facing := actor.global_basis.z
		for i: Interactable in get_tree().get_nodes_in_group(&"interactables"):
			var to := i.global_position - global_position
			to.y = 0
			var d := to.length()
			if d > i.radius or not i.can_use():
				continue
			var score := d - i.pull - 0.6 * facing.dot(to.normalized() if d > 0.01 else facing)
			if score < best_score:
				best_score = score
				best = i
		var closest := 2.6
		for v: Node3D in get_tree().get_nodes_in_group(&"parked"):
			var d := v.global_position.distance_to(global_position)
			if d < closest:
				closest = d
				near_vehicle = v
	target = best  # never compare with the old one: it may have been freed by the mission that owned it
	prompt_changed.emit(target, near_vehicle)


func enter_vehicle(parked: Node3D) -> void:
	vehicle = parked if parked is Drivable else Drivable.claim(parked)
	vehicle.remove_from_group(&"parked")
	vehicle.driver = self
	mode = Mode.DRIVE
	for c in get_children():
		if c is CollisionShape3D:
			c.disabled = true
	actor.play(&"drive", 0.25)
	rig.follow_vehicle(vehicle)
	Sound.play("door", global_position)


func leave_vehicle() -> void:
	if vehicle.velocity.length() > 4.0:
		Game.toast.emit("Slow down first. This is not a film.")
		return
	var out := vehicle.exit_position()
	vehicle.driver = null
	vehicle.add_to_group(&"parked")
	vehicle = null
	for c in get_children():
		if c is CollisionShape3D:
			c.disabled = false
	global_position = out
	velocity = Vector3.ZERO
	mode = Mode.WALK
	actor.position = Vector3.ZERO
	rig.follow_vehicle(null)
	Sound.play("door", global_position)


func pick_up(prop: Node3D) -> void:
	put_down()
	carrying = prop
	add_child(prop)
	prop.position = actor.basis * Vector3(0, 1.02, 0.42)


func put_down() -> void:
	if carrying:
		carrying.queue_free()
		carrying = null


func _process(_delta: float) -> void:
	if carrying:
		carrying.position = actor.basis * Vector3(0, 1.05, 0.40)
		carrying.rotation.y = actor.rotation.y


func hold_in_hand(prop: Node3D) -> void:
	empty_hand()
	if prop:
		_prop = actor.hold(prop)


func empty_hand() -> void:
	if _prop:
		_prop.queue_free()
		_prop = null

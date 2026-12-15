class_name StreetLamp
extends Node3D
## Municipal street lamp. Set [member lit] to switch the sodium lantern on or off.

const LIT_EMISSION := 7.0

static var _lit_glass: StandardMaterial3D
static var _dark_glass: StandardMaterial3D

@export var lit := false:
	set(value):
		lit = value
		if is_node_ready():
			_apply()

@onready var _lens: MeshInstance3D = $Model/StreetLamp_Lens
@onready var _light: SpotLight3D = $Light


func _ready() -> void:
	_light.position = ($Model/LightSocket as Node3D).position
	if _lit_glass == null:  # shared by every lamp so a street of them still batches
		var source: StandardMaterial3D = _lens.mesh.surface_get_material(0)
		_lit_glass = source.duplicate()
		_lit_glass.emission_energy_multiplier = LIT_EMISSION
		_dark_glass = source.duplicate()
		_dark_glass.emission_enabled = false
	_apply()


func _apply() -> void:
	_light.visible = lit
	_lens.set_surface_override_material(0, _lit_glass if lit else _dark_glass)

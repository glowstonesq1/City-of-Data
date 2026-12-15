class_name Interactable
extends Node3D
## Something the player can use. Create with Interactable.make(); the player finds it through the group.

var label := ""
var radius := 1.9
var pull := 0.0  ## story prompts win over everyday ones standing in the same spot
var action: Callable
var available: Callable


static func make(parent: Node3D, at: Vector3, text: String, on_use: Callable, reach := 1.9, when := Callable()) -> Interactable:
	var i := Interactable.new()
	i.label = text
	i.action = on_use
	i.radius = reach
	i.available = when
	parent.add_child(i)
	i.global_position = at
	i.add_to_group(&"interactables")
	return i


func can_use() -> bool:
	return is_visible_in_tree() and (not available.is_valid() or available.call())

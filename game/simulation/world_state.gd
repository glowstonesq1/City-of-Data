class_name WorldState
extends RefCounted
## What has happened, and what it changed. Every story writes here; the Pulse, the crowd and every other story read it.

signal changed(flag: String)

var flags := {}  ## name -> {"value": Variant, "day": int}
var trust := 0.5  ## how the neighbourhood feels about the player, 0..1
var day := 1  ## kept in step by the session, so memories know how old they are


func mark(flag: String, value: Variant = true) -> void:
	flags[flag] = {"value": value, "day": day}
	changed.emit(flag)


func clear(flag: String) -> void:
	if flags.erase(flag):
		changed.emit(flag)


func has(flag: String) -> bool:
	return flags.has(flag)


func value(flag: String, otherwise: Variant = null) -> Variant:
	return flags[flag].value if flags.has(flag) else otherwise


func days_since(flag: String) -> int:
	return day - int(flags[flag].day) if flags.has(flag) else -1


func regard(by: float) -> void:
	trust = clampf(trust + by, 0.0, 1.0)


## The only place where a remembered event changes how the city runs.
func apply_to(pulse: PulseSim) -> void:
	pulse.drains = 1.0 if has("drains_clear") else 0.45


func to_dict() -> Dictionary:
	return {"flags": flags, "trust": trust}


func from_dict(d: Dictionary) -> void:
	trust = clampf(float(d.get("trust", 0.5)), 0.0, 1.0)
	flags = {}
	for k: Variant in d.get("flags", {}):
		var f: Variant = d.flags[k]
		if f is Dictionary and f.has("value"):
			flags[str(k)] = {"value": f.value, "day": int(f.get("day", 1))}

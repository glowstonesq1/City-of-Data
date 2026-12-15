class_name CityNotes
extends RefCounted
## Small true things about Mumbai, found by being somewhere. Every one has a source; see docs/research/mumbai-lives/sources.md.

static var _all := {}


static func all() -> Dictionary:
	if _all.is_empty():
		_all = JSON.parse_string(FileAccess.get_file_as_string("res://story/notes.json"))
	return _all

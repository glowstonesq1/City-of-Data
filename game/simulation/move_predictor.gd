class_name MovePredictor
extends RefCounted
## Guesses which way a raider goes next from the last two ways they went. Counting, nothing more: a second-order Markov chain.
## It is scored before it learns each move, so its accuracy is honest.

var counts := {}  ## "previous two moves" -> [left, straight, right]
var recent: Array[int] = [0, 0]
var hits := 0
var total := 0
var sides := [0, 0, 0]


func _key() -> String:
	return "%d%d" % recent


## -1 left, 0 straight, 1 right, and how sure it is (0.33 is no idea).
func guess() -> Array:
	var c: Array = counts.get(_key(), sides)
	var n: int = c[0] + c[1] + c[2]
	if n < 2:
		return [0, 0.33]
	var best := 0
	for i in 3:
		if c[i] > c[best]:
			best = i
	return [best - 1, (c[best] + 1.0) / (n + 3.0)]


func observe(move: int) -> void:
	if total > 0 or sides != [0, 0, 0]:
		total += 1
		hits += 1 if guess()[0] == move else 0
	var row: Array = counts.get_or_add(_key(), [0, 0, 0])
	row[move + 1] += 1
	sides[move + 1] += 1
	recent = [recent[1], move]


func accuracy() -> float:
	return float(hits) / total if total else 0.0

class_name KiranaSim
extends RefCounted
## Kaka's evening trade, six to ten. What people want depends on rain, but also on whether they can reach the shop at all,
## and that second part is what his ledger has never seen.

const GOODS := {  # what an ordinary dry evening takes, extra per unit of rain, cost, price, what an unsold one is still worth
	"bread": {"base": 44.0, "rain": 46.0, "cost": 22, "price": 30, "keep": 4, "name": "Bread"},
	"milk": {"base": 58.0, "rain": 26.0, "cost": 26, "price": 32, "keep": 10, "name": "Milk"},
	"umbrella": {"base": 2.0, "rain": 34.0, "cost": 110, "price": 180, "keep": 100, "name": "Umbrellas"},
}

var rng := RandomNumberGenerator.new()
var models := {}  ## item -> DemandModel


func _init(seed_value := 31) -> void:
	rng.seed = seed_value


## Expected customers for one thing over the evening. water is how deep Khadda Chowk stands, 0..1.
static func demand(item: String, rain: float, water: float, weekend: bool) -> float:
	var g: Dictionary = GOODS[item]
	var want: float = (g.base + g.rain * rain) * (1.15 if weekend else 1.0)
	return want * (1.0 - 0.62 * smoothstep(0.15, 0.8, water))  # nobody wades for bread


## Six weeks of evenings in the ledger. It rained on many of them. The road never went under.
func ledger(days := 42) -> Dictionary:
	var out := {}
	for item: String in GOODS:
		out[item] = []
	for d in days:
		var rain := 0.0 if rng.randf() < 0.45 else rng.randf_range(0.1, 0.6)
		var weekend := d % 7 > 4
		for item: String in GOODS:
			out[item].append({"rain": rain, "match": 0.0, "weekend": 1.0 if weekend else 0.0, "sold": maxf(0.0, roundf(demand(item, rain, 0.0, weekend) + rng.randfn(0.0, 3.0 if item != "umbrella" else 1.0))), "lost": 0.0})
	return out


func learn(book: Dictionary) -> void:
	for item: String in GOODS:
		models[item] = DemandModel.new()
		models[item].fit(book[item])


## Four ways to guess one item.
func guesses(item: String, book: Dictionary, forecast: float, weekend: bool) -> Dictionary:
	var total := 0.0
	for r: Dictionary in book[item]:
		total += r.sold
	var g: Dictionary = GOODS[item]
	return {
		"average": roundf(total / book[item].size()),
		"model": roundf(models[item].predict({"rain": forecast, "match": 0.0, "weekend": 1.0 if weekend else 0.0})),
		"kaka": roundf(g.base * (1.0 if forecast < 0.15 else 1.35) + (14.0 if item == "umbrella" and forecast >= 0.15 else 0.0)),  # his rule: if it looks like rain, a third more, and a dozen umbrellas
	}


static func settle(item: String, ordered: float, wanted: float) -> Dictionary:
	var g: Dictionary = GOODS[item]
	var sold := minf(ordered, wanted)
	var left := ordered - sold
	return {"ordered": ordered, "wanted": wanted, "sold": sold, "left": left, "missed": maxf(0.0, wanted - ordered), "profit": sold * (g.price - g.cost) - left * (g.cost - g.keep)}

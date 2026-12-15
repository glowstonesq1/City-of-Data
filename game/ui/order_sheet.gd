class_name OrderSheet
extends Bench
## Kaka's order for tonight. Three goods, the guesses beside them, and plus and minus.

var shop: KiranaSim
var book: Dictionary
var forecast := 0.0
var weekend := false
var show_model := true
var budget := 6000
var _amount := {}
var _cells := {}
var _total: Label
var _send: Button


func _ready() -> void:
	super._ready()
	text("Tonight's order", 26, true, Look.RED)
	text("Radio: %s this evening. Budget ₹%d. Unsold bread is worth almost nothing tomorrow." % ["heavy rain" if forecast > 0.45 else ("some rain" if forecast > 0.12 else "dry"), budget])
	for item: String in KiranaSim.GOODS:
		var g: Dictionary = KiranaSim.GOODS[item]
		var guess := shop.guesses(item, book, forecast, weekend)
		_amount[item] = int(guess.average)
		var line := "%s    cost ₹%d, sells ₹%d" % [g.name, g.cost, g.price]
		text(line, 19, true)
		var says := "Notebook average %d    Kaka's stomach %d" % [guess.average, guess.kaka]
		if show_model:
			says += "    Nephew's laptop %d (usually off by %d)" % [guess.model, maxi(1, roundi(shop.models[item].train_error))]
		text(says, 15, false, Color(Look.INK, 0.75))
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 8)
		body.add_child(row)
		for by: int in [-10, -2]:
			button(str(by), _change.bind(item, by), row)
		var cell := Look.label("", 26, Look.INK, true)
		cell.custom_minimum_size.x = 84
		cell.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		row.add_child(cell)
		_cells[item] = cell
		for by: int in [2, 10]:
			button("+%d" % by, _change.bind(item, by), row)
	_total = text("", 18, true)
	_send = button("That's the order", func() -> void:
		choice = _amount
		done())
	_show()


func _change(item: String, by: int) -> void:
	_amount[item] = clampi(_amount[item] + by, 0, 160)
	_show()


func cost() -> int:
	var c := 0
	for item: String in _amount:
		c += _amount[item] * int(KiranaSim.GOODS[item].cost)
	return c


func _show() -> void:
	for item: String in _cells:
		_cells[item].text = str(_amount[item])
	_total.text = "Total ₹%d of ₹%d%s" % [cost(), budget, "   too much" if cost() > budget else ""]
	_total.add_theme_color_override("font_color", Look.RED if cost() > budget else Look.INK)
	_send.disabled = cost() > budget

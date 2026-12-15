class_name Chart
extends Control
## Two honest charts: labelled horizontal bars from zero, and a filled line over the day.

var bars: Array = []  ## [label, value, colour]
var unit := ""
var decimals := 0
var series: Array[float] = []
var marker := -1.0
var title := ""


func _draw() -> void:
	var f := Look.regular()
	if bars:
		var top := 1.0
		for b: Array in bars:
			top = maxf(top, absf(b[1]))
		var h := size.y / bars.size()
		var left := minf(230.0, size.x * 0.34)
		for i in bars.size():
			var b: Array = bars[i]
			var y := h * i
			draw_string(f, Vector2(0, y + h * 0.5 + 6), b[0], HORIZONTAL_ALIGNMENT_LEFT, left - 10, 17, Look.CREAM)
			var w: float = absf(b[1]) / top * (size.x - left - 170.0)
			draw_rect(Rect2(left, y + h * 0.22, maxf(2.0, w), h * 0.56), b[2])
			draw_string(Look.bold(), Vector2(left + w + 10, y + h * 0.5 + 6), ("%." + str(decimals) + "f%s") % [b[1], unit], HORIZONTAL_ALIGNMENT_LEFT, -1, 17, Look.CREAM)
	if series:
		draw_string(f, Vector2(0, 16), title, HORIZONTAL_ALIGNMENT_LEFT, -1, 15, Color(Look.CREAM, 0.7))
		var base := size.y - 20
		var tall := size.y - 48
		var pts := PackedVector2Array([Vector2(0, base)])
		for i in series.size():
			pts.append(Vector2(size.x * i / (series.size() - 1), base - tall * clampf(series[i], 0.004, 1.0)))
		pts.append(Vector2(size.x, base))
		draw_colored_polygon(pts, Color("5b8fc9", 0.55))
		draw_polyline(pts.slice(1, -1), Color("a9d0ff"), 2.0, true)
		for h in [0, 6, 12, 18, 23]:
			draw_string(f, Vector2(size.x * h / 23.0 - 8, size.y - 3), "%d" % h, HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Color(Look.CREAM, 0.6))
		if marker >= 0:
			var x := size.x * marker / 23.0
			draw_line(Vector2(x, base - tall), Vector2(x, base), Look.MARIGOLD, 2.0)

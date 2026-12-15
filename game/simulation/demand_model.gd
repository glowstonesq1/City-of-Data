class_name DemandModel
extends RefCounted
## Ordinary least squares, solved by normal equations with a little ridge. This is the real model behind the
## vada pav mission: it learns from the stall's own sales history and it is wrong when the forecast is wrong.

const FEATURES: Array[String] = ["always", "rain", "match", "weekend"]

var weights: Array[float] = []
var train_error := 0.0
var rows := 0


static func features_of(record: Dictionary) -> Array[float]:
	return [1.0, float(record.rain), float(record["match"]), float(record.weekend)]


## Each record needs sold, lost, rain, match, weekend. Demand is what people asked for, not just what was sold.
func fit(history: Array, ridge := 0.05) -> bool:
	rows = history.size()
	if rows < 3:
		return false
	var n := FEATURES.size()
	var a: Array = []
	for i in n:
		var row: Array[float] = []
		row.resize(n + 1)
		row.fill(0.0)
		row[i] = ridge if i > 0 else 0.0
		a.append(row)
	for record: Dictionary in history:
		var x := features_of(record)
		var y := float(record.sold) + float(record.lost)
		for i in n:
			for j in n:
				a[i][j] += x[i] * x[j]
			a[i][n] += x[i] * y
	for c in n:  # Gauss-Jordan with pivoting
		var best := c
		for r in range(c + 1, n):
			if absf(a[r][c]) > absf(a[best][c]):
				best = r
		if absf(a[best][c]) < 1e-9:
			return false
		var swap: Variant = a[c]
		a[c] = a[best]
		a[best] = swap
		var pivot: float = a[c][c]
		for j in range(c, n + 1):
			a[c][j] /= pivot
		for r in n:
			if r != c:
				var f: float = a[r][c]
				for j in range(c, n + 1):
					a[r][j] -= f * a[c][j]
	weights.clear()
	for i in n:
		weights.append(a[i][n])
	train_error = 0.0
	for record: Dictionary in history:
		train_error += absf(predict(record) - float(record.sold) - float(record.lost))
	train_error /= rows
	return true


func predict(record: Dictionary) -> float:
	var total := 0.0
	var x := features_of(record)
	for i in weights.size():
		total += weights[i] * x[i]
	return maxf(0.0, total)

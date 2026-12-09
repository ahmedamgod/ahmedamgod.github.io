extends Node
# Saved progress (user://progress.json): level, round, missed words, per-word stats,
# coins, wins, kills. Spaced repetition: each word has a "box" 0..5 (0 = weak).

const PATH = "user://progress.json"
const MAX_BOX = 5
var data = {}

func _ready():
	load_data()

func defaults():
	return {"level": 1, "round": 1, "pending": [], "stats": {}, "coins": 0, "wins": 0,
		"kills": 0, "matches": 0, "best_rank": 0, "name": "Ahmed"}

func load_data():
	data = defaults()
	var f = File.new()
	if f.file_exists(PATH) and f.open(PATH, File.READ) == OK:
		var r = JSON.parse(f.get_as_text())
		f.close()
		if r.error == OK and typeof(r.result) == TYPE_DICTIONARY:
			for k in r.result:
				data[k] = r.result[k]
	data["level"] = int(data["level"])
	data["round"] = int(data["round"])

func save():
	var f = File.new()
	if f.open(PATH, File.WRITE) == OK:
		f.store_string(JSON.print(data))
		f.close()

func reset():
	data = defaults()
	save()

func stat(id):
	if not data["stats"].has(id):
		data["stats"][id] = {"seen": 0, "ok": 0, "bad": 0, "box": 0, "learned": false}
	return data["stats"][id]

func record(id, correct):
	var s = stat(id)
	s["seen"] += 1
	if correct:
		s["ok"] += 1
		s["box"] = min(MAX_BOX, s["box"] + 1)
	else:
		s["bad"] += 1
		s["box"] = 0

func learned_count():
	var n = 0
	for id in data["stats"]:
		if data["stats"][id]["learned"]:
			n += 1
	return n

func complete_round(learned, missed):
	for id in learned:
		stat(id)["learned"] = true
		data["pending"].erase(id)
	for id in missed:
		if not data["pending"].has(id):
			data["pending"].append(id)
	data["round"] += 1
	if data["round"] > 5:  # round 6 (boss) comes in a later update
		data["round"] = 1
		if data["level"] < Words.max_level():
			data["level"] += 1
	save()

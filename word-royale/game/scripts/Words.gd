extends Node
# All words from res://data/words.json (add words there, no code changes needed).

var all = []
var by_id = {}
var _tex = {}
var _snd = {}

func _ready():
	var f = File.new()
	if f.open("res://data/words.json", File.READ) != OK:
		push_error("data/words.json not found")
		return
	var res = JSON.parse(f.get_as_text())
	f.close()
	if res.error != OK:
		push_error("words.json error line %d: %s" % [res.error_line, res.error_string])
		return
	for w in res.result["words"]:
		if not w.has("word") or str(w["word"]) == "":
			continue
		w["level"] = int(w.get("level", 1))
		w["round"] = int(w.get("round", 1))
		if not w.has("id") or w["id"] == "":
			w["id"] = "L%d_%s" % [w["level"], str(w["word"]).to_lower()]
		if by_id.has(w["id"]):
			continue
		by_id[w["id"]] = w
		all.append(w)

func by(id):
	return by_id.get(id)

func round_words(level, rnd):
	var out = []
	for w in all:
		if w["level"] == level and w["round"] == rnd:
			out.append(w)
	return out

func level_words(level):
	var out = []
	for w in all:
		if w["level"] == level:
			out.append(w)
	return out

func max_level():
	var m = 1
	for w in all:
		m = max(m, w["level"])
	return m

func image(w):
	var p = w.get("imagePath", "")
	if p == "":
		return null
	if not _tex.has(p):
		_tex[p] = load(p) if ResourceLoader.exists(p) else null
	return _tex[p]

func audio(w):
	var p = w.get("audioPath", "")
	if p == "":
		return null
	if not _snd.has(p):
		_snd[p] = load(p) if ResourceLoader.exists(p) else null
	return _snd[p]

extends Node
# The current round: its words (new + missed ones), quiz result, and the match result.

const MAX_REVIEW = 6
const PASS_RATIO = 0.7
const MIN_APPEARANCES = 4   # every round word is asked at least 4 times per round (quiz + match + practice)
const MAX_PRACTICE = 16     # but the practice after the match is never longer than this

var level = 1
var rnd = 1
var new_words = []
var review_words = []
var words = []
var prepared = false
var quiz_passed = false

# match results (filled by the Match scene)
var asked = {}       # id -> times asked this match
var right = {}       # id -> correct answers this match
var result = {}

func prepare(force = false):
	var p = Progress.data
	if prepared and not force and level == p["level"] and rnd == p["round"]:
		return
	level = p["level"]
	rnd = p["round"]
	quiz_passed = false
	new_words = Words.round_words(level, rnd)
	if new_words.empty():
		p["level"] = 1
		p["round"] = 1
		level = 1
		rnd = 1
		new_words = Words.round_words(1, 1)
	var missed = []
	for id in p["pending"]:
		var w = Words.by(id)
		if w != null and not new_words.has(w):
			missed.append(w)
	missed.sort_custom(self, "_weaker")
	review_words = missed.slice(0, min(MAX_REVIEW, missed.size()) - 1) if missed.size() > 0 else []
	words = review_words + new_words
	prepared = true
	asked = {}
	right = {}
	for w in words:
		asked[w["id"]] = 0
		right[w["id"]] = 0

func _weaker(a, b):
	return Progress.stat(a["id"])["box"] < Progress.stat(b["id"])["box"]

func is_review(w):
	return review_words.has(w)

func pass_score(n):
	return int(ceil(n * PASS_RATIO))

func start_match():
	result = {}

func count_answer(w, ok):
	asked[w["id"]] = asked.get(w["id"], 0) + 1
	if ok:
		right[w["id"]] = right.get(w["id"], 0) + 1
	Progress.record(w["id"], ok)

# Words still under 4 appearances (for the end-of-match practice).
func missing_practice():
	var list = []
	for need in range(1, MIN_APPEARANCES + 1):   # first the words asked least
		for w in words:
			if asked.get(w["id"], 0) < need and list.size() < MAX_PRACTICE:
				list.append(w)
	return list

# Learned = answered correctly most of the times; missed = the rest.
func split_learned():
	var learned = []
	var missed = []
	for w in words:
		var a = asked.get(w["id"], 0)
		if a > 0 and right.get(w["id"], 0) * 2 > a:
			learned.append(w)
		else:
			missed.append(w)
	return [learned, missed]

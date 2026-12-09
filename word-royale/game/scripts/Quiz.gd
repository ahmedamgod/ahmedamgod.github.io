extends Node
# Makes questions about the round's words. Types rotate: meaning, image, audio, fill, reverse.
# "spell" (build the word from letters) is the hard type used by airdrops.

const ROTATION = ["meaning", "image", "audio", "fill", "reverse"]
const BLANK = "_____"
var counter = 0

func _ready():
	randomize()

func _re(word):
	var r = RegEx.new()
	r.compile("(?i)\\b" + word + "\\b")
	return r

func sentence_blank(w):
	var s = str(w.get("sentence", ""))
	if s == "":
		return null
	var r = _re(w["word"])
	if r.search(s) == null:
		return null
	return r.sub(s, BLANK, true)

func next_type():
	counter += 1
	return ROTATION[counter % ROTATION.size()]

func _possible(w, t):
	if t == "image" and Words.image(w) == null:
		t = "fill"
	if t == "fill" and sentence_blank(w) == null:
		t = "reverse"
	if t == "audio" and Words.audio(w) == null:
		t = "meaning"
	return t

# The word asked the fewest times in this match (so every word reaches 4 appearances).
func pick_word(words = null):
	if words == null:
		words = Session.words
	var best = []
	var low = 999999
	for w in words:
		var n = Session.asked.get(w["id"], 0)
		if n < low:
			low = n
			best = [w]
		elif n == low:
			best.append(w)
	return best[randi() % best.size()] if best.size() > 0 else null

func make(w, type = "", pool = null):
	if type == "":
		type = next_type()
	if pool == null:
		pool = Session.words
	if type != "spell":
		type = _possible(w, type)
	var q = {"type": type, "word": w, "prompt": "", "ins": "", "options": [], "correct": 0,
		"image": false, "audio": false}
	var arabic_answers = false
	match type:
		"meaning":
			q.prompt = w["word"]
			q.ins = "What does it mean?  ما معناها؟"
			q.audio = true
			arabic_answers = true
		"reverse":
			q.prompt = w["arabic"]
			q.ins = "Choose the English word  اختار الكلمة"
		"audio":
			q.prompt = ""
			q.ins = "Listen and choose  اسمع واختار"
			q.audio = true
		"image":
			q.ins = "What is this?  إيه ده؟"
			q.image = true
		"fill":
			q.prompt = sentence_blank(w)
			q.ins = "Fill the missing word  كمّل الجملة"
		"spell":
			q.prompt = w["arabic"]
			q.ins = "Spell the word!  اكتب الكلمة بالحروف"
			q.audio = true
			q.image = true
			var letters = []
			for i in w["word"].length():
				letters.append(w["word"][i])
			# add 2 decoy letters
			var abc = "abcdefghijklmnoprstuwy"
			for i in 2:
				letters.append(abc[randi() % abc.length()])
			letters.shuffle()
			q.options = letters
			return q
	var others = _distractors(w, pool, 3, arabic_answers)
	others.append(w)
	others.shuffle()
	for o in others:
		q.options.append(o["arabic"] if arabic_answers else o["word"])
	q.correct = others.find(w)
	return q

func _distractors(target, pool, n, arabic):
	var res = []
	var seen = {}
	seen[target["arabic"] if arabic else target["word"]] = true
	var sources = [pool.duplicate(), Words.level_words(target["level"]), Words.all.duplicate()]
	for src in sources:
		src.shuffle()
		for w in src:
			if res.size() >= n:
				return res
			var t = w["arabic"] if arabic else w["word"]
			if w == target or seen.has(t):
				continue
			seen[t] = true
			res.append(w)
	return res

# Mini quiz: review words first (up to half), then new words; each word once.
func make_quiz(review, fresh, count):
	var r = review.duplicate()
	var f = fresh.duplicate()
	r.shuffle()
	f.shuffle()
	var picked = []
	for w in r:
		if picked.size() < count / 2:
			picked.append(w)
	for w in f:
		if picked.size() < count:
			picked.append(w)
	for w in r:
		if picked.size() < count and not picked.has(w):
			picked.append(w)
	picked.shuffle()
	var list = []
	var start = randi() % ROTATION.size()
	for i in picked.size():
		list.append(make(picked[i], ROTATION[(start + i) % ROTATION.size()], review + fresh))
	return list

extends Spatial
# After the match: first a quick practice so every round word was asked at least 4 times,
# then the results: rank, kills, learned words, missed words (they come back next round), coins.

const QuestionPanel = preload("res://scripts/ui/QuestionPanel.gd")
var layer
var root
var practice = []
var pi = 0
var head

func _ready():
	layer = CanvasLayer.new()
	add_child(layer)
	root = UI.screen_root(layer)
	UI.gradient_bg(root)
	practice = Session.missing_practice()
	practice.shuffle()
	head = UI.label("", 30, UI.WHITE)
	UI.add(root, head, 0, 0, 1, 0.06)
	if practice.empty():
		_summary()
	else:
		_next()

func _next():
	if pi >= practice.size():
		head.text = ""
		_summary()
		return
	UI.set_text(head, "PRACTICE  %d / %d   -   every word 4 times  كل كلمة 4 مرات" % [pi + 1, practice.size()])
	var q = Quiz.make(practice[pi], Quiz.next_type())
	var p = QuestionPanel.new().setup(q, false, 0.0, "PRACTICE", UI.BLUE)
	layer.add_child(p)
	p.connect("answered", self, "_answered", [q])

func _answered(ok, q):
	Session.count_answer(q.word, ok)
	pi += 1
	_next()

func _summary():
	var r = Session.result
	var split = Session.split_learned()
	var learned = split[0]
	var missed = split[1]
	var coins = r.get("kills", 0) * 10 + (100 if r.get("won", false) else 0) + max(0, r.get("players", 1) - r.get("rank", 1)) * 2 + r.get("correct", 0) * 2
	var d = Progress.data
	d["coins"] = d.get("coins", 0) + coins
	d["kills"] = d.get("kills", 0) + r.get("kills", 0)
	d["matches"] = d.get("matches", 0) + 1
	if r.get("won", false):
		d["wins"] = d.get("wins", 0) + 1
	var ids_l = []
	var ids_m = []
	for w in learned:
		ids_l.append(w["id"])
	for w in missed:
		ids_m.append(w["id"])
	Progress.complete_round(ids_l, ids_m)

	var card = UI.panel(Color(0.06, 0.08, 0.13, 0.92), 26, UI.GOLD)
	UI.add(root, card, 0.05, 0.07, 0.95, 0.95)
	var title = UI.label("WINNER WINNER, WORD DINNER!" if r.get("won", false) else "MATCH RESULTS", 54, UI.GOLD)
	UI.add(card, title, 0, 0.02, 1, 0.14)
	var stats = UI.label("Rank #%d / %d      Kills %d      Answers %d / %d      +%d coins" % [r.get("rank", 0), r.get("players", 0),
		r.get("kills", 0), r.get("correct", 0), r.get("answered", 0), coins], 32, UI.WHITE)
	UI.add(card, stats, 0, 0.14, 1, 0.23)
	var lh = UI.label("LEARNED  %d" % learned.size(), 32, UI.GREEN)
	UI.add(card, lh, 0.03, 0.25, 0.49, 0.33)
	var mh = UI.label("MISSED  %d  (next round)" % missed.size(), 32, UI.RED)
	UI.add(card, mh, 0.51, 0.25, 0.97, 0.33)
	var lt = ""
	for w in learned:
		lt += w["word"] + "  =  " + w["arabic"] + "\n"
	var mt = ""
	for w in missed:
		mt += w["word"] + "  =  " + w["arabic"] + "\n"
	var fs = 26 if max(learned.size(), missed.size()) <= 9 else (21 if max(learned.size(), missed.size()) <= 12 else 17)
	var ll = UI.label(lt.strip_edges(), fs, UI.WHITE)
	ll.valign = Label.VALIGN_TOP
	UI.add(card, ll, 0.03, 0.34, 0.49, 0.82)
	var ml = UI.label(mt.strip_edges(), fs, Color(1, 0.75, 0.7))
	ml.valign = Label.VALIGN_TOP
	UI.add(card, ml, 0.51, 0.34, 0.97, 0.82)
	var menu = UI.button("Menu", Color(0.25, 0.3, 0.4), 32)
	UI.add(card, menu, 0.05, 0.85, 0.3, 0.97)
	menu.connect("pressed", UI, "go", ["Menu"])
	var nxt = UI.button("NEXT ROUND  >", UI.ORANGE, 38)
	UI.add(card, nxt, 0.55, 0.85, 0.95, 0.97)
	nxt.connect("pressed", self, "_next_round")

func _next_round():
	Session.prepare(true)
	UI.go("Mission")

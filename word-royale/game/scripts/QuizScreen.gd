extends Spatial
# MINI QUIZ: 10 questions on the round's words. 7/10 -> enter the lobby, else back to the Mission.

const QuestionPanel = preload("res://scripts/ui/QuestionPanel.gd")
var questions = []
var i = 0
var score = 0
var wrong = []
var root
var head
var layer

func _ready():
	Session.prepare(true)
	questions = Quiz.make_quiz(Session.review_words, Session.new_words, 10)
	layer = CanvasLayer.new()
	add_child(layer)
	root = UI.screen_root(layer)
	UI.gradient_bg(root)
	head = UI.label("", 30, UI.WHITE)
	UI.add(root, head, 0, 0.0, 1, 0.06)
	_next()

func _next():
	if i >= questions.size():
		_result()
		return
	UI.set_text(head, "MINI QUIZ   Question %d / %d   Score %d   (need %d to enter the battle)" % [i + 1, questions.size(), score, Session.pass_score(questions.size())])
	var q = questions[i]
	var p = QuestionPanel.new().setup(q, false, 0.0, "MINI QUIZ", UI.GOLD)
	layer.add_child(p)
	p.connect("answered", self, "_answered", [q])

func _answered(ok, q):
	Session.count_answer(q.word, ok)
	if ok:
		score += 1
	else:
		wrong.append(q.word)
	i += 1
	_next()

func _result():
	head.text = ""
	Progress.save()
	var passed = score >= Session.pass_score(questions.size())
	Session.quiz_passed = passed
	var card = UI.panel(Color(0.98, 0.98, 1.0), 28, UI.GREEN if passed else UI.RED)
	UI.add(root, card, 0.15, 0.08, 0.85, 0.92)
	var h = UI.label("PASSED!  نجحت" if passed else "NOT YET  لسه", 64, UI.GREEN if passed else UI.RED)
	UI.add(card, h, 0, 0.03, 1, 0.2)
	var s = UI.label("Score: %d / %d" % [score, questions.size()], 44, UI.DARK)
	UI.add(card, s, 0, 0.2, 1, 0.32)
	var txt = "Perfect! You know all the words." if wrong.empty() else "Words to practice:"
	for w in wrong:
		txt += "\n" + w["word"] + "  =  " + w["arabic"]
	var l = UI.label(txt, 32, UI.DARK)
	UI.add(card, l, 0.05, 0.33, 0.95, 0.75)
	if passed:
		var b = UI.button("ENTER THE BATTLE  >", UI.ORANGE, 40)
		UI.add(card, b, 0.2, 0.78, 0.8, 0.95)
		b.connect("pressed", UI, "go", ["Lobby"])
	else:
		var n = UI.label("You need %d / %d. Study the words again!" % [Session.pass_score(questions.size()), questions.size()], 26, UI.GRAY)
		UI.add(card, n, 0, 0.7, 1, 0.78)
		var b = UI.button("<  Back to the Mission", UI.GOLD, 36)
		UI.add(card, b, 0.2, 0.8, 0.8, 0.95)
		b.connect("pressed", UI, "go", ["Mission"])

func _notification(what):
	if what == MainLoop.NOTIFICATION_WM_GO_BACK_REQUEST:
		UI.go("Mission")

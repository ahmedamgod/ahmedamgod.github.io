extends Spatial
# MISSION: this round's words as flashcards (picture, word, voice, meaning, example).

var index = 0
var back = false
var seen = []
var root
var card
var word_l
var ar_l
var sen_l
var hint_l
var pic
var badge
var badge_l
var count_l
var seen_l
var start_b
var prev_b
var next_b
var _press = Vector2.ZERO
var _flipping = false

func _ready():
	Session.prepare()
	for w in Session.words:
		seen.append(false)
	var layer = CanvasLayer.new()
	add_child(layer)
	root = UI.screen_root(layer)
	UI.gradient_bg(root)
	var lvl = UI.label("LEVEL %d  -  ROUND %d" % [Session.level, Session.rnd], 34, UI.GOLD, Label.ALIGN_LEFT)
	UI.add(root, lvl, 0.03, 0.02, 0.4, 0.1)
	var title = UI.label("MISSION: memorize these words", 38, UI.WHITE)
	UI.add(root, title, 0.25, 0.015, 0.75, 0.1)
	var sub = UI.label("احفظ الكلمات دي قبل المعركة", 30, UI.GOLD)
	UI.add(root, sub, 0.25, 0.09, 0.75, 0.16)
	count_l = UI.label("", 36, UI.WHITE, Label.ALIGN_RIGHT)
	UI.add(root, count_l, 0.75, 0.02, 0.97, 0.1)

	card = UI.panel(Color(0.98, 0.98, 1.0), 28, UI.GOLD)
	UI.add(root, card, 0.1, 0.18, 0.9, 0.8)
	pic = UI.picture(null)
	UI.add(card, pic, 0.04, 0.12, 0.4, 0.92)
	badge = UI.panel(UI.BLUE, 12)
	UI.add(card, badge, 0.02, 0.03, 0.22, 0.12)
	badge_l = UI.label("", 22, UI.WHITE)
	UI.add(badge, badge_l, 0, 0, 1, 1)
	word_l = UI.label("", 96, UI.DARK)
	UI.add(card, word_l, 0.42, 0.05, 0.98, 0.33)
	var listen = UI.button("Listen  اسمع", UI.BLUE, 30)
	UI.add(card, listen, 0.56, 0.35, 0.84, 0.48)
	listen.connect("pressed", self, "_say")
	ar_l = UI.label("", 72, Color("bf360c"))
	UI.add(card, ar_l, 0.42, 0.5, 0.98, 0.72)
	sen_l = UI.label("", 34, UI.DARK)
	sen_l.autowrap = true
	UI.add(card, sen_l, 0.43, 0.72, 0.97, 0.96)
	hint_l = UI.label("Tap the card to see the meaning\nدوس على الكارت عشان تشوف المعنى", 30, UI.GRAY)
	UI.add(card, hint_l, 0.42, 0.55, 0.98, 0.9)
	card.connect("gui_input", self, "_card_input")

	prev_b = UI.button("<", UI.BLUE, 60)
	UI.add(root, prev_b, 0.012, 0.4, 0.085, 0.6)
	prev_b.connect("pressed", self, "_move", [-1])
	next_b = UI.button(">", UI.BLUE, 60)
	UI.add(root, next_b, 0.915, 0.4, 0.988, 0.6)
	next_b.connect("pressed", self, "_move", [1])
	seen_l = UI.label("", 30, UI.WHITE, Label.ALIGN_LEFT)
	UI.add(root, seen_l, 0.03, 0.84, 0.3, 0.96)
	var flip = UI.button("Flip  اقلب", UI.GOLD, 36)
	UI.add(root, flip, 0.36, 0.83, 0.6, 0.96)
	flip.connect("pressed", self, "_flip")
	start_b = UI.button("", UI.GREEN, 36)
	UI.add(root, start_b, 0.65, 0.83, 0.97, 0.96)
	start_b.connect("pressed", self, "_start")
	_show(0)

func _show(i):
	index = clamp(i, 0, Session.words.size() - 1)
	seen[index] = true
	back = false
	var w = Session.words[index]
	UI.set_text(count_l, "%d / %d" % [index + 1, Session.words.size()])
	word_l.text = w["word"]
	word_l.add_font_override("font", UI.font(96 if w["word"].length() < 8 else 70))
	UI.set_text(ar_l, w["arabic"])
	sen_l.text = w["sentence"]
	var review = Session.is_review(w)
	badge.add_stylebox_override("panel", UI.style(UI.RED if review else UI.BLUE, 12))
	badge_l.text = "REVIEW" if review else str(w.get("category", "new")).to_upper()
	pic.texture = Words.image(w)
	_apply()
	prev_b.disabled = index == 0
	next_b.disabled = index == Session.words.size() - 1
	var n = 0
	for s in seen:
		if s:
			n += 1
	seen_l.text = "Seen %d / %d" % [n, seen.size()]
	var all = n == seen.size()
	start_b.disabled = not all
	start_b.text = "Start Quiz  >" if all else "See all words first"
	Sound.say(w)

func _apply():
	ar_l.visible = back
	sen_l.visible = back
	hint_l.visible = not back

func _say():
	Sound.say(Session.words[index])

func _move(d):
	if not _flipping:
		_show(index + d)

func _flip():
	if _flipping:
		return
	_flipping = true
	card.rect_pivot_offset = card.rect_size / 2
	var tw = Tween.new()
	add_child(tw)
	tw.interpolate_property(card, "rect_scale:x", 1.0, 0.0, 0.12)
	tw.start()
	yield(tw, "tween_all_completed")
	back = not back
	_apply()
	tw.interpolate_property(card, "rect_scale:x", 0.0, 1.0, 0.12)
	tw.start()
	yield(tw, "tween_all_completed")
	tw.queue_free()
	_flipping = false

func _card_input(e):
	if e is InputEventMouseButton and e.button_index == BUTTON_LEFT:
		if e.pressed:
			_press = e.position
		else:
			var d = e.position - _press
			if abs(d.x) > 80 and abs(d.x) > abs(d.y) * 1.5:
				_move(1 if d.x < 0 else -1)
			elif d.length() < 30:
				_flip()

func _start():
	UI.go("QuizScreen")

func _notification(what):
	if what == MainLoop.NOTIFICATION_WM_GO_BACK_REQUEST:
		UI.go("Menu")

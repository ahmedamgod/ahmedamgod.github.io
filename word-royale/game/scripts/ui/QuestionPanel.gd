extends Control
# A question card. compact = small bar for fights (world keeps moving).
# Emits answered(ok) once, then frees itself (unless keep = true).
signal answered(ok)

var q
var compact = false
var time_limit = 0.0
var title = ""
var accent = UI.GOLD
var keep = false

var _time_left = 0.0
var _done = false
var _buttons = []
var _feedback
var _prompt
var _pic
var _timer_bar
var _timer_bg
var _spell_label
var _spell_typed = ""
var _card

func setup(question, is_compact = false, seconds = 0.0, header = "", color = UI.GOLD):
	q = question
	compact = is_compact
	time_limit = seconds
	title = header
	accent = color
	return self

func _ready():
	anchor_right = 1
	anchor_bottom = 1
	mouse_filter = Control.MOUSE_FILTER_IGNORE if compact else Control.MOUSE_FILTER_STOP
	if not compact:
		var dim = ColorRect.new()
		dim.color = Color(0, 0, 0, 0.55)
		UI.add(self, dim, 0, 0, 1, 1)
	_card = UI.panel(Color(0.97, 0.97, 0.99, 0.97) if not compact else Color(0.06, 0.08, 0.13, 0.9), 24, accent)
	if compact:
		UI.add(self, _card, 0.2, 0.02, 0.8, 0.36)
	else:
		UI.add(self, _card, 0.08, 0.06, 0.92, 0.94)
	var text_col = UI.DARK if not compact else UI.WHITE
	var top = 0.0
	if title != "":
		var t = UI.label(title, 26 if compact else 34, accent)
		UI.add(_card, t, 0.02, 0.01, 0.98, 0.16 if compact else 0.12)
		top = 0.13 if compact else 0.1
	var ins = UI.label(q.ins, 22 if compact else 28, UI.GRAY)
	UI.add(_card, ins, 0.02, top, 0.98, top + (0.15 if compact else 0.09))
	top += 0.15 if compact else 0.09

	# prompt / picture / listen
	var prompt_bottom = 0.6 if compact else 0.52
	_prompt = UI.label(q.prompt, 40 if compact else (52 if q.type == "fill" else 72), text_col)
	_prompt.autowrap = q.type == "fill"
	UI.add(_card, _prompt, 0.03, top, 0.8 if q.audio else 0.97, prompt_bottom)
	if q.image:
		_pic = UI.picture(Words.image(q.word))
		if q.type == "spell":
			UI.add(_card, _pic, 0.03, top, 0.22, prompt_bottom)
		else:
			UI.add(_card, _pic, 0.35, top, 0.65, prompt_bottom)
	if q.audio:
		var lb = UI.button("Listen", UI.BLUE, 22 if compact else 30)
		UI.add(_card, lb, 0.82, top + 0.04, 0.97, prompt_bottom - 0.04)
		lb.connect("pressed", self, "_listen")
		_listen()
	_feedback = UI.label("", 30 if compact else 40, UI.GREEN)
	UI.add(_card, _feedback, 0.6, top, 0.98, top + 0.1)

	if q.type == "spell":
		_build_spell(prompt_bottom)
	else:
		_build_options(prompt_bottom)

	if time_limit > 0:
		_time_left = time_limit
		_timer_bg = ColorRect.new()
		_timer_bg.color = Color(0, 0, 0, 0.15)
		UI.add(_card, _timer_bg, 0.03, 0.965, 0.97, 0.985)
		_timer_bar = ColorRect.new()
		_timer_bar.color = accent
		UI.add(_card, _timer_bar, 0.03, 0.965, 0.97, 0.985)
	if not compact:
		_card.rect_pivot_offset = _card.rect_size / 2
		_card.rect_scale = Vector2(0.85, 0.85)
		var tw = Tween.new()
		add_child(tw)
		tw.interpolate_property(_card, "rect_scale", Vector2(0.85, 0.85), Vector2.ONE, 0.18, Tween.TRANS_BACK, Tween.EASE_OUT)
		tw.start()

func _build_options(top):
	var n = q.options.size()
	for i in n:
		var b = UI.button(q.options[i], UI.BLUE, 26 if compact else 40)
		if compact:
			var w = 0.94 / 4.0
			UI.add(_card, b, 0.03 + w * i + 0.005, top + 0.04, 0.03 + w * (i + 1) - 0.005, 0.93)
		else:
			var col = i % 2
			var row = i / 2
			UI.add(_card, b, 0.04 + col * 0.47, top + 0.04 + row * 0.2, 0.49 + col * 0.47, top + 0.21 + row * 0.2)
		b.connect("pressed", self, "_choose", [i])
		_buttons.append(b)

func _build_spell(top):
	_spell_label = UI.label("", 56, UI.DARK)
	UI.add(_card, _spell_label, 0.24, top - 0.02, 0.76, top + 0.12)
	_show_spell()
	var n = q.options.size()
	var w = 0.92 / max(n, 1)
	for i in n:
		var b = UI.button(q.options[i], UI.ORANGE, 44)
		UI.add(_card, b, 0.04 + w * i + 0.006, top + 0.15, 0.04 + w * (i + 1) - 0.006, top + 0.3)
		b.connect("pressed", self, "_letter", [i])
		_buttons.append(b)
	var del = UI.button("Delete", UI.GRAY, 30)
	UI.add(_card, del, 0.3, top + 0.33, 0.7, top + 0.43)
	del.connect("pressed", self, "_delete")

func _letter(i):
	if _done:
		return
	_spell_typed += q.options[i]
	_buttons[i].disabled = true
	_buttons[i].set_meta("used", true)
	_show_spell()
	if _spell_typed.length() >= q.word["word"].length():
		_finish(_spell_typed.to_lower() == q.word["word"].to_lower(), -1)

func _delete():
	if _done or _spell_typed.length() == 0:
		return
	var last = _spell_typed[_spell_typed.length() - 1]
	_spell_typed = _spell_typed.substr(0, _spell_typed.length() - 1)
	for b in _buttons:
		if b.disabled and b.text == last:
			b.disabled = false
			break
	_show_spell()

func _show_spell():
	var s = ""
	var target = q.word["word"]
	for i in target.length():
		s += (_spell_typed[i] if i < _spell_typed.length() else "_") + " "
	_spell_label.text = s.strip_edges()

func _listen():
	Sound.say(q.word)

func _process(delta):
	if _done or time_limit <= 0:
		return
	_time_left -= delta
	_timer_bar.anchor_right = 0.03 + 0.94 * max(0.0, _time_left / time_limit)
	if _time_left <= 0:
		_finish(false, -1)

func _choose(i):
	_finish(i == q.correct, i)

func _finish(ok, chosen):
	if _done:
		return
	_done = true
	Sound.play("correct" if ok else "wrong")
	if q.type != "spell":
		for k in _buttons.size():
			var col = UI.GRAY
			if k == q.correct:
				col = UI.GREEN
			elif k == chosen:
				col = UI.RED
			UI.recolor(_buttons[k], col)
			_buttons[k].disabled = true
	else:
		_spell_label.text = q.word["word"]
		_spell_label.add_color_override("font_color", UI.GREEN if ok else UI.RED)
	_feedback.add_color_override("font_color", UI.GREEN if ok else UI.RED)
	UI.set_text(_feedback, "Correct!  صح" if ok else "Wrong!  غلط")
	if not ok and q.type != "spell":
		_prompt.autowrap = false
		_prompt.add_font_override("font", UI.font(40 if compact else 64))
		UI.set_text(_prompt, q.word["word"] + "  =  " + q.word["arabic"])
		if _pic:
			_pic.visible = false
	if not compact:
		Sound.say(q.word)
	yield(get_tree().create_timer(0.7 if ok else 1.6, false), "timeout")
	emit_signal("answered", ok)
	if not keep:
		queue_free()

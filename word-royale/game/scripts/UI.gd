extends Node
# Shared look & feel: fonts (English + Arabic), colors, styled widgets, Arabic fixing,
# scene transitions with a fade, toasts, graphics quality.

const BG = Color("121826")
const PANEL = Color(0.08, 0.1, 0.16, 0.88)
const GOLD = Color("ffb300")
const ORANGE = Color("ff7a00")
const BLUE = Color("1e88e5")
const GREEN = Color("43a047")
const RED = Color("e53935")
const GRAY = Color("8e99ab")
const WHITE = Color("f5f7fa")
const DARK = Color("1d2333")

var fonts = {}
var theme : Theme
var low_quality = false
var _fade : ColorRect
var _toast_layer : CanvasLayer

func _ready():
	pause_mode = Node.PAUSE_MODE_PROCESS
	# Weak phones (like the old KitKat one) get the light graphics settings.
	low_quality = OS.get_name() == "Android" and OS.get_processor_count() <= 4
	theme = Theme.new()
	theme.default_font = font(30)
	var layer = CanvasLayer.new()
	layer.layer = 100
	add_child(layer)
	_fade = ColorRect.new()
	_fade.color = Color(0, 0, 0, 0)
	_fade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_fade.anchor_right = 1
	_fade.anchor_bottom = 1
	layer.add_child(_fade)
	_toast_layer = CanvasLayer.new()
	_toast_layer.layer = 90
	add_child(_toast_layer)

# ---------------------------------------------------------------- fonts
func font(size, arabic_first = false):
	var key = str(size) + ("a" if arabic_first else "")
	if fonts.has(key):
		return fonts[key]
	var latin = DynamicFontData.new()
	latin.font_path = "res://fonts/LilitaOne-Regular.ttf"
	var ar = DynamicFontData.new()
	ar.font_path = "res://fonts/Lalezar-Regular.ttf"
	var f = DynamicFont.new()
	f.size = size
	f.use_filter = true
	if arabic_first:
		f.font_data = ar
	else:
		f.font_data = latin
		f.add_fallback(ar)
	fonts[key] = f
	return f

# ---------------------------------------------------------------- Arabic
# Godot 3 can't join Arabic letters or write right-to-left. ar() fixes a string.
const FORMS = {
	0x621: [0xFE80, 1], 0x622: [0xFE81, 2], 0x623: [0xFE83, 2], 0x624: [0xFE85, 2], 0x625: [0xFE87, 2],
	0x626: [0xFE89, 4], 0x627: [0xFE8D, 2], 0x628: [0xFE8F, 4], 0x629: [0xFE93, 2], 0x62A: [0xFE95, 4],
	0x62B: [0xFE99, 4], 0x62C: [0xFE9D, 4], 0x62D: [0xFEA1, 4], 0x62E: [0xFEA5, 4], 0x62F: [0xFEA9, 2],
	0x630: [0xFEAB, 2], 0x631: [0xFEAD, 2], 0x632: [0xFEAF, 2], 0x633: [0xFEB1, 4], 0x634: [0xFEB5, 4],
	0x635: [0xFEB9, 4], 0x636: [0xFEBD, 4], 0x637: [0xFEC1, 4], 0x638: [0xFEC5, 4], 0x639: [0xFEC9, 4],
	0x63A: [0xFECD, 4], 0x641: [0xFED1, 4], 0x642: [0xFED5, 4], 0x643: [0xFED9, 4], 0x644: [0xFEDD, 4],
	0x645: [0xFEE1, 4], 0x646: [0xFEE5, 4], 0x647: [0xFEE9, 4], 0x648: [0xFEED, 2], 0x649: [0xFEEF, 2],
	0x64A: [0xFEF1, 4],
}
const LAM_ALEF = {0x622: 0xFEF5, 0x623: 0xFEF7, 0x625: 0xFEF9, 0x627: 0xFEFB}

func is_arabic_code(c):
	return (c >= 0x600 and c <= 0x6FF) or (c >= 0xFB50 and c <= 0xFDFF) or (c >= 0xFE70 and c <= 0xFEFF)

func has_arabic(s):
	for i in s.length():
		if is_arabic_code(ord(s[i])):
			return true
	return false

func _count(c):
	if c == 0x640:
		return 4
	return FORMS[c][1] if FORMS.has(c) else 0

func _is_haraka(c):
	return c >= 0x64B and c <= 0x652

func _neighbor(codes, i, step):
	var j = i + step
	while j >= 0 and j < codes.size():
		if not _is_haraka(codes[j]):
			return codes[j]
		j += step
	return 0

func _shape(s):
	var codes = []
	for i in s.length():
		codes.append(ord(s[i]))
	var out = []
	var i = 0
	while i < codes.size():
		var c = codes[i]
		var n = _count(c)
		if n == 0 or c == 0x640:
			out.append(c)
			i += 1
			continue
		var join_prev = _count(_neighbor(codes, i, -1)) == 4 and n >= 2
		if c == 0x644:
			var k = i + 1
			while k < codes.size() and _is_haraka(codes[k]):
				k += 1
			if k < codes.size() and LAM_ALEF.has(codes[k]):
				out.append(LAM_ALEF[codes[k]] + (1 if join_prev else 0))
				i = k + 1
				continue
		var join_next = n == 4 and _count(_neighbor(codes, i, 1)) >= 2
		var iso = FORMS[c][0]
		if join_prev and join_next:
			out.append(iso + 3)
		elif join_prev:
			out.append(iso + 1)
		elif join_next:
			out.append(iso + 2)
		else:
			out.append(c)  # isolated: the normal letter (fonts draw it isolated)
		i += 1
	return out

func _is_digit(c):
	return (c >= 48 and c <= 57) or (c >= 0x660 and c <= 0x669)

func _dir(c):
	if _is_digit(c):
		return 2
	if is_arabic_code(c):
		return 1
	var ch = char(c)
	if (ch >= "a" and ch <= "z") or (ch >= "A" and ch <= "Z"):
		return -1
	return 0

func _reorder(codes):
	# Simple bidi: Arabic runs are reversed, Latin runs kept; numbers follow the letters before them
	# but keep their own digit order.
	var n = codes.size()
	var dirs = []
	var base = 0
	for c in codes:
		var d = _dir(c)
		dirs.append(d)
		if base == 0 and (d == 1 or d == -1):
			base = d
	if base == 0:
		base = 1
	var last = base
	for i in n:
		if dirs[i] == 2:
			dirs[i] = last
		elif dirs[i] != 0:
			last = dirs[i]
	var resolved = dirs.duplicate()
	for i in n:
		if dirs[i] != 0:
			continue
		var before = 0
		var j = i - 1
		while j >= 0 and before == 0:
			before = dirs[j]
			j -= 1
		var after = 0
		j = i + 1
		while j < n and after == 0:
			after = dirs[j]
			j += 1
		resolved[i] = before if (before == after and before != 0) else base
	dirs = resolved
	var runs = []
	var start = 0
	for i in range(1, n + 1):
		if i == n or dirs[i] != dirs[start]:
			var run = codes.slice(start, i - 1)
			if dirs[start] == 1:
				run.invert()
				for k in run.size():
					if run[k] == 40: run[k] = 41
					elif run[k] == 41: run[k] = 40
				# put the digits of each number back in reading order
				var k = 0
				while k < run.size():
					if _is_digit(run[k]):
						var e = k
						while e + 1 < run.size() and (_is_digit(run[e + 1]) or (run[e + 1] in [46, 44, 47] and e + 2 < run.size() and _is_digit(run[e + 2]))):
							e += 1
						var a = k
						var b = e
						while a < b:
							var t = run[a]
							run[a] = run[b]
							run[b] = t
							a += 1
							b -= 1
						k = e + 1
					else:
						k += 1
			runs.append(run)
			start = i
	if base == 1:
		runs.invert()
	var s = ""
	for run in runs:
		for c in run:
			s += char(c)
	return s

func ar(text):
	text = str(text)
	if not has_arabic(text):
		return text
	var lines = text.split("\n")
	var out = []
	for line in lines:
		out.append(_reorder(_shape(line)) if line.length() > 0 else "")
	return PoolStringArray(out).join("\n")

# ---------------------------------------------------------------- widgets
func style(color, radius = 18, border_color = null, shadow = 6):
	var sb = StyleBoxFlat.new()
	sb.bg_color = color
	sb.set_corner_radius_all(radius)
	sb.corner_detail = 6
	sb.content_margin_left = 16
	sb.content_margin_right = 16
	sb.content_margin_top = 8
	sb.content_margin_bottom = 8
	if border_color != null:
		sb.border_color = border_color
		sb.set_border_width_all(3)
	if shadow > 0:
		sb.shadow_color = Color(0, 0, 0, 0.35)
		sb.shadow_size = shadow
		sb.shadow_offset = Vector2(0, 3)
	return sb

func label(text, size = 30, color = WHITE, align = Label.ALIGN_CENTER):
	var l = Label.new()
	l.add_font_override("font", font(size))
	l.add_color_override("font_color", color)
	l.add_color_override("font_color_shadow", Color(0, 0, 0, 0.5))
	l.add_constant_override("shadow_offset_x", 2)
	l.add_constant_override("shadow_offset_y", 2)
	l.align = align
	l.valign = Label.VALIGN_CENTER
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	l.text = ar(text)
	return l

func set_text(node, text):
	node.text = ar(text)

func button(text, color = BLUE, size = 32):
	var b = Button.new()
	b.text = ar(text)
	b.add_font_override("font", font(size))
	b.add_color_override("font_color", WHITE)
	b.add_color_override("font_color_hover", WHITE)
	b.add_color_override("font_color_pressed", WHITE)
	b.add_color_override("font_color_disabled", Color(1, 1, 1, 0.5))
	b.add_stylebox_override("normal", style(color))
	b.add_stylebox_override("hover", style(color.lightened(0.08)))
	b.add_stylebox_override("pressed", style(color.darkened(0.2), 18, null, 2))
	b.add_stylebox_override("disabled", style(color.darkened(0.45), 18, null, 0))
	b.add_stylebox_override("focus", StyleBoxEmpty.new())
	b.focus_mode = Control.FOCUS_NONE
	b.clip_text = true
	b.connect("pressed", Sound, "play", ["click"])
	return b

func recolor(b, color):
	b.add_stylebox_override("normal", style(color))
	b.add_stylebox_override("hover", style(color.lightened(0.08)))
	b.add_stylebox_override("disabled", style(color, 18, null, 0))

func panel(color = PANEL, radius = 22, border_color = null):
	var p = Panel.new()
	p.add_stylebox_override("panel", style(color, radius, border_color, 10))
	p.mouse_filter = Control.MOUSE_FILTER_STOP
	return p

# Place a control inside its parent using fractions 0..1 (left, top, right, bottom).
func place(c, l, t, r, b):
	c.anchor_left = l
	c.anchor_top = t
	c.anchor_right = r
	c.anchor_bottom = b
	c.margin_left = 0
	c.margin_top = 0
	c.margin_right = 0
	c.margin_bottom = 0
	return c

func add(parent, c, l, t, r, b):
	parent.add_child(c)
	return place(c, l, t, r, b)

func picture(tex):
	var r = TextureRect.new()
	r.texture = tex
	r.expand = true
	r.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return r

func gradient_bg(parent, top = Color("1b2a4a"), bottom = Color("0b0f1a")):
	var r = ColorRect.new()
	r.anchor_right = 1
	r.anchor_bottom = 1
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var mat = ShaderMaterial.new()
	var sh = Shader.new()
	sh.code = "shader_type canvas_item; uniform vec4 top_col : hint_color; uniform vec4 bottom_col : hint_color; void fragment(){ COLOR = mix(top_col, bottom_col, UV.y); }"
	mat.shader = sh
	mat.set_shader_param("top_col", top)
	mat.set_shader_param("bottom_col", bottom)
	r.material = mat
	parent.add_child(r)
	return r

func toast(text, color = GOLD, seconds = 2.2):
	var l = label(text, 34, WHITE)
	var p = PanelContainer.new()
	p.add_stylebox_override("panel", style(Color(0, 0, 0, 0.75), 16, color, 0))
	p.add_child(l)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_toast_layer.add_child(p)
	yield(get_tree(), "idle_frame")
	if not is_instance_valid(p):
		return
	var vs = get_viewport().get_visible_rect().size
	p.rect_position = Vector2((vs.x - p.rect_size.x) / 2, vs.y * 0.2)
	var tw = Tween.new()
	p.add_child(tw)
	tw.interpolate_property(p, "modulate:a", 1.0, 0.0, 0.4, Tween.TRANS_LINEAR, Tween.EASE_IN, seconds)
	tw.start()
	yield(tw, "tween_all_completed")
	if is_instance_valid(p):
		p.queue_free()

# ---------------------------------------------------------------- scenes
var _changing = false
func go(scene_name):
	if _changing:
		return
	_changing = true
	var tw = Tween.new()
	add_child(tw)
	tw.interpolate_property(_fade, "color:a", 0.0, 1.0, 0.25)
	tw.start()
	yield(tw, "tween_all_completed")
	get_tree().paused = false
	get_tree().change_scene("res://scenes/" + scene_name + ".tscn")
	yield(get_tree(), "idle_frame")
	yield(get_tree(), "idle_frame")
	tw.interpolate_property(_fade, "color:a", 1.0, 0.0, 0.3)
	tw.start()
	yield(tw, "tween_all_completed")
	tw.queue_free()
	_changing = false

func screen_root(node):
	# Every screen builds its UI under one full-screen Control with our theme.
	var root = Control.new()
	root.theme = theme
	root.anchor_right = 1
	root.anchor_bottom = 1
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	node.add_child(root)
	return root

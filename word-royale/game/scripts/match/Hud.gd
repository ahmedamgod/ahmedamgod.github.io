extends Control
# The in-match screen: touch controls (works with several fingers at once) + all the info.
signal pressed(name)

var game
var joy = Vector2.ZERO
var fire_held = false
var modal = false            # a full-screen question is open -> ignore game touches
var compact_rect = Rect2()   # fight question area (touches there don't move the camera)
var _look = Vector2.ZERO
var _touches = {}            # index -> {"kind": "joy"/"look"/button name, "start": pos}
var _joy_center = Vector2.ZERO
var _joy_pos = Vector2.ZERO
var buttons = {}             # name -> Control
var _btn_visible = {}

var hp_fill : ColorRect
var hp_back : ColorRect
var hp_label : Label
var armor_label : Label
var ammo_label : Label
var alive_label : Label
var kills_label : Label
var zone_label : Label
var words_label : Label
var focus_label : Label
var banner : Label
var feed_box : VBoxContainer
var aim_label : Label
var heal_label : Label
var crosshair : Control
var minimap : Control
var slot_labels = []
var plane_info : Label
var damage_flash : ColorRect
var _banner_t = 0.0
var _hit_t = 0.0

const JOY_R = 95.0

func setup(g):
	game = g
	anchor_right = 1
	anchor_bottom = 1
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	theme = UI.theme
	damage_flash = ColorRect.new()
	damage_flash.color = Color(0.9, 0, 0, 0)
	damage_flash.mouse_filter = Control.MOUSE_FILTER_IGNORE
	UI.add(self, damage_flash, 0, 0, 1, 1)

	# --- top left: words
	var wp = UI.panel(Color(0, 0, 0, 0.45), 14)
	wp.mouse_filter = Control.MOUSE_FILTER_IGNORE
	UI.add(self, wp, 0.01, 0.015, 0.3, 0.14)
	words_label = UI.label("", 24, UI.GOLD, Label.ALIGN_LEFT)
	UI.add(wp, words_label, 0.05, 0.05, 0.98, 0.48)
	focus_label = UI.label("", 24, UI.WHITE, Label.ALIGN_LEFT)
	UI.add(wp, focus_label, 0.05, 0.5, 0.98, 0.95)

	# --- top right: minimap + counters + feed
	minimap = preload("res://scripts/match/MiniMap.gd").new()
	minimap.game = g
	UI.add(self, minimap, 0.82, 0.02, 0.99, 0.32)
	alive_label = UI.label("", 26, UI.WHITE, Label.ALIGN_RIGHT)
	UI.add(self, alive_label, 0.6, 0.02, 0.81, 0.08)
	kills_label = UI.label("", 26, UI.GOLD, Label.ALIGN_RIGHT)
	UI.add(self, kills_label, 0.6, 0.08, 0.81, 0.14)
	zone_label = UI.label("", 22, Color(0.6, 0.8, 1), Label.ALIGN_RIGHT)
	UI.add(self, zone_label, 0.5, 0.33, 0.99, 0.39)
	feed_box = VBoxContainer.new()
	feed_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	feed_box.alignment = BoxContainer.ALIGN_BEGIN
	UI.add(self, feed_box, 0.55, 0.4, 0.99, 0.62)

	# --- centre
	crosshair = preload("res://scripts/match/Crosshair.gd").new()
	UI.add(self, crosshair, 0.5, 0.5, 0.5, 0.5)
	aim_label = UI.label("", 26, UI.WHITE)
	UI.add(self, aim_label, 0.3, 0.54, 0.7, 0.6)
	banner = UI.label("", 48, UI.GOLD)
	UI.add(self, banner, 0.1, 0.22, 0.9, 0.32)
	plane_info = UI.label("", 30, UI.WHITE)
	UI.add(self, plane_info, 0.2, 0.62, 0.8, 0.7)

	# --- bottom centre: health
	hp_back = ColorRect.new()
	hp_back.color = Color(0, 0, 0, 0.5)
	hp_back.mouse_filter = Control.MOUSE_FILTER_IGNORE
	UI.add(self, hp_back, 0.28, 0.925, 0.6, 0.955)
	hp_fill = ColorRect.new()
	hp_fill.color = Color(0.95, 0.95, 0.95)
	hp_fill.mouse_filter = Control.MOUSE_FILTER_IGNORE
	UI.add(self, hp_fill, 0.28, 0.925, 0.6, 0.955)
	hp_label = UI.label("", 20, UI.DARK)
	UI.add(self, hp_label, 0.28, 0.92, 0.6, 0.96)
	armor_label = UI.label("", 22, UI.WHITE)
	UI.add(self, armor_label, 0.28, 0.875, 0.6, 0.92)

	# --- buttons (positions are fractions of the screen)
	_make_button("fire", "FIRE", UI.RED, Vector2(0.885, 0.74), 92, true)
	_make_button("open", "OPEN", UI.GREEN, Vector2(0.72, 0.8), 66)
	_make_button("heal", "HEAL", Color("26a69a"), Vector2(0.885, 0.47), 56)
	_make_button("jump", "JUMP", UI.ORANGE, Vector2(0.5, 0.82), 84)
	_make_button("teleport", "TELEPORT", Color("5e35b1"), Vector2(0.1, 0.42), 64)
	_make_button("revive", "REVIVE", UI.GREEN, Vector2(0.5, 0.74), 80)
	_make_button("slot1", "", Color(0, 0, 0, 0.55), Vector2(0.675, 0.935), 0, false, Vector2(120, 42))
	_make_button("slot2", "", Color(0, 0, 0, 0.55), Vector2(0.78, 0.935), 0, false, Vector2(120, 42))
	heal_label = UI.label("", 18, UI.WHITE)
	buttons["heal"].add_child(heal_label)
	UI.place(heal_label, 0, 0.62, 1, 0.95)
	ammo_label = UI.label("", 26, UI.GOLD)
	UI.add(self, ammo_label, 0.28, 0.825, 0.6, 0.875)
	for n in buttons:
		show_button(n, false)

func _make_button(n, text, col, center_frac, radius, hold = false, size = Vector2.ZERO):
	var p = Panel.new()
	var sz = size if size != Vector2.ZERO else Vector2(radius * 2, radius * 2)
	var st = UI.style(col, int(sz.y / 2) if size == Vector2.ZERO else 12, Color(1, 1, 1, 0.5), 4)
	p.add_stylebox_override("panel", st)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	p.anchor_left = center_frac.x
	p.anchor_right = center_frac.x
	p.anchor_top = center_frac.y
	p.anchor_bottom = center_frac.y
	p.margin_left = -sz.x / 2
	p.margin_right = sz.x / 2
	p.margin_top = -sz.y / 2
	p.margin_bottom = sz.y / 2
	add_child(p)
	var l = UI.label(text, 30 if radius > 70 else 22, UI.WHITE)
	l.name = "L"
	p.add_child(l)
	UI.place(l, 0, 0, 1, 1)
	p.set_meta("hold", hold)
	buttons[n] = p
	return p

func show_button(n, on, text = null):
	if not buttons.has(n):
		return
	if _btn_visible.get(n) != on:
		buttons[n].visible = on
		_btn_visible[n] = on
	if text != null:
		var l = buttons[n].get_node("L")
		var t = UI.ar(text)
		if l.text != t:
			l.text = t

func set_label(l, text):
	var t = UI.ar(text)
	if l.text != t:
		l.text = t

# ------------------------------------------------------------ touch
func _input(event):
	if event is InputEventScreenTouch:
		if event.pressed:
			_touch_down(event.index, event.position)
		else:
			_touch_up(event.index)
	elif event is InputEventScreenDrag:
		_touch_move(event.index, event.position, event.relative)
	elif event is InputEventKey:
		_keys()

func _keys():
	var v = Vector2.ZERO
	if Input.is_key_pressed(KEY_W): v.y -= 1
	if Input.is_key_pressed(KEY_S): v.y += 1
	if Input.is_key_pressed(KEY_A): v.x -= 1
	if Input.is_key_pressed(KEY_D): v.x += 1
	joy = v.normalized()
	fire_held = Input.is_key_pressed(KEY_SPACE)

func _touch_down(i, pos):
	if modal:
		return
	for n in buttons:
		var b = buttons[n]
		if b.visible and b.get_global_rect().grow(10).has_point(pos):
			_touches[i] = {"kind": n}
			if b.get_meta("hold"):
				fire_held = true
			else:
				emit_signal("pressed", n)
			b.modulate = Color(0.75, 0.75, 0.75)
			return
	if compact_rect.has_point(pos):
		return
	var vs = get_viewport_rect().size
	if pos.x < vs.x * 0.4 and pos.y > vs.y * 0.3:
		_touches[i] = {"kind": "joy"}
		_joy_center = pos
		_joy_pos = pos
		joy = Vector2.ZERO
		update()
	else:
		_touches[i] = {"kind": "look"}

func _touch_up(i):
	if not _touches.has(i):
		return
	var k = _touches[i]["kind"]
	_touches.erase(i)
	if k == "joy":
		joy = Vector2.ZERO
		update()
	elif buttons.has(k):
		buttons[k].modulate = Color(1, 1, 1)
		if buttons[k].get_meta("hold"):
			fire_held = false

func _touch_move(i, pos, rel):
	if not _touches.has(i):
		return
	var k = _touches[i]["kind"]
	if k == "joy":
		var d = pos - _joy_center
		if d.length() > JOY_R:
			_joy_center = pos - d.normalized() * JOY_R
			d = pos - _joy_center
		_joy_pos = pos
		joy = d / JOY_R
		update()
	elif k == "look" or (buttons.has(k) and buttons[k].get_meta("hold")):
		_look += rel

func consume_look():
	var l = _look
	_look = Vector2.ZERO
	return l

func release_all():
	_touches.clear()
	joy = Vector2.ZERO
	fire_held = false
	for n in buttons:
		buttons[n].modulate = Color(1, 1, 1)
	update()

func _draw():
	var vs = get_viewport_rect().size
	var c = _joy_center
	var k = _joy_pos
	var active = false
	for t in _touches.values():
		if t["kind"] == "joy":
			active = true
	if not active:
		c = Vector2(vs.x * 0.13, vs.y * 0.74)
		k = c
	if game != null and game.player != null and game.player.state == "ground":
		draw_circle(c, JOY_R, Color(0, 0, 0, 0.22))
		draw_arc(c, JOY_R, 0, TAU, 40, Color(1, 1, 1, 0.35), 3.0)
		draw_circle(k, 42, Color(1, 1, 1, 0.45))

# ------------------------------------------------------------ info
func _process(delta):
	if _banner_t > 0:
		_banner_t -= delta
		if _banner_t <= 0:
			banner.text = ""
	if _hit_t > 0:
		_hit_t -= delta
		damage_flash.color.a = max(0.0, _hit_t) * 0.6
	for c in feed_box.get_children():
		var t = c.get_meta("t") - delta
		c.set_meta("t", t)
		if t < 1.0:
			c.modulate.a = max(0.0, t)
		if t <= 0:
			c.queue_free()

func show_banner(text, color = UI.GOLD, seconds = 3.0):
	banner.add_color_override("font_color", color)
	banner.text = UI.ar(text)
	_banner_t = seconds

func damage_taken():
	_hit_t = 0.45

func add_feed(text, color = UI.WHITE):
	var l = UI.label(text, 22, color, Label.ALIGN_RIGHT)
	l.set_meta("t", 6.0)
	feed_box.add_child(l)
	while feed_box.get_child_count() > 5:
		var first = feed_box.get_child(0)
		feed_box.remove_child(first)
		first.queue_free()

func update_player(p):
	var frac = clamp(p.hp / 100.0, 0, 1)
	hp_fill.anchor_right = 0.28 + 0.32 * frac
	hp_fill.color = Color(0.95, 0.95, 0.95) if frac > 0.3 else UI.RED
	if p.knocked:
		hp_fill.color = Color(0.9, 0.3, 0.2)
	set_label(hp_label, ("KNOCKED " if p.knocked else "") + str(int(ceil(p.hp))))
	var arm = []
	if p.helmet > 0:
		arm.append("Helmet %d" % p.helmet)
	if p.vest > 0:
		arm.append("Vest %d" % p.vest)
	if p.heal_left > 0:
		arm.append("Healing... %.1f" % p.heal_left)
	set_label(armor_label, PoolStringArray(arm).join("   "))
	var w = p.weapon()
	set_label(ammo_label, w["name"] + ("" if p.current == "fists" else "   " + str(p.ammo)))
	var guns = []
	for g in p.weapons:
		if g != "fists":
			guns.append(g)
	for i in 2:
		var n = "slot%d" % (i + 1)
		if i < guns.size() and p.state == "ground":
			show_button(n, true, preload("res://scripts/match/Weapons.gd").DATA[guns[i]]["name"])
			buttons[n].self_modulate = Color(1, 0.8, 0.3) if guns[i] == p.current else Color(1, 1, 1)
		else:
			show_button(n, false)
	set_label(heal_label, "%d+%d" % [p.medkits, p.bandages])

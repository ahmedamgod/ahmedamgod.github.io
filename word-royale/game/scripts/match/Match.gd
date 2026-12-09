extends Spatial
# The battle royale match: plane -> jump -> parachute -> loot word crates -> fight bots ->
# survive the shrinking zone -> last one alive wins ("Winner Winner, Word Dinner!").

const Island = preload("res://scripts/match/Island.gd")
const Fighter = preload("res://scripts/match/Fighter.gd")
const Bot = preload("res://scripts/match/Bot.gd")
const Crate = preload("res://scripts/match/Crate.gd")
const Airdrop = preload("res://scripts/match/Airdrop.gd")
const Zone = preload("res://scripts/match/Zone.gd")
const Hud = preload("res://scripts/match/Hud.gd")
const Look = preload("res://scripts/match/Look.gd")
const QuestionPanel = preload("res://scripts/ui/QuestionPanel.gd")

const PLANE_ALT = 150.0
const PLANE_SPEED = 24.0
const AIRDROP_TIME = 140.0
const BOT_NAMES = ["Sam", "Max", "Leo", "Zoe", "Mia", "Jack", "Lily", "Noah", "Emma", "Liam", "Ava", "Ethan",
	"Ella", "Ryan", "Nora", "Adam", "Ruby", "Owen", "Lucy", "Finn", "Ivy", "Kai", "Luna", "Theo", "Rose", "Jake",
	"Amy", "Ben", "Kate", "Tom", "Ziggy", "Rex", "Coco", "Milo"]

var rng = RandomNumberGenerator.new()
var island
var zone
var hud
var hud_layer
var player
var fighters = []
var crates = []
var airdrop = null
var now = 0.0
var level = 1

var plane_on = true
var plane_a = Vector2.ZERO
var plane_b = Vector2.ZERO
var plane_pos = Vector3.ZERO
var plane_t = 0.0
var plane_node : Spatial
var _plane_len = 400.0

var cam_rig : Spatial
var cam_pitch_node : Spatial
var spring : SpringArm
var cam : Camera
var cam_yaw = 0.0
var cam_pitch = -0.25

var aim_target = null
var _aim_t = 0.0
var full_q = null
var combat_q = null
var combat_target = null
var next_combat_q = 0.0
var revive_streak = 0
var teleports_left = 2
var over = false
var won = false
var rank = 0
var answered = 0
var answered_ok = 0
var _tracers = []
var _tracer_i = 0
var _zone_msg_phase = -2
var _hud_t = 0.0
var _crate_anim_t = 0.0
var spectate = null
var simulate_only = false     # tests: no player input

func _ready():
	rng.randomize()
	Session.prepare()
	Session.start_match()
	level = Session.level
	var themes = ["desert", "city", "forest", "snow"]
	island = Island.new()
	add_child(island)
	island.build(level * 1000 + Session.rnd * 7 + rng.randi() % 5, themes[(level - 1) % themes.size()])
	# crates
	var spots = island.crate_spots.duplicate()
	var limit = 60 if UI.low_quality else 80
	for i in min(limit, spots.size()):
		var c = Crate.new()
		add_child(c)
		c.setup(self, spots[i], island.inside_house(spots[i]))
		crates.append(c)
	zone = Zone.new()
	add_child(zone)
	zone.setup(rng)
	_make_plane()
	_make_fighters()
	_make_camera()
	_make_tracers()
	hud_layer = CanvasLayer.new()
	add_child(hud_layer)
	hud = Hud.new()
	hud_layer.add_child(hud)
	hud.setup(self)
	hud.connect("pressed", self, "_on_button")
	hud.show_banner("Choose where to jump!  اختار هتنط فين", UI.GOLD, 4.0)
	Sound.loop("plane_loop", true, -10)

func _make_plane():
	var a = rng.randf() * TAU
	plane_a = Vector2(cos(a), sin(a)) * 220
	var side = Vector2(-sin(a), cos(a)) * rng.randf_range(-70, 70)
	plane_b = -plane_a + side
	plane_a += side
	_plane_len = plane_a.distance_to(plane_b)
	plane_node = MeshInstance.new()
	plane_node.mesh = Look.plane_mesh()
	plane_node.material_override = Look.mat()
	add_child(plane_node)
	_update_plane(0)

func _update_plane(delta):
	plane_t += delta * PLANE_SPEED / _plane_len
	var p = plane_a.linear_interpolate(plane_b, plane_t)
	plane_pos = Vector3(p.x, PLANE_ALT, p.y)
	plane_node.translation = plane_pos
	var d = plane_b - plane_a
	plane_node.rotation.y = atan2(d.x, d.y)
	if plane_t >= 1.0 and plane_on:
		plane_on = false
		Sound.loop("plane_loop", false)
		for f in fighters:
			if f.state == "plane":
				f.jump_out()
				if f != player:
					f.land_target = f._pick_landing()
		if player.state == "fall":
			hud.show_banner("Auto jump!", UI.ORANGE)
	if plane_t > 1.6:
		plane_node.visible = false

func _make_fighters():
	player = Fighter.new()
	add_child(player)
	player.setup(self, Progress.data.get("name", "Ahmed"), {"shirt": Color("ff7a00"), "pants": Color("263238"),
		"skin": Color("e0ac69"), "hair": Color("2b1b0e")}, true)
	fighters.append(player)
	var names = BOT_NAMES.duplicate()
	names.shuffle()
	var count = min(29, 21 + 2 * level)
	for i in count:
		var b = Bot.new()
		add_child(b)
		b.setup(self, "Bot_" + names[i % names.size()], Look.random_outfit(rng))
		b.set_level(level, rng)
		fighters.append(b)

func _make_camera():
	cam_rig = Spatial.new()
	add_child(cam_rig)
	cam_pitch_node = Spatial.new()
	cam_rig.add_child(cam_pitch_node)
	spring = SpringArm.new()
	spring.collision_mask = 1
	var sh = SphereShape.new()
	sh.radius = 0.25
	spring.shape = sh
	spring.spring_length = 30
	cam_pitch_node.add_child(spring)
	cam = Camera.new()
	cam.far = 700
	cam.fov = 68
	cam.current = true
	spring.add_child(cam)

func _make_tracers():
	var m = SpatialMaterial.new()
	m.flags_unshaded = true
	m.albedo_color = Color(1, 0.9, 0.5)
	var gold = SpatialMaterial.new()
	gold.flags_unshaded = true
	gold.albedo_color = Color(1, 0.6, 0.1)
	var mesh = CubeMesh.new()
	mesh.size = Vector3(0.05, 0.05, 1)
	for i in 14:
		var mi = MeshInstance.new()
		mi.mesh = mesh
		mi.material_override = m
		mi.visible = false
		mi.set_meta("life", 0.0)
		mi.set_meta("m1", m)
		mi.set_meta("m2", gold)
		add_child(mi)
		_tracers.append(mi)

func tracer(from, to, gold = false):
	var mi = _tracers[_tracer_i]
	_tracer_i = (_tracer_i + 1) % _tracers.size()
	var dist = from.distance_to(to)
	if dist < 0.2:
		return
	mi.material_override = mi.get_meta("m2") if gold else mi.get_meta("m1")
	mi.translation = (from + to) / 2
	mi.look_at(to, Vector3.UP if abs((to - from).normalized().y) < 0.99 else Vector3.RIGHT)
	mi.scale = Vector3(1, 1, dist)
	mi.visible = true
	mi.set_meta("life", 0.07)

# ------------------------------------------------------------ main loop
func _physics_process(delta):
	if over:
		_update_camera(delta)
		return
	now += delta
	if plane_t < 1.7:
		_update_plane(delta)
	zone.update(delta)
	_zone_damage(delta)
	_airdrop_check()
	if not simulate_only:
		_player_control(delta)
	_update_camera(delta)
	for mi in _tracers:
		if mi.visible:
			var l = mi.get_meta("life") - delta
			mi.set_meta("life", l)
			if l <= 0:
				mi.visible = false
	_crate_anim_t += delta
	if _crate_anim_t > 0.05:
		for c in crates:
			if c.state == "ready" and c.translation.distance_squared_to(player.translation) < 3600:
				c.animate(_crate_anim_t)
		if airdrop != null:
			airdrop.animate(_crate_anim_t)
		_crate_anim_t = 0
	if player.knocked and player.alive:
		player.hp -= 3.5 * delta
		if player.hp <= 0:
			player.die(player.last_attacker)
	_hud_t -= delta
	if _hud_t <= 0:
		_hud_t = 0.12
		_update_hud()

func _zone_damage(delta):
	if zone.phase < 0 or zone.dps <= 0.5 and zone.phase == 0 and not zone.shrinking:
		return
	for f in fighters:
		if f.alive and f.state == "ground" and zone.outside(f.translation):
			f.take_damage(zone.dps * delta / max(0.1, 1.0 - ([0.0, 0.25, 0.4][f.vest] + [0.0, 0.1, 0.2][f.helmet])), null)
	if _zone_msg_phase != zone.phase:
		_zone_msg_phase = zone.phase
		if zone.phase > 0:
			hud.show_banner("New safe zone!  زون جديدة", Color(0.6, 0.8, 1))
			Sound.play("zone")

func _airdrop_check():
	if airdrop == null and now >= AIRDROP_TIME:
		var p = island.random_land_point(1.2, zone.next_center, max(10.0, zone.next_radius * 0.6))
		airdrop = Airdrop.new()
		add_child(airdrop)
		airdrop.setup_drop(self, p + Vector3(0, 110, 0), p.y if island.inside_house(p) == null else p.y)
		hud.show_banner("AIRDROP incoming!  شحنة نازلة", UI.RED, 4.0)
		Sound.play("airdrop")

# ------------------------------------------------------------ player
func _cam_forward():
	return Vector3(-sin(cam_yaw), 0, -cos(cam_yaw))

func _player_control(delta):
	var look = hud.consume_look()
	cam_yaw -= look.x * 0.0055
	cam_pitch = clamp(cam_pitch - look.y * 0.004, -1.2, 0.45)
	var j = hud.joy
	var fwd = _cam_forward()
	var right = Vector3(cos(cam_yaw), 0, -sin(cam_yaw))
	var mv = fwd * (-j.y) + right * j.x
	if mv.length() > 1:
		mv = mv.normalized()
	if full_q != null:
		mv = Vector3.ZERO
	player.move_dir = mv
	if player.state != "ground" or not player.alive:
		return
	_aim_t -= delta
	if _aim_t <= 0:
		_aim_t = 0.1
		aim_target = _find_aim_target()
	if aim_target != null and combat_q == null and full_q == null and now >= next_combat_q and not player.knocked \
			and not player.is_locked_on(aim_target) and not player.is_jammed():
		_ask_combat(aim_target)
	var fire = hud.fire_held and full_q == null
	if fire or (aim_target != null and player.is_locked_on(aim_target)):
		player.facing = atan2(fwd.x, fwd.z)
	if fire and player.can_shoot():
		var chance = 0.35
		if aim_target != null:
			if player.is_locked_on(aim_target):
				chance = 0.95
			elif player.is_jammed():
				chance = 0.0
			player.shoot(aim_target, chance)
		else:
			var from = cam.global_transform.origin
			var to = from - cam.global_transform.basis.z * player.weapon()["range"]
			var hit = get_world().direct_space_state.intersect_ray(from, to, [player], 1)
			player.shoot(null, 0.0, hit.position if not hit.empty() else to)

func _find_aim_target():
	var best = null
	var best_a = 0.2
	var origin = cam.global_transform.origin
	var forward = -cam.global_transform.basis.z
	var rng_w = player.weapon()["range"]
	for f in fighters:
		if f == player or not f.alive or f.state != "ground":
			continue
		var d = player.translation.distance_to(f.translation)
		if d > max(rng_w, 3.0):
			continue
		var dir = (f.eye() - Vector3(0, 0.4, 0) - origin).normalized()
		var ang = forward.angle_to(dir)
		var allowed = 0.2 + clamp(2.0 / max(d, 1.0), 0, 0.5)
		if ang < allowed and ang < best_a + 0.3 and has_los(player.eye(), f.eye()):
			if best == null or ang < best_a:
				best = f
				best_a = ang
	return best

func _update_camera(delta):
	var target = player
	if over and spectate != null and is_instance_valid(spectate) and spectate.alive:
		target = spectate
	var length = 4.2
	var pos = target.translation + Vector3(0, 1.6, 0)
	match target.state:
		"plane":
			pos = plane_pos
			length = 34
		"fall", "chute":
			length = 10
	if target.knocked:
		length = 3.5
	cam_rig.translation = cam_rig.translation.linear_interpolate(pos, min(1.0, delta * 12)) if cam_rig.translation.distance_to(pos) < 30 else pos
	cam_rig.rotation.y = cam_yaw
	cam_pitch_node.rotation.x = cam_pitch if target.state == "ground" else min(cam_pitch, -0.35)
	spring.spring_length = lerp(spring.spring_length, length, min(1.0, delta * 4))
	cam.h_offset = 0.6 if target.state == "ground" else 0.0
	# never look from under the ground
	var cp = cam.global_transform.origin
	var gh = island.height(cp.x, cp.z) + 0.5
	if cp.y < gh:
		cam_pitch = min(0.45, cam_pitch + 0.02)

func _near_crate():
	var best = null
	var bd = 2.6
	for c in crates:
		if c.state == "ready":
			var d = c.translation.distance_to(player.translation)
			if d < bd:
				bd = d
				best = c
	if airdrop != null and airdrop.ready_to_open() and airdrop.translation.distance_to(player.translation) < 3.2:
		best = airdrop
	return best

func _update_hud():
	var p = player
	hud.update_player(p)
	var alive = alive_count()
	hud.set_label(hud.alive_label, "Alive  %d" % alive)
	hud.set_label(hud.kills_label, "Kills  %d" % p.kills)
	var learned = 0
	for w in Session.words:
		if Session.right.get(w["id"], 0) > 0:
			learned += 1
	hud.set_label(hud.words_label, "WORDS  %d / %d" % [learned, Session.words.size()])
	var fw = Quiz.pick_word()
	if fw != null:
		hud.set_label(hud.focus_label, "Next:  " + fw["word"] + "  =  " + fw["arabic"])
	# zone timer
	var tts = zone.time_to_shrink()
	if zone.phase >= zone.PHASES.size():
		hud.set_label(hud.zone_label, "Final zone")
	elif zone.shrinking:
		hud.set_label(hud.zone_label, "Zone shrinking!")
	else:
		hud.set_label(hud.zone_label, "Zone shrinks in %d:%02d" % [int(tts) / 60, int(tts) % 60])
	var ground = p.state == "ground" and p.alive and full_q == null
	hud.show_button("jump", p.state == "plane" and full_q == null)
	hud.show_button("fire", ground and not p.knocked)
	var c = _near_crate() if ground and not p.knocked else null
	hud.show_button("open", c != null, "AIRDROP" if c == airdrop and c != null else "OPEN")
	var can_heal = (p.medkits > 0 and p.hp < 100) or (p.bandages > 0 and p.hp < 75)
	hud.show_button("heal", ground and not p.knocked and can_heal and p.heal_left <= 0)
	var need_tp = ground and not p.knocked and teleports_left > 0 and (zone.outside(p.translation) or (zone.shrinking and zone.outside_next(p.translation)))
	hud.show_button("teleport", need_tp, "TELEPORT %d" % teleports_left)
	hud.show_button("revive", p.knocked and p.alive and full_q == null, "REVIVE")
	match p.state:
		"plane":
			hud.set_label(hud.plane_info, "In the plane: %d players   -   tap JUMP" % plane_count())
		"fall", "chute":
			hud.set_label(hud.plane_info, "Altitude %d m" % int(p.translation.y - island.height(p.translation.x, p.translation.z)))
		_:
			hud.set_label(hud.plane_info, "")
	# aim info
	if aim_target != null and p.state == "ground":
		var status = ""
		var col = UI.RED
		if p.is_locked_on(aim_target):
			status = "  LOCKED"
			col = UI.GREEN
		elif p.is_jammed():
			status = "  MISSING..."
		hud.set_label(hud.aim_label, aim_target.display_name + status)
		hud.aim_label.add_color_override("font_color", col)
		hud.crosshair.set_state(col, 7.0)
	else:
		hud.set_label(hud.aim_label, "")
		hud.crosshair.set_state(Color(1, 1, 1, 0.9), 10.0)
	hud.crosshair.visible = p.state == "ground" and p.alive

func plane_count():
	var n = 0
	for f in fighters:
		if f.state == "plane":
			n += 1
	return n

func alive_count():
	var n = 0
	for f in fighters:
		if f.alive:
			n += 1
	return n

# ------------------------------------------------------------ buttons & questions
func _on_button(n):
	match n:
		"jump":
			player.jump_out()
			Sound.loop("plane_loop", false)
			hud.show_banner("Steer with the joystick!", UI.WHITE, 2.5)
		"open":
			var c = _near_crate()
			if c != null:
				if c == airdrop:
					_ask_full(Quiz.make(Quiz.pick_word(), "spell"), 30.0, "AIRDROP - spell it!", UI.RED, "_crate_answer", [c])
				else:
					_ask_full(Quiz.make(Quiz.pick_word()), 15.0, "WORD CRATE", UI.GOLD, "_crate_answer", [c])
		"heal":
			if player.start_heal():
				hud.show_banner("Healing...", Color("26a69a"), 1.5)
		"teleport":
			_ask_full(Quiz.make(Quiz.pick_word()), 12.0, "TELEPORT INTO THE ZONE", Color("7e57c2"), "_teleport_answer", [])
		"revive":
			revive_streak = 0
			_ask_revive()
		"slot1", "slot2":
			var guns = []
			for g in player.weapons:
				if g != "fists":
					guns.append(g)
			var i = 0 if n == "slot1" else 1
			if i < guns.size():
				player.switch_weapon(guns[i])

func _ask_full(q, seconds, title, color, method, args):
	if full_q != null:
		return
	if combat_q != null:
		combat_q.queue_free()
		combat_q = null
		hud.compact_rect = Rect2()
	hud.release_all()
	hud.modal = true
	full_q = QuestionPanel.new().setup(q, false, seconds, title, color)
	hud_layer.add_child(full_q)
	full_q.connect("answered", self, "_full_answered", [q, method, args])

func _full_answered(ok, q, method, args):
	full_q = null
	hud.modal = false
	_count(q, ok)
	callv(method, [ok] + args)

func _count(q, ok):
	answered += 1
	if ok:
		answered_ok += 1
	Session.count_answer(q.word, ok)

func _crate_answer(ok, c):
	if not is_instance_valid(c):
		return
	c.open_by(player, ok)

func _teleport_answer(ok):
	if ok:
		teleports_left -= 1
		var p = island.random_land_point(1.0, zone.next_center, max(4.0, zone.next_radius * 0.6))
		player.translation = p
		hud.show_banner("Teleported!  اتنقلت جوه الزون", Color(0.7, 0.6, 1))
	else:
		hud.show_banner("Wrong answer - run!", UI.RED)

func _ask_revive():
	_ask_full(Quiz.make(Quiz.pick_word()), 10.0, "REVIVE  %d / 3 in a row" % (revive_streak + 1), UI.GREEN, "_revive_answer", [])

func _revive_answer(ok):
	if not player.alive:
		return
	if ok:
		revive_streak += 1
		if revive_streak >= 3:
			player.knocked = false
			player.revive_used = true
			player.hp = 35
			hud.show_banner("REVIVED!  قمت تاني", UI.GREEN)
			Sound.play("heal")
		else:
			_ask_revive()
	else:
		revive_streak = 0
		hud.show_banner("Streak lost - try again", UI.RED)

func _ask_combat(target):
	combat_target = target
	combat_q = QuestionPanel.new().setup(Quiz.make(Quiz.pick_word()), true, 7.0, "AIM: answer to hit " + target.display_name, UI.RED)
	hud_layer.add_child(combat_q)
	var vs = get_viewport().get_visible_rect().size
	hud.compact_rect = Rect2(vs.x * 0.2, vs.y * 0.02, vs.x * 0.6, vs.y * 0.34)
	combat_q.connect("answered", self, "_combat_answered", [combat_q.q, target])

func _combat_answered(ok, q, target):
	combat_q = null
	hud.compact_rect = Rect2()
	_count(q, ok)
	next_combat_q = now + 1.0
	if ok:
		player.lock_target = target
		player.lock_until = now + 15.0
		hud.show_banner("LOCKED ON!", UI.GREEN, 1.2)
	else:
		player.jam_until = now + 3.0
		hud.show_banner("Shots will miss for 3s", UI.RED, 1.5)

# ------------------------------------------------------------ helpers for bots
func has_los(a, b):
	var r = get_world().direct_space_state.intersect_ray(a, b, [], 1)
	return r.empty() and island.terrain_clear(a, b)

func find_enemy(me, max_range):
	var cands = []
	for f in fighters:
		if f == me or not f.alive or f.state != "ground":
			continue
		var d = me.translation.distance_to(f.translation)
		if d < max_range:
			cands.append([d, f])
	cands.sort_custom(self, "_by_first")
	for i in min(3, cands.size()):
		if has_los(me.eye(), cands[i][1].eye()):
			return cands[i][1]
	return null

func _by_first(a, b):
	return a[0] < b[0]

func nearest_crate(pos, max_d):
	var best = null
	var bd = max_d
	for c in crates:
		if c.state != "ready":
			continue
		if c.claimed_by != null and is_instance_valid(c.claimed_by) and c.claimed_by.alive:
			continue
		var d = c.translation.distance_to(pos)
		if d < bd:
			bd = d
			best = c
	return best

func zone_wants_move(pos):
	if zone.phase < 0:
		return false
	return zone.outside(pos) or (zone.time_to_shrink() < 25 and zone.outside_next(pos))

func zone_point():
	return island.random_land_point(1.0, zone.next_center, max(3.0, zone.next_radius * 0.7))

func cover_point(from, enemy):
	var best = null
	var bd = 16.0
	for o in island.obstacles:
		var d = o.distance_to(from)
		if d < bd:
			bd = d
			best = o
	if best == null:
		return null
	var away = best - enemy
	away.y = 0
	var p = best + away.normalized() * 1.6
	p.y = island.height(p.x, p.z)
	return p

# ------------------------------------------------------------ events
func on_hit(victim, attacker, amount):
	if attacker == player and victim != player:
		hud.crosshair.hit()
		Sound.play("hit", -4)
	if victim == player and attacker != null:
		hud.damage_taken()

func on_knocked(f, attacker):
	Sound.play("knock")
	hud.show_banner("KNOCKED! Answer 3 in a row to revive", UI.RED, 4.0)
	hud.add_feed((attacker.display_name if attacker else "Zone") + " knocked " + f.display_name, UI.ORANGE)
	if combat_q != null:
		combat_q.queue_free()
		combat_q = null

func on_death(f, killer):
	if killer != null and killer != f:
		killer.kills += 1
	var how = " killed " if killer != null else " died in the zone: "
	var text = (killer.display_name + how + f.display_name) if killer != null else (f.display_name + " died in the zone")
	var col = UI.GOLD if killer == player else (UI.RED if f == player else UI.WHITE)
	hud.add_feed(text, col)
	if killer == player:
		Sound.play("kill")
		hud.show_banner("You eliminated " + f.display_name, UI.GOLD, 2.0)
	var alive = alive_count()
	if f == player:
		rank = alive + 1
		spectate = killer
		_end(false)
	elif alive == 1 and player.alive:
		rank = 1
		_end(true)

func on_crate_opened(c, f, loot):
	if f == player:
		Sound.play("pickup")
		UI.toast(PoolStringArray(loot).join("   "), UI.GREEN)

func on_crate_locked(c, f):
	if f == player:
		hud.show_banner("Crate locked!  الصندوق اتقفل", UI.RED, 2.0)

# ------------------------------------------------------------ end
func _end(win):
	if over:
		return
	over = true
	won = win
	Sound.stop_loops()
	hud.release_all()
	if full_q != null:
		full_q.queue_free()
		full_q = null
	if combat_q != null:
		combat_q.queue_free()
		combat_q = null
	for n in hud.buttons:
		hud.show_button(n, false)
	Session.result = {"won": win, "rank": rank, "players": fighters.size(), "kills": player.kills,
		"answered": answered, "correct": answered_ok, "time": now}
	var layer = CanvasLayer.new()
	layer.layer = 20
	add_child(layer)
	var root = Control.new()
	root.anchor_right = 1
	root.anchor_bottom = 1
	root.theme = UI.theme
	layer.add_child(root)
	var dim = ColorRect.new()
	dim.color = Color(0, 0, 0, 0.35 if win else 0.5)
	UI.add(root, dim, 0, 0, 1, 1)
	if win:
		var t1 = UI.label("WINNER WINNER", 86, UI.GOLD)
		UI.add(root, t1, 0, 0.2, 1, 0.38)
		var t2 = UI.label("WORD DINNER!", 86, UI.WHITE)
		UI.add(root, t2, 0, 0.36, 1, 0.54)
		Sound.say_file("winner")
	else:
		var t1 = UI.label("ELIMINATED", 72, UI.RED)
		UI.add(root, t1, 0, 0.22, 1, 0.38)
		var by = "by " + (spectate.display_name if spectate != null and is_instance_valid(spectate) else "the zone")
		var t2 = UI.label(by, 40, UI.WHITE)
		UI.add(root, t2, 0, 0.38, 1, 0.48)
	var t3 = UI.label("#%d / %d     Kills %d     Answers %d/%d" % [rank, fighters.size(), player.kills, answered_ok, answered], 36, UI.WHITE)
	UI.add(root, t3, 0, 0.55, 1, 0.64)
	var b = UI.button("Continue  >", UI.GREEN, 38)
	UI.add(root, b, 0.36, 0.72, 0.64, 0.84)
	b.connect("pressed", self, "_continue")

func _continue():
	UI.go("Results")

func _notification(what):
	if what == MainLoop.NOTIFICATION_WM_GO_BACK_REQUEST and not over:
		hud.show_banner("Finish the match first!", UI.WHITE, 1.5)

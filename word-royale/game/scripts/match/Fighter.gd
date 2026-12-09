extends KinematicBody
# Shared by the player and the bots: moving, falling from the plane, parachute,
# health / armor / healing, weapons, shooting, getting knocked and dying.

const Look = preload("res://scripts/match/Look.gd")
const Weapons = preload("res://scripts/match/Weapons.gd")

const SPEED = 5.2
const FALL_SPEED = 34.0
const CHUTE_SPEED = 7.0
const CHUTE_HEIGHT = 60.0

var game            # Match.gd
var island
var display_name = ""
var is_player = false
var outfit = {}
var hp = 100.0
var alive = true
var knocked = false
var revive_used = false
var helmet = 0
var vest = 0
var medkits = 0
var bandages = 0
var weapons = ["fists"]
var current = "fists"
var ammo = 0
var kills = 0
var state = "plane"          # plane, fall, chute, ground, dead
var move_dir = Vector3.ZERO   # wanted horizontal movement (length 0..1)
var facing = 0.0              # yaw in radians
var cooldown = 0.0
var lock_target = null        # answered correctly -> shots on this target hit
var lock_until = 0.0
var jam_until = 0.0           # answered wrong -> shots miss until this time
var heal_left = 0.0
var heal_kind = ""
var dead_time = 0.0
var last_attacker = null
var speed_now = 0.0

var model : Spatial
var body_mi : MeshInstance
var leg_l : Spatial
var leg_r : Spatial
var gun_mi : MeshInstance
var chute_mi : MeshInstance
var _anim = 0.0
var _step_t = 0.0

func setup(g, name_text, outfit_colors, player = false):
	game = g
	island = g.island
	display_name = name_text
	outfit = outfit_colors
	is_player = player
	collision_layer = 2
	collision_mask = 1
	var cs = CollisionShape.new()
	var cap = CapsuleShape.new()
	cap.radius = 0.38
	cap.height = 1.0
	cs.shape = cap
	cs.rotation_degrees = Vector3(90, 0, 0)
	cs.translation = Vector3(0, 0.9, 0)
	add_child(cs)
	model = Spatial.new()
	add_child(model)
	body_mi = MeshInstance.new()
	model.add_child(body_mi)
	leg_l = _leg(-0.13)
	leg_r = _leg(0.13)
	gun_mi = MeshInstance.new()
	gun_mi.translation = Vector3(0.2, 1.13, 0.38)
	gun_mi.material_override = Look.mat()
	model.add_child(gun_mi)
	chute_mi = MeshInstance.new()
	chute_mi.mesh = Look.chute_mesh(outfit["shirt"])
	chute_mi.material_override = Look.mat(false, true)
	chute_mi.visible = false
	add_child(chute_mi)
	refresh_model()
	return self

func _leg(x):
	var pivot = Spatial.new()
	pivot.translation = Vector3(x, 0.86, 0)
	var mi = MeshInstance.new()
	mi.mesh = Look.leg_mesh(outfit)
	mi.material_override = Look.mat()
	pivot.add_child(mi)
	model.add_child(pivot)
	return pivot

func refresh_model():
	body_mi.mesh = Look.body_mesh(outfit, helmet, vest)
	body_mi.material_override = Look.mat()
	gun_mi.mesh = Look.gun_mesh(current)
	gun_mi.visible = gun_mi.mesh != null

func weapon():
	return Weapons.DATA[current]

func eye():
	return global_transform.origin + Vector3(0, 1.55 if not knocked else 0.5, 0)

func ground_y(p):
	var hs = island.inside_house(p)
	if hs != null:
		return hs["center"].y
	return max(island.height(p.x, p.z), -0.9)

# ------------------------------------------------------------ movement
func _physics_process(delta):
	if state == "dead":
		dead_time += delta
		if dead_time > 4.0:
			visible = false
		return
	cooldown = max(0.0, cooldown - delta)
	if heal_left > 0:
		heal_left -= delta
		if heal_left <= 0:
			_finish_heal()
	var p = translation
	match state:
		"plane":
			translation = game.plane_pos
			visible = false
			return
		"fall", "chute":
			visible = true
			var hsp = 22.0 if state == "fall" else 9.0
			var md = move_dir
			if md.length() < 0.1 and island.height(p.x, p.z) < 0.6:
				md = Vector3(-p.x, 0, -p.z).normalized()   # nobody steering over the sea: glide to the island
			var v = md * hsp
			v.y = -FALL_SPEED if state == "fall" else -CHUTE_SPEED
			p += v * delta
			p.x = clamp(p.x, -175, 175)
			p.z = clamp(p.z, -175, 175)
			var g = ground_y(p)
			if state == "fall" and p.y - g < CHUTE_HEIGHT:
				state = "chute"
				chute_mi.visible = true
				if is_player:
					Sound.loop("wind_loop", false)
			if p.y <= g:
				p.y = g
				state = "ground"
				chute_mi.visible = false
				model.rotation = Vector3.ZERO
				_on_landed()
			translation = p
			if move_dir.length() > 0.1:
				facing = atan2(move_dir.x, move_dir.z)
			rotation.y = facing
			model.rotation.x = 0.6 if state == "fall" else 0.0
			return
	# on the ground
	var spd = SPEED
	if knocked:
		spd = 1.4
	elif heal_left > 0:
		spd = 1.8
	var want = move_dir * spd
	var before = translation
	var v2 = move_and_slide(Vector3(want.x, 0, want.z), Vector3.UP)
	var np = translation
	if island.height(np.x, np.z) < -0.9 or abs(np.x) > 176 or abs(np.z) > 176:
		np = before
	np.y = ground_y(np)
	translation = np
	speed_now = Vector2(v2.x, v2.z).length()
	if speed_now > 0.3 and not is_aiming():
		facing = lerp_angle(facing, atan2(v2.x, v2.z), min(1.0, delta * 10))
	rotation.y = facing
	_animate(delta)

func is_aiming():
	return false

func _animate(delta):
	if knocked:
		model.rotation.x = 1.2
		model.translation.y = 0.25
		leg_l.rotation.x = 0
		leg_r.rotation.x = 0
		return
	model.rotation.x = 0
	model.translation.y = 0
	if speed_now > 0.3:
		_anim += delta * speed_now * 2.2
		var s = sin(_anim) * 0.7
		leg_l.rotation.x = s
		leg_r.rotation.x = -s
		model.translation.y = abs(cos(_anim)) * 0.05
		if is_player:
			_step_t -= delta
			if _step_t <= 0:
				_step_t = 0.36
				Sound.play("step", -14)
	else:
		leg_l.rotation.x = lerp(leg_l.rotation.x, 0, delta * 10)
		leg_r.rotation.x = lerp(leg_r.rotation.x, 0, delta * 10)

func jump_out():
	if state != "plane":
		return
	state = "fall"
	translation = game.plane_pos + Vector3(0, -3, 0)
	visible = true
	if is_player:
		Sound.loop("wind_loop", true, -8)

func _on_landed():
	pass

# ------------------------------------------------------------ items
func best_gun():
	var best = "fists"
	for w in weapons:
		if Weapons.DATA[w]["tier"] > Weapons.DATA[best]["tier"]:
			best = w
	return best

func add_weapon(id):
	if weapons.has(id):
		return false
	var guns = []
	for w in weapons:
		if w != "fists":
			guns.append(w)
	if guns.size() >= 2:
		var worst = guns[0]
		for w in guns:
			if Weapons.DATA[w]["tier"] < Weapons.DATA[worst]["tier"]:
				worst = w
		if Weapons.DATA[worst]["tier"] >= Weapons.DATA[id]["tier"]:
			return false
		weapons.erase(worst)
	weapons.append(id)
	if current == "fists" or Weapons.DATA[id]["tier"] > Weapons.DATA[current]["tier"]:
		current = id
	refresh_model()
	return true

func switch_weapon(id):
	if weapons.has(id):
		current = id
		refresh_model()

# Random loot from a crate (tier grows a little during the match).
func give_loot(rng, rich = false):
	var got = []
	var roll = rng.randf()
	var has_gun = best_gun() != "fists"
	if not has_gun or roll < 0.32 or rich:
		var pool = ["pistol", "pistol", "shotgun", "rifle", "rifle", "sniper"]
		var w = "gold" if rich else pool[rng.randi() % pool.size()]
		if add_weapon(w):
			got.append(Weapons.DATA[w]["name"])
	ammo += 30 if not rich else 90
	got.append("+%d ammo" % (30 if not rich else 90))
	roll = rng.randf()
	if rich:
		helmet = 2
		vest = 2
		medkits += 1
		got.append("Level 2 armor")
		got.append("Medkit")
	elif roll < 0.25 and vest < 2:
		vest += 1
		got.append("Vest Lv.%d" % vest)
	elif roll < 0.45 and helmet < 2:
		helmet += 1
		got.append("Helmet Lv.%d" % helmet)
	elif roll < 0.6:
		medkits += 1
		got.append("Medkit")
	elif roll < 0.85:
		bandages += 2
		got.append("2 Bandages")
	refresh_model()
	return got

func start_heal():
	if knocked or heal_left > 0 or state != "ground":
		return false
	if medkits > 0 and hp < 100:
		heal_kind = "medkit"
		heal_left = 5.0
	elif bandages > 0 and hp < 75:
		heal_kind = "bandage"
		heal_left = 3.0
	else:
		return false
	return true

func _finish_heal():
	if heal_kind == "medkit" and medkits > 0:
		medkits -= 1
		hp = 100
	elif heal_kind == "bandage" and bandages > 0:
		bandages -= 1
		hp = min(75, hp + 20)
	heal_kind = ""
	if is_player:
		Sound.play("heal")

# ------------------------------------------------------------ fighting
func can_shoot():
	if not alive or knocked or state != "ground" or cooldown > 0 or heal_left > 0:
		return false
	return current == "fists" or ammo > 0

func is_jammed():
	return game.now < jam_until

func is_locked_on(t):
	return lock_target == t and game.now < lock_until

# Fire at a target (or at a point if target is null). hit_chance 0..1 per bullet.
func shoot(target, hit_chance, aim_point = null):
	if not can_shoot():
		return false
	var w = weapon()
	cooldown = w["rate"]
	if current != "fists":
		ammo -= 1
	var from = eye() + Vector3(0, -0.35, 0)
	var to
	if target != null:
		to = target.eye() + Vector3(0, -0.35, 0)
		facing = atan2(to.x - from.x, to.z - from.z)
		rotation.y = facing
	elif aim_point != null:
		to = aim_point
	else:
		to = from + Vector3(sin(facing), 0, cos(facing)) * w["range"]
	if is_player:
		Sound.play(w["sound"], -2)
	else:
		Sound.play_at(w["sound"], game, from, 2)
	var dist = from.distance_to(to)
	if current == "fists":
		if target != null and dist <= w["range"] and randf() < max(hit_chance, 0.5):
			target.take_damage(w["dmg"], self)
		return true
	var blocked = not game.has_los(from, to)
	var hits = 0
	for i in w["pellets"]:
		var miss = blocked or target == null or dist > w["range"] or randf() > hit_chance
		var end_point = to
		if miss:
			var spread = 1.6 if w["pellets"] == 1 else 2.5
			end_point = to + Vector3(rand_range(-spread, spread), rand_range(-0.5, spread), rand_range(-spread, spread))
		else:
			hits += 1
		if i < 3:
			game.tracer(from + Vector3(sin(facing), 0, cos(facing)) * 0.6, end_point, current == "gold")
	if hits > 0 and target != null:
		var falloff = 1.0
		if current == "shotgun":
			falloff = clamp(1.3 - dist / w["range"], 0.3, 1.0)
		target.take_damage(w["dmg"] * hits * falloff, self)
	return true

func take_damage(amount, attacker):
	if not alive:
		return
	if state != "ground" and state != "dead":
		amount *= 0.5
	var reduce = [0.0, 0.25, 0.4][vest] + [0.0, 0.1, 0.2][helmet]
	amount *= (1.0 - reduce)
	last_attacker = attacker
	if knocked:
		hp -= amount
		if hp <= 0:
			die(attacker)
		return
	hp -= amount
	if heal_left > 0:
		heal_left = 0
	game.on_hit(self, attacker, amount)
	if hp <= 0:
		if is_player and not revive_used:
			knocked = true
			hp = 100
			game.on_knocked(self, attacker)
		else:
			die(attacker)

func die(killer):
	if not alive:
		return
	alive = false
	knocked = false
	state = "dead"
	hp = 0
	model.rotation.x = 1.5
	model.translation.y = 0.2
	collision_layer = 0
	game.on_death(self, killer)

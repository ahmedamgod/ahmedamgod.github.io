extends "res://scripts/match/Fighter.gd"
# Computer players: land, loot crates (answering with an accuracy %), pick weapons,
# move to the safe zone, spot enemies, take cover, chase and shoot (also each other).

var aim_skill = 0.3          # chance a bullet hits when "locked on"
var answer_acc = 0.6         # chance the bot answers a question right
var reaction = 0.9           # seconds before it starts shooting at a new target
var detect = 45.0            # how far it sees enemies
var jump_at = 0.5            # when it jumps from the plane (0..1 of the route)
var land_target = Vector3.ZERO

var target = null
var target_since = 0.0
var no_los_t = 0.0
var path = []
var path_i = 0
var final_point = null       # walk straight here after the path (inside houses)
var goal_kind = ""
var goal_crate = null
var think_t = 0.0
var strafe = 1.0
var strafe_t = 0.0
var stuck_t = 0.0
var last_pos = Vector3.ZERO
var engaged = null

func set_level(level, rng):
	var l = clamp(level - 1, 0, 6)
	# level 1 bots are easy (the player is still learning), they get sharper every level
	aim_skill = 0.2 + 0.05 * l + rng.randf_range(-0.04, 0.04)
	answer_acc = clamp(0.55 + 0.06 * l + rng.randf_range(-0.1, 0.1), 0.3, 0.95)
	reaction = max(0.35, 1.4 - 0.15 * l + rng.randf_range(-0.2, 0.2))
	detect = 30.0 + 6.0 * l
	jump_at = rng.randf_range(0.12, 0.88)

func _physics_process(delta):
	if not alive:
		._physics_process(delta)
		return
	match state:
		"plane":
			if game.plane_t >= jump_at:
				jump_out()
				land_target = _pick_landing()
		"fall", "chute":
			var d = land_target - translation
			d.y = 0
			move_dir = d.normalized() if d.length() > 2 else Vector3.ZERO
		"ground":
			think_t -= delta
			if think_t <= 0:
				think_t = 0.25 + randf() * 0.1
				_think()
			_follow_path(delta)
			_fight(delta)
	._physics_process(delta)

func _pick_landing():
	var spots = island.crate_spots
	var p = spots[randi() % spots.size()]
	return p + Vector3(rand_range(-8, 8), 0, rand_range(-8, 8))

# ------------------------------------------------------------ decisions
func _think():
	# 1) enemies
	if target != null and (not is_instance_valid(target) or not target.alive or target.state != "ground"
			or translation.distance_to(target.translation) > detect * 1.3 or no_los_t > 2.5):
		target = null
	if target == null:
		var t = game.find_enemy(self, detect)
		if t != null:
			target = t
			target_since = game.now
			no_los_t = 0
			_answer_engagement()
	# 2) where to go
	var has_gun = current != "fists" and ammo > 0
	if target != null and (has_gun or translation.distance_to(target.translation) < 12):
		_plan_fight()
		return
	if game.zone_wants_move(translation):
		if goal_kind != "zone":
			_go(game.zone_point(), "zone")
		return
	if game.airdrop != null and game.airdrop.ready_to_open() and has_gun and translation.distance_to(game.airdrop.translation) < 90:
		if goal_kind != "airdrop":
			_go(game.airdrop.translation, "airdrop")
		_check_airdrop()
		return
	if goal_kind == "loot" and goal_crate != null and is_instance_valid(goal_crate):
		_check_crate()
		return
	var needs = (not has_gun) or ammo < 40 or vest == 0 or helmet == 0 or (medkits + bandages) == 0
	if needs:
		var c = game.nearest_crate(translation, 70.0)
		if c != null:
			c.claimed_by = self
			goal_crate = c
			_go(c.translation, "loot", c.house)
			return
	if goal_kind == "" or path_i >= path.size() and final_point == null:
		var p = game.zone_point()
		_go(p, "wander")

func _answer_engagement():
	engaged = target
	if randf() < answer_acc:
		lock_target = target
		lock_until = game.now + 15.0
	else:
		jam_until = game.now + 3.0

func _plan_fight():
	goal_kind = "fight"
	var d = translation.distance_to(target.translation)
	var rng_w = weapon()["range"]
	path = []
	final_point = null
	if hp < 45 and randf() < 0.5:
		var cover = game.cover_point(translation, target.translation)
		if cover != null:
			final_point = cover
			return
	if d > rng_w * 0.8 or current == "fists":
		final_point = target.translation
	else:
		strafe_t -= 0.3
		if strafe_t <= 0:
			strafe = -strafe
			strafe_t = rand_range(0.8, 2.0)
		var to = (target.translation - translation).normalized()
		var side = Vector3(-to.z, 0, to.x) * strafe
		final_point = translation + side * 4.0

func _go(point, kind, house = null):
	goal_kind = kind
	final_point = null
	if house != null:
		path = island.find_path(translation, house["door"])
		path.append(house["door"])
		final_point = point
	else:
		path = island.find_path(translation, point)
		final_point = point
	path_i = 0

func _follow_path(delta):
	if goal_kind == "fight":
		pass
	var dest = null
	while path_i < path.size():
		var wp = path[path_i]
		if Vector2(wp.x - translation.x, wp.z - translation.z).length() < 2.0:
			path_i += 1
		else:
			dest = wp
			break
	if dest == null and final_point != null:
		if Vector2(final_point.x - translation.x, final_point.z - translation.z).length() < 1.0:
			final_point = null
			if goal_kind != "loot" and goal_kind != "airdrop":
				goal_kind = ""
		else:
			dest = final_point
	if dest == null:
		move_dir = Vector3.ZERO
		return
	var d = dest - translation
	d.y = 0
	move_dir = d.normalized()
	# stuck? try a random side step and re-plan
	stuck_t += delta
	if stuck_t > 1.2:
		if translation.distance_to(last_pos) < 0.6:
			move_dir = Vector3(rand_range(-1, 1), 0, rand_range(-1, 1)).normalized()
			if goal_kind != "fight":
				goal_kind = ""
				path = []
				final_point = translation + move_dir * 4
		stuck_t = 0
		last_pos = translation

func _check_crate():
	if not is_instance_valid(goal_crate) or goal_crate.state != "ready" or (goal_crate.claimed_by != self and goal_crate.claimed_by != null):
		goal_crate = null
		goal_kind = ""
		return
	if translation.distance_to(goal_crate.translation) < 1.6:
		var ok = randf() < answer_acc
		goal_crate.open_by(self, ok)
		goal_crate = null
		goal_kind = ""

func _check_airdrop():
	if translation.distance_to(game.airdrop.translation) < 2.0:
		game.airdrop.open_by(self, randf() < answer_acc * 0.8)
		goal_kind = ""

func _fight(delta):
	if target == null or not is_instance_valid(target):
		return
	var los = game.has_los(eye(), target.eye())
	no_los_t = 0 if los else no_los_t + delta
	if not los:
		return
	facing = atan2(target.translation.x - translation.x, target.translation.z - translation.z)
	if game.now - target_since < reaction:
		return
	if engaged != target or (game.now > jam_until and game.now > lock_until and lock_target == target):
		_answer_engagement()
	elif lock_target != target and game.now > jam_until and engaged == target and game.now - target_since > reaction + 3.0:
		_answer_engagement()
	var d = translation.distance_to(target.translation)
	if d > weapon()["range"]:
		return
	var chance = 0.0
	if not is_jammed():
		chance = aim_skill * (1.0 if is_locked_on(target) else 0.45)
		chance *= clamp(1.25 - d / weapon()["range"], 0.35, 1.0)
		if target.knocked:
			chance = 0.9
		elif target != game.player:
			chance *= 0.55      # bot vs bot fights last longer, so the match is not over too soon
	shoot(target, chance)

func is_aiming():
	return target != null and state == "ground"

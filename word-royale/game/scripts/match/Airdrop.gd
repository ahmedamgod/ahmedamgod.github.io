extends "res://scripts/match/Crate.gd"
# The airdrop: falls slowly with a parachute and red smoke. Harder question (spell the word),
# strong reward (Gold Rifle + level 2 armor + medkit + 90 ammo).

var falling = true
var chute : MeshInstance
var smoke : CPUParticles
var ground_y = 0.0

func setup_drop(g, pos, gy):
	game = g
	ground_y = gy
	translation = pos
	mi = MeshInstance.new()
	mi.mesh = Look.airdrop_mesh()
	mi.material_override = Look.mat()
	add_child(mi)
	chute = MeshInstance.new()
	chute.mesh = Look.chute_mesh(Color(0.85, 0.15, 0.12))
	chute.material_override = Look.mat(false, true)
	chute.scale = Vector3(1.3, 1.3, 1.3)
	add_child(chute)
	marker = MeshInstance.new()
	marker.mesh = Look.marker_mesh(Color(1, 0.2, 0.15))
	marker.material_override = Look.mat(true)
	marker.translation = Vector3(0, 2.6, 0)
	marker.scale = Vector3(2, 2, 2)
	add_child(marker)
	smoke = CPUParticles.new()
	smoke.amount = 14 if UI.low_quality else 26
	smoke.lifetime = 4.0
	var q = QuadMesh.new()
	q.size = Vector2(2.2, 2.2)
	smoke.mesh = q
	var m = SpatialMaterial.new()
	m.flags_unshaded = true
	m.flags_transparent = true
	m.vertex_color_use_as_albedo = true
	m.params_billboard_mode = SpatialMaterial.BILLBOARD_ENABLED
	smoke.material_override = m
	smoke.direction = Vector3(0, 1, 0)
	smoke.spread = 25
	smoke.initial_velocity = 3.0
	smoke.gravity = Vector3(0.6, 0.8, 0)
	smoke.scale_amount = 1.0
	smoke.scale_amount_random = 0.6
	var grad = Gradient.new()
	grad.set_color(0, Color(0.95, 0.15, 0.1, 0.85))
	grad.set_color(1, Color(0.9, 0.3, 0.25, 0.0))
	smoke.color_ramp = grad
	smoke.emitting = false
	add_child(smoke)
	return self

func ready_to_open():
	return state == "ready" and not falling

func animate(delta):
	.animate(delta)
	if falling:
		translation.y -= 4.5 * delta
		if translation.y <= ground_y:
			translation.y = ground_y
			falling = false
			chute.visible = false
			smoke.emitting = true

func open_by(f, ok):
	if state != "ready" or falling:
		return
	if ok:
		state = "open"
		var loot = f.give_loot(game.rng, true)
		mi.visible = false
		marker.visible = false
		smoke.emitting = false
		game.on_crate_opened(self, f, loot)
	else:
		state = "locked"
		marker.visible = false
		mi.mesh = Look.crate_mesh("locked")
		mi.scale = Vector3(1.4, 1.4, 1.4)
		game.on_crate_locked(self, f)

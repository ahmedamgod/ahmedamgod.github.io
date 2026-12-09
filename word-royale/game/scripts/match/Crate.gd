extends Spatial
# A word crate: answer right -> loot, answer wrong -> it locks (red, can't be opened again).

const Look = preload("res://scripts/match/Look.gd")

var game
var state = "ready"          # ready, locked, open
var claimed_by = null
var house = null
var mi : MeshInstance
var marker : MeshInstance
var _t = 0.0

func setup(g, pos, hs):
	game = g
	house = hs
	translation = pos
	rotation.y = randf() * TAU
	mi = MeshInstance.new()
	mi.mesh = Look.crate_mesh("ready")
	mi.material_override = Look.mat()
	add_child(mi)
	marker = MeshInstance.new()
	marker.mesh = Look.marker_mesh(Color(1.0, 0.8, 0.1))
	marker.material_override = Look.mat(true)
	marker.translation = Vector3(0, 1.45, 0)
	add_child(marker)
	return self

func ready_to_open():
	return state == "ready"

func animate(delta):
	_t += delta
	marker.rotation.y = _t * 2.0
	marker.translation.y = 1.45 + sin(_t * 3.0) * 0.12

func open_by(f, ok):
	if state != "ready":
		return
	claimed_by = null
	if ok:
		state = "open"
		var loot = f.give_loot(game.rng)
		mi.visible = false
		marker.visible = false
		game.on_crate_opened(self, f, loot)
	else:
		state = "locked"
		mi.mesh = Look.crate_mesh("locked")
		marker.visible = false
		game.on_crate_locked(self, f)

extends Control
# Minimap: the whole island while flying, the area around you on the ground.
# Shows the safe zone (blue = now, white = next), the plane route, airdrop and you.

var game
var _t = 0.0

func _ready():
	rect_clip_content = true
	mouse_filter = Control.MOUSE_FILTER_IGNORE

func _process(delta):
	_t += delta
	if _t > 0.1:
		_t = 0
		update()

func _view():
	# returns [world centre (Vector2), world size shown (metres)]
	var p = game.player
	if p == null or p.state == "plane" or p.state == "fall":
		return [Vector2.ZERO, 360.0]
	return [Vector2(p.translation.x, p.translation.z), 150.0]

func w2m(v, view):
	var s = rect_size
	return (v - view[0]) / view[1] * s.x + s / 2

func _draw():
	if game == null or game.island == null:
		return
	var s = rect_size
	var view = _view()
	draw_rect(Rect2(Vector2.ZERO, s), Color(0.05, 0.3, 0.45))
	var tex = game.island.minimap_tex
	var tpx = 128.0 / 360.0
	var src = Rect2((view[0] - Vector2(view[1], view[1]) / 2 + Vector2(180, 180)) * tpx, Vector2(view[1], view[1]) * tpx)
	draw_texture_rect_region(tex, Rect2(Vector2.ZERO, s), src)
	var scale = s.x / view[1]
	# town names on the big map
	if view[1] > 300:
		for t in game.island.towns:
			var mp = w2m(t["pos"], view)
			draw_string(UI.font(14), mp - Vector2(28, 0), t["name"], Color(1, 1, 1, 0.9))
	# zone
	var z = game.zone
	if z != null:
		draw_arc(w2m(z.center, view), z.radius * scale, 0, TAU, 48, Color(0.3, 0.55, 1.0), 2.5)
		if z.phase < z.PHASES.size():
			draw_arc(w2m(z.next_center, view), z.next_radius * scale, 0, TAU, 40, Color(1, 1, 1, 0.9), 1.5)
	# plane route
	if game.plane_on:
		draw_line(w2m(game.plane_a, view), w2m(game.plane_b, view), Color(1, 1, 1, 0.6), 2.0)
		var pp = w2m(Vector2(game.plane_pos.x, game.plane_pos.z), view)
		draw_circle(pp, 5, Color(1, 0.9, 0.2))
	# airdrop
	if game.airdrop != null and game.airdrop.state == "ready":
		var ap = w2m(Vector2(game.airdrop.translation.x, game.airdrop.translation.z), view)
		draw_rect(Rect2(ap - Vector2(5, 5), Vector2(10, 10)), Color(1, 0.15, 0.1))
	# me
	var p = game.player
	if p != null and p.state != "plane":
		var mp = w2m(Vector2(p.translation.x, p.translation.z), view)
		var yaw = game.cam_yaw if p.state == "ground" else p.facing
		var f = Vector2(sin(yaw), cos(yaw))
		var r = Vector2(f.y, -f.x)
		draw_colored_polygon(PoolVector2Array([mp + f * 9, mp - f * 6 + r * 6, mp - f * 6 - r * 6]), Color(1, 0.85, 0.1))
	draw_rect(Rect2(Vector2.ZERO, s), Color(1, 1, 1, 0.6), false, 2.0)

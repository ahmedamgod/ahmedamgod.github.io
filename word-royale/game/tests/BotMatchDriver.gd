extends Node

func wait(s):
	yield(get_tree().create_timer(s), "timeout")

func shot(name):
	yield(get_tree(), "idle_frame")
	var img = get_viewport().get_texture().get_data()
	img.flip_y()
	var dir = Directory.new()
	dir.make_dir_recursive("res://tests/shots")
	img.save_png("res://tests/shots/bot_%s.png" % name)

func run():
	Progress.reset()
	get_tree().change_scene("res://scenes/Match.tscn")
	yield(wait(2.0), "completed")
	var m = get_tree().current_scene
	m.simulate_only = true
	m._on_button("jump")
	Engine.time_scale = 4.0
	var t = 0.0
	var fps_sum = 0.0
	var fps_n = 0
	var n = 0
	while not m.over and t < 1500:
		yield(wait(2.0), "completed")
		t += 8.0
		m.player.hp = 100
		m.player.knocked = false
		for p in get_tree().root.get_children():
			pass
		fps_sum += Engine.get_frames_per_second()
		fps_n += 1
		n += 1
		if n % 8 == 0:
			var states = {}
			for f in m.fighters:
				if f.alive:
					states[f.state] = states.get(f.state, 0) + 1
			print("t=%d alive=%d zone=%d r=%d states=%s kills=%s" % [m.now, m.alive_count(), m.zone.phase, m.zone.radius, states, _kills(m)])
		if n % 30 == 0:
			yield(shot("t%d" % int(m.now)), "completed")
	print("BOT MATCH OVER over=%s now=%d alive=%d won=%s avg_fps=%.1f" % [m.over, m.now, m.alive_count(), m.won, fps_sum / max(1, fps_n)])
	yield(shot("end"), "completed")
	get_tree().quit()

func _kills(m):
	var k = 0
	for f in m.fighters:
		k += f.kills
	return k

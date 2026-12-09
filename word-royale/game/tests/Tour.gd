extends Node
# Test driver: goes through every screen, auto-answers questions, takes screenshots into tests/shots/.
# Run: godot --path . res://tests/Tour.tscn

var started = false
var shot_i = 0
var answer_ok = true
var log_t = 0.0

func _ready():
	if get_parent() != get_tree().root or get_tree().current_scene == self:
		# detach from current scene so change_scene does not free us
		call_deferred("_detach")
		return

func _detach():
	var d = Node.new()
	d.set_script(get_script())
	d.name = "TourDriver"
	d.started = true
	get_tree().root.add_child(d)
	d.call_deferred("run")

func wait(s):
	yield(get_tree().create_timer(s), "timeout")

func shot(name):
	yield(get_tree(), "idle_frame")
	yield(get_tree(), "idle_frame")
	var img = get_viewport().get_texture().get_data()
	img.flip_y()
	var dir = Directory.new()
	dir.make_dir_recursive("res://tests/shots")
	shot_i += 1
	img.save_png("res://tests/shots/%02d_%s.png" % [shot_i, name])
	print("SHOT ", name)

func panels():
	var out = []
	for n in _all(get_tree().root):
		if n.get_script() != null and n.get_script().resource_path.ends_with("QuestionPanel.gd") and not n._done:
			out.append(n)
	return out

func _all(n):
	var a = [n]
	for c in n.get_children():
		a += _all(c)
	return a

func answer_all(ok = true):
	for p in panels():
		if p.q.type == "spell":
			p._finish(ok, -1)
		else:
			p._choose(p.q.correct if ok else (p.q.correct + 1) % p.q.options.size())

func run():
	Progress.reset()
	get_tree().change_scene("res://scenes/Menu.tscn")
	yield(wait(2.5), "completed")
	yield(shot("menu"), "completed")
	get_tree().change_scene("res://scenes/Mission.tscn")
	yield(wait(2.0), "completed")
	yield(shot("mission"), "completed")
	get_tree().change_scene("res://scenes/QuizScreen.tscn")
	yield(wait(1.5), "completed")
	yield(shot("quiz_q1"), "completed")
	for i in 10:
		answer_all(i != 3)
		yield(wait(2.0), "completed")
		if i == 2:
			yield(shot("quiz_q4"), "completed")
	yield(wait(1.0), "completed")
	yield(shot("quiz_result"), "completed")
	get_tree().change_scene("res://scenes/Lobby.tscn")
	yield(wait(4.0), "completed")
	yield(shot("lobby"), "completed")
	get_tree().change_scene("res://scenes/Match.tscn")
	yield(wait(3.0), "completed")
	yield(shot("match_plane"), "completed")
	var m = get_tree().current_scene
	yield(wait(4.0), "completed")
	m._on_button("jump")
	yield(wait(3.0), "completed")
	yield(shot("match_fall"), "completed")
	Engine.time_scale = 3.0
	var t = 0.0
	var shots = 0
	var opened = false
	while t < 600 and is_instance_valid(m) and not m.over:
		yield(wait(1.0), "completed")
		t += 3.0
		answer_all(randf() < 0.75)
		if m.player.state == "ground" and not opened:
			var c = m._near_crate()
			if c == null:
				c = m.nearest_crate(m.player.translation, 60)
				if c != null:
					m.player.translation = c.translation + Vector3(1.5, 0, 0)
			else:
				opened = true
				Engine.time_scale = 1.0
				m._on_button("open")
				yield(wait(1.0), "completed")
				yield(shot("match_crate_q"), "completed")
				answer_all(true)
				yield(wait(2.0), "completed")
				yield(shot("match_ground"), "completed")
				Engine.time_scale = 3.0
		if int(t) % 30 == 0:
			print("t=%d alive=%d player=%s hp=%d zone=%d" % [t, m.alive_count(), m.player.state, m.player.hp, m.zone.phase])
		if int(t) % 120 == 0 and shots < 4:
			shots += 1
			yield(shot("match_t%d" % int(t)), "completed")
	Engine.time_scale = 1.0
	print("MATCH OVER won=%s rank=%d alive=%d" % [m.won, m.rank, m.alive_count()])
	yield(wait(3.0), "completed")
	yield(shot("match_end"), "completed")
	get_tree().change_scene("res://scenes/Results.tscn")
	yield(wait(1.5), "completed")
	yield(shot("results_practice"), "completed")
	for i in 60:
		if panels().empty():
			break
		answer_all(true)
		yield(wait(1.2), "completed")
	yield(wait(1.5), "completed")
	yield(shot("results"), "completed")
	print("TOUR DONE")
	get_tree().quit()

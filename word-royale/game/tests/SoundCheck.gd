extends Node
# Every one-shot sound and word voice must stop by itself (OGG import defaults to looping in Godot 3).
func _ready():
	var bad = []
	var d = Directory.new()
	for folder in ["res://data/sfx/", "res://data/audio/"]:
		d.open(folder)
		d.list_dir_begin(true)
		var f = d.get_next()
		while f != "":
			if f.ends_with(".ogg"):
				var s = load(folder + f)
				var should = f.begins_with("plane_loop") or f.begins_with("wind_loop")
				if s.loop != should:
					bad.append(f)
			f = d.get_next()
	print("SOUND CHECK bad=", bad)
	Sound.play("correct")
	Sound.say(Words.all[0])
	Sound.loop("plane_loop", true)
	yield(get_tree().create_timer(4.0), "timeout")
	var still = 0
	for p in Sound._players:
		if p.playing:
			still += 1
	print("after 4s: sfx playing=", still, " voice playing=", Sound._voice.playing, " plane loop playing=", Sound._loops["plane_loop"].playing)
	get_tree().quit()

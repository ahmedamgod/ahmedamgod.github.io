extends Spatial
# Test: build the island and save screenshots from the air and the ground.
func _ready():
	var t0 = OS.get_ticks_msec()
	var island = preload("res://scripts/match/Island.gd").new()
	add_child(island)
	island.build(7, OS.get_environment("THEME") if OS.get_environment("THEME") != "" else "desert")
	print("island built in ", OS.get_ticks_msec() - t0, " ms; houses ", island.houses.size(), " crates ", island.crate_spots.size(), " towns ", island.towns.size(), " nav ", island.astar.get_point_count())
	var cam = Camera.new()
	cam.far = 1500
	add_child(cam)
	cam.translation = Vector3(-120, 140, 160)
	cam.look_at(Vector3(0, 0, 20), Vector3.UP)
	yield(get_tree().create_timer(0.3), "timeout")
	_shot("air")
	var t = island.towns[0]["pos"]
	var p = Vector3(t.x + 26, 0, t.y + 26)
	p.y = island.height(p.x, p.z) + 4
	cam.translation = p
	cam.look_at(Vector3(t.x, island.height(t.x, t.y) + 1, t.y), Vector3.UP)
	yield(get_tree().create_timer(0.3), "timeout")
	_shot("ground")
	get_tree().quit()

func _shot(n):
	var img = get_viewport().get_texture().get_data()
	img.flip_y()
	img.save_png("res://tests/out_" + n + ".png")

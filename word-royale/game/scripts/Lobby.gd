extends Spatial
# Waiting area before the match: players (bots) join until the lobby is full, then countdown.

const Look = preload("res://scripts/match/Look.gd")
const NAMES = ["Sam", "Max", "Leo", "Zoe", "Mia", "Jack", "Lily", "Noah", "Emma", "Liam", "Ava", "Ethan",
	"Ella", "Ryan", "Nora", "Adam", "Ruby", "Owen", "Lucy", "Finn", "Ivy", "Kai", "Luna", "Theo", "Rose", "Jake", "Amy", "Ben", "Kate"]
var total = 24
var joined = 1
var t = 0.0
var next_join = 0.6
var countdown = -1.0
var players_l
var status_l
var feed
var cam
var rng = RandomNumberGenerator.new()
var names = []
var spin = 0.0

func _ready():
	rng.randomize()
	Session.prepare()
	total = min(30, 22 + 2 * Session.level)
	names = NAMES.duplicate()
	names.shuffle()
	_build_world()
	var layer = CanvasLayer.new()
	add_child(layer)
	var root = UI.screen_root(layer)
	var top = UI.panel(Color(0, 0, 0, 0.5), 0)
	UI.add(root, top, 0, 0, 1, 0.13)
	var title = UI.label("WAITING FOR PLAYERS", 40, UI.GOLD, Label.ALIGN_LEFT)
	UI.add(top, title, 0.03, 0, 0.6, 1)
	players_l = UI.label("", 44, UI.WHITE, Label.ALIGN_RIGHT)
	UI.add(top, players_l, 0.6, 0, 0.97, 1)
	status_l = UI.label("", 54, UI.WHITE)
	UI.add(root, status_l, 0, 0.78, 1, 0.9)
	var words = UI.panel(Color(0, 0, 0, 0.45), 16)
	UI.add(root, words, 0.02, 0.17, 0.3, 0.75)
	var wl = UI.label("THIS ROUND'S WORDS", 26, UI.GOLD)
	UI.add(words, wl, 0, 0.01, 1, 0.1)
	var txt = ""
	for w in Session.words:
		txt += w["word"] + "  =  " + w["arabic"] + "\n"
	var list = UI.label(txt.strip_edges(), 24, UI.WHITE)
	UI.add(words, list, 0.04, 0.1, 0.96, 0.98)
	feed = VBoxContainer.new()
	feed.mouse_filter = Control.MOUSE_FILTER_IGNORE
	UI.add(root, feed, 0.7, 0.17, 0.98, 0.75)
	_update()

func _build_world():
	var env = Environment.new()
	env.background_mode = Environment.BG_SKY
	var sky = ProceduralSky.new()
	sky.sky_top_color = Color(0.3, 0.55, 0.9)
	sky.sky_horizon_color = Color(0.85, 0.9, 0.95)
	env.background_sky = sky
	env.ambient_light_color = Color(0.8, 0.85, 0.9)
	env.ambient_light_energy = 0.6
	var we = WorldEnvironment.new()
	we.environment = env
	add_child(we)
	var sun = DirectionalLight.new()
	sun.rotation_degrees = Vector3(-50, -30, 0)
	sun.shadow_enabled = not UI.low_quality
	add_child(sun)
	var ground = MeshInstance.new()
	var cyl = CylinderMesh.new()
	cyl.top_radius = 18
	cyl.bottom_radius = 19
	cyl.height = 1
	cyl.radial_segments = 24
	ground.mesh = cyl
	var gm = SpatialMaterial.new()
	gm.albedo_color = Color(0.9, 0.75, 0.5)
	ground.material_override = gm
	ground.translation = Vector3(0, -0.5, 0)
	add_child(ground)
	var sea = MeshInstance.new()
	var pm = PlaneMesh.new()
	pm.size = Vector2(4000, 4000)
	sea.mesh = pm
	var sm = SpatialMaterial.new()
	sm.albedo_color = Color(0.1, 0.5, 0.7)
	sea.material_override = sm
	sea.translation = Vector3(0, -0.8, 0)
	add_child(sea)
	_add_person(Vector3(0, 0, 0), {"shirt": Color("ff7a00"), "pants": Color("263238"), "skin": Color("e0ac69"), "hair": Color("2b1b0e")}, PI)
	cam = Camera.new()
	add_child(cam)
	cam.translation = Vector3(0, 3.2, -7.5)
	cam.look_at(Vector3(0, 1.4, 0), Vector3.UP)

func _add_person(p, outfit, yaw):
	var root = Spatial.new()
	root.translation = p
	root.rotation.y = yaw
	var body = MeshInstance.new()
	body.mesh = Look.body_mesh(outfit, 0, 0)
	body.material_override = Look.mat()
	root.add_child(body)
	for x in [-0.13, 0.13]:
		var leg = MeshInstance.new()
		leg.mesh = Look.leg_mesh(outfit)
		leg.material_override = Look.mat()
		leg.translation = Vector3(x, 0.86, 0)
		root.add_child(leg)
	add_child(root)
	return root

func _process(delta):
	t += delta
	spin += delta * 0.15
	cam.translation = Vector3(sin(spin + PI) * 7.5, 3.2, cos(spin + PI) * 7.5)
	cam.look_at(Vector3(0, 1.2, 0), Vector3.UP)
	if joined < total:
		next_join -= delta
		if next_join <= 0:
			next_join = rng.randf_range(0.15, 0.45)
			joined += 1
			var n = "Bot_" + names[(joined - 2) % names.size()]
			var l = UI.label(n + " joined", 24, UI.WHITE, Label.ALIGN_RIGHT)
			feed.add_child(l)
			if feed.get_child_count() > 9:
				feed.get_child(0).queue_free()
			var a = rng.randf() * TAU
			var r = rng.randf_range(3, 15)
			_add_person(Vector3(cos(a) * r, 0, sin(a) * r), Look.random_outfit(rng), rng.randf() * TAU)
			Sound.play("click", -10)
			if joined == total:
				countdown = 5.0
			_update()
	elif countdown > 0:
		var before = int(ceil(countdown))
		countdown -= delta
		if int(ceil(countdown)) != before and countdown > 0:
			Sound.play("countdown")
		_update()
		if countdown <= 0:
			Sound.play("go")
			UI.go("Match")

func _update():
	players_l.text = "Players  %d / %d" % [joined, total]
	if countdown > 0:
		status_l.text = "Match starts in %d" % int(ceil(countdown))
	else:
		status_l.text = "Waiting..."

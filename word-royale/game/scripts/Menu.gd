extends Spatial
# Main menu with the island slowly turning behind it.

const Island = preload("res://scripts/match/Island.gd")
const Look = preload("res://scripts/match/Look.gd")
var cam : Camera
var t = 0.0
var root

func _ready():
	var island = Island.new()
	add_child(island)
	var themes = ["desert", "city", "forest", "snow"]
	island.build(Progress.data["level"] * 1000 + 3, themes[(Progress.data["level"] - 1) % 4], false)
	cam = Camera.new()
	cam.far = 900
	add_child(cam)
	# the player's character on the beach
	var hero = MeshInstance.new()
	hero.mesh = Look.body_mesh({"shirt": Color("ff7a00"), "pants": Color("263238"), "skin": Color("e0ac69"), "hair": Color("2b1b0e")}, 1, 1)
	hero.material_override = Look.mat()
	add_child(hero)
	hero.visible = false
	_build_ui()

func _build_ui():
	var layer = CanvasLayer.new()
	add_child(layer)
	root = UI.screen_root(layer)
	var shade = ColorRect.new()
	shade.color = Color(0, 0, 0, 0.25)
	shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	UI.add(root, shade, 0, 0, 1, 1)
	var logo = UI.label("WORD ROYALE", 110, UI.GOLD)
	logo.add_constant_override("shadow_offset_x", 5)
	logo.add_constant_override("shadow_offset_y", 5)
	UI.add(root, logo, 0, 0.06, 1, 0.26)
	var sub = UI.label("معركة الكلمات  -  learn words, win battles", 34, UI.WHITE)
	UI.add(root, sub, 0, 0.25, 1, 0.33)
	# player card
	var card = UI.panel(Color(0, 0, 0, 0.55), 20, Color(1, 1, 1, 0.15))
	UI.add(root, card, 0.03, 0.4, 0.31, 0.86)
	var d = Progress.data
	var lines = [
		[d.get("name", "Ahmed"), 40, UI.GOLD],
		["Level %d  -  Round %d" % [d["level"], d["round"]], 30, UI.WHITE],
		["Words learned: %d" % Progress.learned_count(), 28, UI.WHITE],
		["Wins: %d     Kills: %d" % [d.get("wins", 0), d.get("kills", 0)], 28, UI.WHITE],
		["Coins: %d" % d.get("coins", 0), 28, UI.GOLD],
	]
	for i in lines.size():
		var l = UI.label(lines[i][0], lines[i][1], lines[i][2], Label.ALIGN_LEFT)
		UI.add(card, l, 0.07, 0.04 + i * 0.18, 0.95, 0.2 + i * 0.18)
	var play = UI.button("PLAY", UI.ORANGE, 64)
	UI.add(root, play, 0.62, 0.52, 0.95, 0.72)
	play.connect("pressed", self, "_play")
	var gfx = UI.button("Graphics: " + ("LOW" if UI.low_quality else "HIGH"), Color(0.2, 0.25, 0.35), 26)
	UI.add(root, gfx, 0.62, 0.76, 0.78, 0.86)
	gfx.connect("pressed", self, "_toggle_gfx", [gfx])
	var reset = UI.button("Reset", Color(0.35, 0.2, 0.2), 26)
	UI.add(root, reset, 0.8, 0.76, 0.95, 0.86)
	reset.connect("pressed", self, "_reset")
	var credit = UI.label("Pictures: OpenMoji (CC BY-SA 4.0)   Fonts: Lilita One, Lalezar (OFL)   Voice: Kokoro", 16, Color(1, 1, 1, 0.6))
	UI.add(root, credit, 0, 0.94, 1, 0.99)

func _process(delta):
	t += delta * 0.05
	cam.translation = Vector3(sin(t) * 210, 95, cos(t) * 210)
	cam.look_at(Vector3(0, 0, 0), Vector3.UP)

func _play():
	Session.prepare(true)
	UI.go("Mission")

func _toggle_gfx(b):
	UI.low_quality = not UI.low_quality
	b.text = "Graphics: " + ("LOW" if UI.low_quality else "HIGH")

func _reset():
	Progress.reset()
	UI.go("Menu")

func _notification(what):
	if what == MainLoop.NOTIFICATION_WM_GO_BACK_REQUEST:
		get_tree().quit()

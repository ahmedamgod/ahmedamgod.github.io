# Builds the low-poly 3D models (characters, plane, parachute, crates) from code.
extends Reference
const Weapons = preload("res://scripts/match/Weapons.gd")

static func mat(unshaded = false, cull_off = false):
	var m = SpatialMaterial.new()
	m.vertex_color_use_as_albedo = true
	m.roughness = 0.9
	if UI.low_quality:
		m.flags_vertex_lighting = true
	if unshaded:
		m.flags_unshaded = true
	if cull_off:
		m.params_cull_mode = SpatialMaterial.CULL_DISABLED
	return m

static func quad(st, a, b, c, d, col):
	for v in [a, b, c, a, c, d]:
		st.add_color(col)
		st.add_vertex(v)

static func box(st, center, half, col, basis = Basis()):
	var p = []
	for sx in [-1, 1]:
		for sy in [-1, 1]:
			for sz in [-1, 1]:
				p.append(center + basis.xform(Vector3(half.x * sx, half.y * sy, half.z * sz)))
	var shade = col.darkened(0.15)
	quad(st, p[1], p[3], p[7], p[5], col)
	quad(st, p[4], p[6], p[2], p[0], shade)
	quad(st, p[5], p[7], p[6], p[4], shade)
	quad(st, p[0], p[2], p[3], p[1], shade)
	quad(st, p[2], p[6], p[7], p[3], col.lightened(0.1))
	quad(st, p[0], p[1], p[5], p[4], shade.darkened(0.2))

static func mesh_from(st):
	st.generate_normals()
	return st.commit()

static func new_st():
	var st = SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	return st

# --- character -------------------------------------------------------------
# outfit = {shirt, pants, skin, hair}; helmet/vest = 0,1,2
static func body_mesh(outfit, helmet, vest, pack = true):
	var st = new_st()
	var shirt = outfit["shirt"]
	box(st, Vector3(0, 1.22, 0), Vector3(0.27, 0.32, 0.16), shirt)                 # torso
	box(st, Vector3(0, 0.88, 0), Vector3(0.26, 0.06, 0.15), outfit["pants"].darkened(0.3))  # belt
	box(st, Vector3(-0.36, 1.25, 0.1), Vector3(0.08, 0.26, 0.08), shirt, Basis(Vector3.RIGHT, -0.9))   # arms forward (holding)
	box(st, Vector3(0.36, 1.25, 0.1), Vector3(0.08, 0.26, 0.08), shirt, Basis(Vector3.RIGHT, -0.9))
	box(st, Vector3(-0.33, 1.12, 0.34), Vector3(0.07, 0.07, 0.07), outfit["skin"])  # hands
	box(st, Vector3(0.33, 1.12, 0.34), Vector3(0.07, 0.07, 0.07), outfit["skin"])
	box(st, Vector3(0, 1.62, 0), Vector3(0.08, 0.06, 0.08), outfit["skin"])          # neck
	box(st, Vector3(0, 1.82, 0), Vector3(0.17, 0.17, 0.17), outfit["skin"])          # head
	box(st, Vector3(-0.07, 1.85, 0.172), Vector3(0.025, 0.03, 0.005), Color(0.1, 0.1, 0.1))  # eyes
	box(st, Vector3(0.07, 1.85, 0.172), Vector3(0.025, 0.03, 0.005), Color(0.1, 0.1, 0.1))
	if helmet == 0:
		box(st, Vector3(0, 1.97, -0.02), Vector3(0.18, 0.05, 0.18), outfit["hair"])  # hair
	else:
		var hc = Color(0.35, 0.4, 0.3) if helmet == 1 else Color(0.2, 0.22, 0.25)
		box(st, Vector3(0, 1.97, 0), Vector3(0.21, 0.09, 0.21), hc)
		box(st, Vector3(0, 1.9, 0.19), Vector3(0.21, 0.03, 0.05), hc.darkened(0.2))
	if vest > 0:
		var vc = Color(0.4, 0.45, 0.32) if vest == 1 else Color(0.22, 0.26, 0.3)
		box(st, Vector3(0, 1.2, 0), Vector3(0.3, 0.26, 0.19), vc)
		box(st, Vector3(-0.12, 1.12, 0.2), Vector3(0.08, 0.07, 0.02), vc.darkened(0.25))
		box(st, Vector3(0.12, 1.12, 0.2), Vector3(0.08, 0.07, 0.02), vc.darkened(0.25))
	if pack:
		box(st, Vector3(0, 1.22, -0.25), Vector3(0.2, 0.24, 0.1), Color(0.35, 0.28, 0.2))
	return mesh_from(st)

static func leg_mesh(outfit):
	var st = new_st()
	box(st, Vector3(0, -0.4, 0), Vector3(0.11, 0.4, 0.12), outfit["pants"])
	box(st, Vector3(0, -0.82, 0.05), Vector3(0.12, 0.06, 0.17), Color(0.15, 0.12, 0.1))
	return mesh_from(st)

static func gun_mesh(id):
	var st = new_st()
	var c = Weapons.DATA[id]["color"]
	match id:
		"pistol":
			box(st, Vector3(0, 0.03, 0.1), Vector3(0.03, 0.04, 0.12), c)
			box(st, Vector3(0, -0.05, 0.03), Vector3(0.025, 0.06, 0.03), c.darkened(0.2))
		"shotgun":
			box(st, Vector3(0, 0.02, 0.35), Vector3(0.035, 0.035, 0.42), c)
			box(st, Vector3(0, -0.02, -0.05), Vector3(0.04, 0.07, 0.15), Color(0.45, 0.3, 0.15))
		"sniper":
			box(st, Vector3(0, 0.02, 0.4), Vector3(0.03, 0.035, 0.55), c)
			box(st, Vector3(0, 0.1, 0.25), Vector3(0.03, 0.03, 0.12), Color(0.1, 0.1, 0.1))
			box(st, Vector3(0, -0.03, -0.1), Vector3(0.04, 0.07, 0.15), c.darkened(0.2))
		"fists":
			return null
		_:
			box(st, Vector3(0, 0.02, 0.3), Vector3(0.035, 0.05, 0.38), c)
			box(st, Vector3(0, -0.09, 0.22), Vector3(0.03, 0.08, 0.04), c.darkened(0.3))
			box(st, Vector3(0, -0.02, -0.12), Vector3(0.035, 0.06, 0.12), c.darkened(0.15))
	return mesh_from(st)

static func random_outfit(rng):
	var shirts = [Color("e53935"), Color("1e88e5"), Color("43a047"), Color("fdd835"), Color("8e24aa"), Color("fb8c00"),
		Color("00acc1"), Color("6d4c41"), Color("546e7a"), Color("ec407a"), Color("c0ca33"), Color("ffffff")]
	var pants = [Color("263238"), Color("37474f"), Color("4e342e"), Color("1a237e"), Color("33691e"), Color("424242")]
	var skins = [Color("f1c27d"), Color("e0ac69"), Color("c68642"), Color("8d5524"), Color("ffdbac")]
	var hair = [Color("2b1b0e"), Color("4a2c13"), Color("d4a017"), Color("111111"), Color("8b3a1a")]
	return {"shirt": shirts[rng.randi() % shirts.size()], "pants": pants[rng.randi() % pants.size()],
		"skin": skins[rng.randi() % skins.size()], "hair": hair[rng.randi() % hair.size()]}

# --- parachute, plane, crates ----------------------------------------------
static func chute_mesh(col):
	var st = new_st()
	var segs = 10
	var r = 3.2
	for i in segs:
		var a0 = PI * i / segs
		var a1 = PI * (i + 1) / segs
		var y0 = sin(a0) * 1.4
		var y1 = sin(a1) * 1.4
		var x0 = -cos(a0) * r
		var x1 = -cos(a1) * r
		var cc = col if i % 2 == 0 else Color(0.95, 0.95, 0.95)
		quad(st, Vector3(x0, 4.6 + y0, -1.6), Vector3(x0, 4.6 + y0, 1.6), Vector3(x1, 4.6 + y1, 1.6), Vector3(x1, 4.6 + y1, -1.6), cc)
	# lines
	for x in [-3.0, 3.0]:
		for z in [-1.5, 1.5]:
			var a = Vector3(x * 0.95, 4.6, z * 0.9)
			var b = Vector3(0, 1.5, 0)
			var side = Vector3(0.02, 0, 0)
			quad(st, a - side, a + side, b + side, b - side, Color(0.2, 0.2, 0.2))
	return mesh_from(st)

static func plane_mesh():
	var st = new_st()
	var body = Color(0.82, 0.84, 0.86)
	var accent = Color(0.2, 0.3, 0.45)
	box(st, Vector3(0, 0, 0), Vector3(1.6, 1.6, 9), body)
	box(st, Vector3(0, 0.2, 9.6), Vector3(1.2, 1.1, 0.8), body.darkened(0.05))
	box(st, Vector3(0, 0.5, 10.1), Vector3(0.9, 0.35, 0.25), Color(0.15, 0.25, 0.35))  # cockpit glass
	box(st, Vector3(0, 0.6, 1), Vector3(13, 0.18, 2.2), body)                           # wings
	box(st, Vector3(0, 1.0, -8.5), Vector3(4.5, 0.15, 1.2), body)                       # tail wings
	box(st, Vector3(0, 2.6, -8.6), Vector3(0.18, 2.0, 1.4), accent)                    # fin
	for x in [-5.5, 5.5]:
		box(st, Vector3(x, 0.1, 2.2), Vector3(0.6, 0.6, 1.6), accent)                   # engines
		box(st, Vector3(x, 0.1, 3.9), Vector3(1.6, 0.08, 0.08), Color(0.1, 0.1, 0.1))     # propeller
	box(st, Vector3(0, -0.2, 0), Vector3(1.62, 0.25, 9.02), accent)                      # stripe
	return mesh_from(st)

static func crate_mesh(state):
	var st = new_st()
	var wood = Color(0.72, 0.5, 0.25) if state != "locked" else Color(0.35, 0.18, 0.16)
	box(st, Vector3(0, 0.38, 0), Vector3(0.55, 0.38, 0.4), wood)
	var band = Color(1.0, 0.72, 0.1) if state != "locked" else Color(0.85, 0.15, 0.1)
	box(st, Vector3(0, 0.38, 0), Vector3(0.57, 0.06, 0.42), band)
	box(st, Vector3(-0.35, 0.38, 0), Vector3(0.06, 0.4, 0.42), band)
	box(st, Vector3(0.35, 0.38, 0), Vector3(0.06, 0.4, 0.42), band)
	if state == "locked":
		box(st, Vector3(0, 0.45, 0.43), Vector3(0.1, 0.12, 0.03), Color(0.75, 0.75, 0.78))
	return mesh_from(st)

static func airdrop_mesh():
	var st = new_st()
	box(st, Vector3(0, 0.6, 0), Vector3(0.8, 0.6, 0.8), Color(0.85, 0.15, 0.12))
	box(st, Vector3(0, 0.6, 0), Vector3(0.82, 0.1, 0.82), Color(0.95, 0.95, 0.95))
	box(st, Vector3(0, 0.6, 0), Vector3(0.1, 0.62, 0.82), Color(0.95, 0.95, 0.95))
	return mesh_from(st)

static func marker_mesh(col):
	var st = new_st()
	var top = Vector3(0, 0.35, 0)
	var bot = Vector3(0, -0.35, 0)
	var pts = [Vector3(0.22, 0, 0), Vector3(0, 0, 0.22), Vector3(-0.22, 0, 0), Vector3(0, 0, -0.22)]
	for i in 4:
		var a = pts[i]
		var b = pts[(i + 1) % 4]
		for v in [top, b, a, bot, a, b]:
			st.add_color(col)
			st.add_vertex(v)
	return mesh_from(st)

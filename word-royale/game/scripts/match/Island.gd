extends Spatial
# Builds the whole island from code (no imported 3D models): terrain, sea, beach, towns with
# houses you can enter, roads, trees, rocks, loot spots, a path-finding grid and the minimap.
# Same seed = same island. Themes: desert (level 1), city (2), forest (3), snow (4).

const HALF = 180.0          # island area is -180..180 m
const STEP = 4.0            # terrain grid size (m)
const N = 90                # cells per side (HALF*2/STEP)
const NAV_STEP = 5.0        # path-finding grid (m)
const NAV_N = 72
const WALL_H = 3.2
const WALL_T = 0.3

var theme_name = "desert"
var T = {}                  # theme colours
var heights = PoolRealArray()
var noise = OpenSimplexNoise.new()
var rng = RandomNumberGenerator.new()
var houses = []             # {center, w, d, rot, door, inside: [Vector3], tall}
var crate_spots = []        # Vector3 positions for word crates
var obstacles = []          # Vector3 (trees, rocks, house corners) used by bots for cover
var towns = []              # {name, pos}
var roads = []              # [Vector2 a, Vector2 b]
var astar = AStar2D.new()
var nav_blocked = {}
var minimap_tex : ImageTexture
var static_body : StaticBody
var _flat = []              # [Vector2 center, radius, height]

const THEMES = {
	"desert": {"ground": Color(0.9, 0.7, 0.42), "ground2": Color(0.8, 0.56, 0.33), "beach": Color(0.95, 0.87, 0.66),
		"grass": Color(0.5, 0.66, 0.28), "rock": Color(0.62, 0.44, 0.32), "water": Color(0.05, 0.5, 0.7, 0.85),
		"walls": [Color(0.88, 0.74, 0.55), Color(0.93, 0.83, 0.66), Color(0.8, 0.62, 0.46), Color(0.95, 0.9, 0.8)],
		"roof": Color(0.7, 0.52, 0.36), "road": Color(0.6, 0.5, 0.4), "sky_top": Color(0.26, 0.52, 0.86),
		"sky_horizon": Color(0.8, 0.86, 0.9), "fog": Color(0.78, 0.85, 0.9), "trees": "palm", "flat_roof": true,
		"towns": ["Sandy Town", "Palm Oasis", "Old Fort", "Camel Market", "Sun Harbor", "Dune Base"]},
	"city": {"ground": Color(0.45, 0.6, 0.32), "ground2": Color(0.38, 0.52, 0.28), "beach": Color(0.9, 0.85, 0.7),
		"grass": Color(0.4, 0.62, 0.3), "rock": Color(0.55, 0.55, 0.58), "water": Color(0.1, 0.42, 0.66, 0.85),
		"walls": [Color(0.75, 0.76, 0.8), Color(0.62, 0.66, 0.74), Color(0.85, 0.8, 0.72), Color(0.7, 0.55, 0.5)],
		"roof": Color(0.3, 0.32, 0.36), "road": Color(0.25, 0.26, 0.28), "sky_top": Color(0.3, 0.5, 0.8),
		"sky_horizon": Color(0.75, 0.82, 0.9), "fog": Color(0.72, 0.78, 0.86), "trees": "round", "flat_roof": true,
		"towns": ["Downtown", "Port City", "Tower Park", "Mall Square", "Station", "Old Town"]},
	"forest": {"ground": Color(0.32, 0.55, 0.25), "ground2": Color(0.26, 0.46, 0.2), "beach": Color(0.9, 0.84, 0.66),
		"grass": Color(0.36, 0.6, 0.26), "rock": Color(0.5, 0.5, 0.5), "water": Color(0.1, 0.4, 0.5, 0.85),
		"walls": [Color(0.6, 0.42, 0.28), Color(0.7, 0.52, 0.34), Color(0.82, 0.74, 0.6), Color(0.55, 0.38, 0.25)],
		"roof": Color(0.62, 0.2, 0.15), "road": Color(0.5, 0.4, 0.3), "sky_top": Color(0.32, 0.55, 0.85),
		"sky_horizon": Color(0.75, 0.86, 0.9), "fog": Color(0.7, 0.8, 0.78), "trees": "pine", "flat_roof": false,
		"towns": ["Pine Village", "Lumber Camp", "Lake House", "Hunter Hill", "Green Farm", "Ranger Base"]},
	"snow": {"ground": Color(0.92, 0.94, 0.98), "ground2": Color(0.82, 0.86, 0.92), "beach": Color(0.75, 0.78, 0.82),
		"grass": Color(0.86, 0.9, 0.95), "rock": Color(0.45, 0.47, 0.52), "water": Color(0.12, 0.3, 0.48, 0.88),
		"walls": [Color(0.55, 0.36, 0.25), Color(0.65, 0.2, 0.18), Color(0.8, 0.78, 0.72), Color(0.4, 0.45, 0.55)],
		"roof": Color(0.95, 0.96, 1.0), "road": Color(0.6, 0.62, 0.66), "sky_top": Color(0.45, 0.6, 0.85),
		"sky_horizon": Color(0.86, 0.9, 0.96), "fog": Color(0.88, 0.91, 0.96), "trees": "pine", "flat_roof": false,
		"towns": ["Frost Town", "Ice Harbor", "Snow Peak", "Polar Base", "Igloo Camp", "Cold Mine"]},
}

func build(seed_value = 1, theme = "desert", with_collision = true):
	theme_name = theme if THEMES.has(theme) else "desert"
	T = THEMES[theme_name]
	rng.seed = seed_value
	noise.seed = seed_value
	noise.octaves = 3
	noise.period = 70.0
	noise.persistence = 0.5
	_bake_heights()
	_place_towns()
	_bake_heights()          # again, now with flattened town spots
	if with_collision:
		static_body = StaticBody.new()
		static_body.collision_layer = 1
		static_body.collision_mask = 0
		add_child(static_body)
	_build_terrain()
	_build_water()
	_build_roads()
	_build_houses(with_collision)
	_build_nature(with_collision)
	_build_environment()
	if with_collision:
		_build_nav()
	_build_minimap()
	return self

# ------------------------------------------------------------ heights
func _base_height(x, z):
	var d = Vector2(x, z).length() / 150.0
	d += noise.get_noise_2d(x * 0.6, z * 0.6) * 0.22
	var land = clamp((1.0 - d) * 3.0, -1.0, 1.0)
	var hills = (noise.get_noise_2d(x * 1.3 + 100, z * 1.3) * 0.5 + 0.5) * 20.0
	if land <= 0:
		return land * 6.0 - 0.5
	return land * (1.5 + hills * smoothstep(0.0, 1.0, land)) - 0.2

func _bake_heights():
	heights.resize((N + 1) * (N + 1))
	for iz in N + 1:
		for ix in N + 1:
			var x = -HALF + ix * STEP
			var z = -HALF + iz * STEP
			var h = _base_height(x, z)
			for f in _flat:
				var dist = Vector2(x, z).distance_to(f[0])
				if dist < f[1] + 8.0:
					var k = clamp((dist - f[1]) / 8.0, 0.0, 1.0)
					h = lerp(f[2], h, k)
			heights[iz * (N + 1) + ix] = h

func height(x, z):
	var fx = clamp((x + HALF) / STEP, 0, N - 0.001)
	var fz = clamp((z + HALF) / STEP, 0, N - 0.001)
	var ix = int(fx)
	var iz = int(fz)
	var tx = fx - ix
	var tz = fz - iz
	var a = heights[iz * (N + 1) + ix]
	var b = heights[iz * (N + 1) + ix + 1]
	var c = heights[(iz + 1) * (N + 1) + ix]
	var d = heights[(iz + 1) * (N + 1) + ix + 1]
	return lerp(lerp(a, b, tx), lerp(c, d, tx), tz)

func is_land(x, z):
	return height(x, z) > 0.4

func random_land_point(min_h = 0.8, center = Vector2.ZERO, radius = 150.0):
	for i in 200:
		var a = rng.randf() * TAU
		var r = sqrt(rng.randf()) * radius
		var p = center + Vector2(cos(a), sin(a)) * r
		if abs(p.x) < HALF - 5 and abs(p.y) < HALF - 5 and height(p.x, p.y) > min_h:
			return Vector3(p.x, height(p.x, p.y), p.y)
	return Vector3(0, height(0, 0), 0)

# ------------------------------------------------------------ towns
func _place_towns():
	_flat = []
	houses = []
	var names = T["towns"].duplicate()
	var count = 6
	var tries = 0
	while towns.size() < count and tries < 400:
		tries += 1
		var a = rng.randf() * TAU
		var r = 25.0 + rng.randf() * 85.0
		var c = Vector2(cos(a), sin(a)) * r
		var ok = _base_height(c.x, c.y) > 2.0
		for t in towns:
			if t["pos"].distance_to(c) < 55:
				ok = false
		if not ok:
			continue
		var h = _base_height(c.x, c.y)
		towns.append({"name": names[towns.size() % names.size()], "pos": c, "h": h})
		_flat.append([c, 24.0, h])
	# houses around each town centre
	for t in towns:
		var c = t["pos"]
		var n = 4 + rng.randi() % 4
		var placed = 0
		var attempts = 0
		while placed < n and attempts < 80:
			attempts += 1
			var tall = rng.randf() < (0.45 if theme_name == "city" else 0.2)
			var w = 10.0 if tall else (7.0 + rng.randi() % 3)
			var d = 10.0 if tall else (6.0 + rng.randi() % 2)
			var p = c + Vector2(rng.randf_range(-20, 20), rng.randf_range(-20, 20))
			var rot = rng.randi() % 4
			var ok = true
			for hs in houses:
				if Vector2(hs["center"].x, hs["center"].z).distance_to(p) < (w + hs["w"]) * 0.5 + 6:
					ok = false
			if not ok:
				continue
			houses.append({"center": Vector3(p.x, t["h"], p.y), "w": w, "d": d, "rot": rot, "tall": tall})
			placed += 1
	# roads between neighbouring towns
	for i in towns.size():
		var best = -1
		var bd = 1e9
		for j in towns.size():
			if j != i and towns[i]["pos"].distance_to(towns[j]["pos"]) < bd:
				bd = towns[i]["pos"].distance_to(towns[j]["pos"])
				best = j
		if best >= 0:
			roads.append([towns[i]["pos"], towns[best]["pos"]])
	if towns.size() > 2:
		roads.append([towns[0]["pos"], towns[towns.size() - 1]["pos"]])

# ------------------------------------------------------------ mesh helpers
func _mat(cull_off = false, transparent = false, unshaded = false):
	var m = SpatialMaterial.new()
	m.vertex_color_use_as_albedo = true
	m.roughness = 1.0
	if UI.low_quality:
		m.flags_vertex_lighting = true
	if cull_off:
		m.params_cull_mode = SpatialMaterial.CULL_DISABLED
	if transparent:
		m.flags_transparent = true
	if unshaded:
		m.flags_unshaded = true
	return m

func _tri(st, a, b, c, col):
	st.add_color(col)
	st.add_vertex(a)
	st.add_color(col)
	st.add_vertex(b)
	st.add_color(col)
	st.add_vertex(c)

func _quad(st, a, b, c, d, col):
	_tri(st, a, b, c, col)
	_tri(st, a, c, d, col)

# Box from centre + half sizes, rotated by basis, no bottom face.
func add_box(st, center, half, col, basis = Basis(), top = true):
	var p = []
	for sx in [-1, 1]:
		for sy in [-1, 1]:
			for sz in [-1, 1]:
				p.append(center + basis.xform(Vector3(half.x * sx, half.y * sy, half.z * sz)))
	# indices: (sx,sy,sz) -> idx = ((sx+1)/2)*4 + ((sy+1)/2)*2 + (sz+1)/2
	var shade = col.darkened(0.12)
	_quad(st, p[1], p[3], p[7], p[5], col)        # +z
	_quad(st, p[4], p[6], p[2], p[0], col)        # -z
	_quad(st, p[5], p[7], p[6], p[4], shade)      # +x
	_quad(st, p[0], p[2], p[3], p[1], shade)      # -x
	if top:
		_quad(st, p[2], p[6], p[7], p[3], col.lightened(0.08))  # top

func _collision_box(center, half, basis = Basis()):
	if static_body == null:
		return
	var cs = CollisionShape.new()
	var bs = BoxShape.new()
	bs.extents = half
	cs.shape = bs
	cs.transform = Transform(basis, center)
	static_body.add_child(cs)

# ------------------------------------------------------------ terrain & water
func _ground_color(x, z, h, slope):
	if h < 0.6:
		return T["beach"]
	var n = noise.get_noise_2d(x * 1.2, z * 1.2)
	var col = T["ground"].linear_interpolate(T["ground2"], clamp(n * 1.2 + 0.5, 0, 1))
	var g = noise.get_noise_2d(x * 0.8 + 50, z * 0.8)
	var grass_amount = smoothstep(0.15, 0.35, g) if theme_name == "desert" else smoothstep(-0.2, 0.3, g) * 0.6
	col = col.linear_interpolate(T["grass"], grass_amount)
	if h < 1.6:
		col = T["beach"].linear_interpolate(col, (h - 0.6))
	col = col.linear_interpolate(T["rock"], smoothstep(0.55, 1.0, slope))
	return col

func _vertex_color(ix, iz):
	var x = -HALF + ix * STEP
	var z = -HALF + iz * STEP
	var h = heights[iz * (N + 1) + ix]
	var hx = heights[iz * (N + 1) + min(ix + 1, N)] - heights[iz * (N + 1) + max(ix - 1, 0)]
	var hz = heights[min(iz + 1, N) * (N + 1) + ix] - heights[max(iz - 1, 0) * (N + 1) + ix]
	var slope = Vector2(hx, hz).length() / (STEP * 2)
	return _ground_color(x, z, h, slope)

func _build_terrain():
	var cols = []
	cols.resize((N + 1) * (N + 1))
	for iz in N + 1:
		for ix in N + 1:
			cols[iz * (N + 1) + ix] = _vertex_color(ix, iz)
	var st = SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for iz in N:
		for ix in N:
			var x0 = -HALF + ix * STEP
			var z0 = -HALF + iz * STEP
			var i00 = iz * (N + 1) + ix
			var i10 = i00 + 1
			var i01 = i00 + N + 1
			var i11 = i01 + 1
			if max(max(heights[i00], heights[i10]), max(heights[i01], heights[i11])) < -3.5:
				continue
			var a = Vector3(x0, heights[i00], z0)
			var b = Vector3(x0 + STEP, heights[i10], z0)
			var c = Vector3(x0, heights[i01], z0 + STEP)
			var d = Vector3(x0 + STEP, heights[i11], z0 + STEP)
			for tri in [[a, b, d, cols[i00], cols[i10], cols[i11]], [a, d, c, cols[i00], cols[i11], cols[i01]]]:
				for k in 3:
					st.add_color(tri[3 + k])
					st.add_vertex(tri[k])
	st.generate_normals()
	var mi = MeshInstance.new()
	mi.mesh = st.commit()
	mi.material_override = _mat()
	mi.name = "Terrain"
	add_child(mi)

func _build_water():
	var mi = MeshInstance.new()
	var pm = PlaneMesh.new()
	pm.size = Vector2(4000, 4000)
	mi.mesh = pm
	var m = SpatialMaterial.new()
	m.albedo_color = T["water"]
	m.flags_transparent = true
	m.metallic = 0.2
	m.roughness = 0.15
	if UI.low_quality:
		m.flags_vertex_lighting = true
	mi.material_override = m
	mi.translation = Vector3(0, 0.0, 0)
	mi.name = "Sea"
	add_child(mi)
	# a lighter shallow ring around the island
	var st = SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var shallow = T["water"].lightened(0.35)
	shallow.a = 0.45
	for iz in N:
		for ix in N:
			var h = heights[iz * (N + 1) + ix]
			if h < -0.2 and h > -4.0:
				var x0 = -HALF + ix * STEP
				var z0 = -HALF + iz * STEP
				var y = 0.05
				_quad(st, Vector3(x0, y, z0), Vector3(x0 + STEP, y, z0), Vector3(x0 + STEP, y, z0 + STEP), Vector3(x0, y, z0 + STEP), shallow)
	st.generate_normals()
	var sh = MeshInstance.new()
	sh.mesh = st.commit()
	sh.material_override = _mat(true, true, true)
	add_child(sh)

func _build_roads():
	var st = SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var col = T["road"]
	for r in roads:
		var a = r[0]
		var b = r[1]
		var dir = (b - a).normalized()
		var side = Vector2(-dir.y, dir.x) * 3.0
		var steps = int(a.distance_to(b) / 3.0)
		for i in steps:
			var p0 = a.linear_interpolate(b, float(i) / steps)
			var p1 = a.linear_interpolate(b, float(i + 1) / steps)
			var q = [p0 - side, p0 + side, p1 + side, p1 - side]
			var v = []
			for pt in q:
				v.append(Vector3(pt.x, max(height(pt.x, pt.y), 0.05) + 0.08, pt.y))
			_quad(st, v[0], v[1], v[2], v[3], col if i % 6 != 0 else col.lightened(0.05))
		# centre stripe
		for i in range(0, steps, 3):
			var p0 = a.linear_interpolate(b, float(i) / steps)
			var p1 = a.linear_interpolate(b, float(i + 1) / steps)
			var s = Vector2(-dir.y, dir.x) * 0.15
			var v2 = []
			for pt in [p0 - s, p0 + s, p1 + s, p1 - s]:
				v2.append(Vector3(pt.x, max(height(pt.x, pt.y), 0.05) + 0.1, pt.y))
			_quad(st, v2[0], v2[1], v2[2], v2[3], Color(0.95, 0.9, 0.7))
	st.generate_normals()
	var mi = MeshInstance.new()
	mi.mesh = st.commit()
	mi.material_override = _mat()
	add_child(mi)

# ------------------------------------------------------------ houses
func _build_houses(with_collision):
	var walls = SurfaceTool.new()
	walls.begin(Mesh.PRIMITIVE_TRIANGLES)
	var details = SurfaceTool.new()
	details.begin(Mesh.PRIMITIVE_TRIANGLES)
	for hs in houses:
		var basis = Basis(Vector3.UP, hs["rot"] * PI / 2)
		var c = hs["center"]
		var w = hs["w"]
		var d = hs["d"]
		var H = 8.6 if hs["tall"] else WALL_H
		var col = T["walls"][rng.randi() % T["walls"].size()]
		var hw = w / 2
		var hd = d / 2
		var t = WALL_T / 2
		var pieces = [
			[Vector3(0, H / 2, -hd), Vector3(hw, H / 2, t)],                       # back
			[Vector3(-hw, H / 2, 0), Vector3(t, H / 2, hd)],                       # left
			[Vector3(hw, H / 2, 0), Vector3(t, H / 2, hd)],                        # right
			[Vector3(-hw / 2 - 0.5, H / 2, hd), Vector3(hw / 2 - 0.5, H / 2, t)],  # front left of door
			[Vector3(hw / 2 + 0.5, H / 2, hd), Vector3(hw / 2 - 0.5, H / 2, t)],   # front right of door
			[Vector3(0, (H + 2.4) / 2, hd), Vector3(1.0, (H - 2.4) / 2, t)],        # above door
		]
		for pc in pieces:
			var center = c + basis.xform(pc[0])
			add_box(walls, center, pc[1], col, basis)
			if with_collision:
				_collision_box(center, pc[1], basis)
		# floor + roof
		add_box(details, c + Vector3(0, 0.03, 0), Vector3(hw, 0.05, hd), Color(0.55, 0.4, 0.28), basis)
		var roof_col = T["roof"]
		if T["flat_roof"] or hs["tall"]:
			add_box(walls, c + Vector3(0, H + 0.15, 0), Vector3(hw + 0.2, 0.18, hd + 0.2), roof_col, basis)
			add_box(walls, c + basis.xform(Vector3(0, H + 0.55, -hd - 0.05)), Vector3(hw + 0.2, 0.25, 0.12), col.darkened(0.1), basis)
		else:
			var y0 = H
			var y1 = H + 2.2
			var a = c + basis.xform(Vector3(-hw - 0.4, y0, -hd - 0.4))
			var b = c + basis.xform(Vector3(hw + 0.4, y0, -hd - 0.4))
			var e = c + basis.xform(Vector3(hw + 0.4, y0, hd + 0.4))
			var f = c + basis.xform(Vector3(-hw - 0.4, y0, hd + 0.4))
			var r0 = c + basis.xform(Vector3(-hw - 0.4, y1, 0))
			var r1 = c + basis.xform(Vector3(hw + 0.4, y1, 0))
			_quad(walls, a, r0, r1, b, roof_col.darkened(0.08))
			_quad(walls, f, e, r1, r0, roof_col)
			_tri(walls, a, f, r0, col)
			_tri(walls, b, r1, e, col)
		# windows (dark panes) and door frame
		var win = Color(0.16, 0.22, 0.3)
		var floors = 3 if hs["tall"] else 1
		for fl in floors:
			var y = 1.6 + fl * 2.9
			for side in [-1, 1]:
				add_box(details, c + basis.xform(Vector3(side * (hw + 0.17), y, 0)), Vector3(0.03, 0.55, 0.8), win, basis)
			add_box(details, c + basis.xform(Vector3(0, y, -hd - 0.17)), Vector3(0.9, 0.55, 0.03), win, basis)
			if fl > 0:
				add_box(details, c + basis.xform(Vector3(0, y, hd + 0.17)), Vector3(0.9, 0.55, 0.03), win, basis)
		add_box(details, c + basis.xform(Vector3(-1.05, 1.25, hd + 0.05)), Vector3(0.1, 1.25, 0.22), col.darkened(0.35), basis)
		add_box(details, c + basis.xform(Vector3(1.05, 1.25, hd + 0.05)), Vector3(0.1, 1.25, 0.22), col.darkened(0.35), basis)
		# gameplay points
		hs["door"] = c + basis.xform(Vector3(0, 0, hd + 2.2))
		hs["inside"] = [c + basis.xform(Vector3(-hw * 0.5, 0, -hd * 0.45)), c + basis.xform(Vector3(hw * 0.5, 0, -hd * 0.45))]
		hs["door"].y = height(hs["door"].x, hs["door"].z)
		for pt in hs["inside"]:
			pt.y = c.y
		crate_spots.append(hs["inside"][0])
		if w >= 8 or rng.randf() < 0.5:
			crate_spots.append(hs["inside"][1])
		for corner in [Vector3(-hw, 0, -hd), Vector3(hw, 0, -hd), Vector3(-hw, 0, hd), Vector3(hw, 0, hd)]:
			obstacles.append(c + basis.xform(corner * 1.25))
	walls.generate_normals()
	details.generate_normals()
	var mi = MeshInstance.new()
	mi.mesh = walls.commit()
	mi.material_override = _mat(true)
	mi.name = "Houses"
	add_child(mi)
	var mi2 = MeshInstance.new()
	mi2.mesh = details.commit()
	mi2.material_override = _mat()
	add_child(mi2)

func inside_house(p):
	for hs in houses:
		var local = Basis(Vector3.UP, hs["rot"] * PI / 2).xform_inv(p - hs["center"])
		if abs(local.x) < hs["w"] / 2 and abs(local.z) < hs["d"] / 2:
			return hs
	return null

# ------------------------------------------------------------ nature
func _tree_mesh(kind):
	var st = SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var trunk = Color(0.45, 0.3, 0.18)
	if kind == "palm":
		var top = Vector3(0.6, 6.5, 0)
		for i in 6:
			var a0 = TAU * i / 6
			var a1 = TAU * (i + 1) / 6
			var b0 = Vector3(cos(a0), 0, sin(a0)) * 0.32
			var b1 = Vector3(cos(a1), 0, sin(a1)) * 0.32
			var t0 = top + Vector3(cos(a0), 0, sin(a0)) * 0.18
			var t1 = top + Vector3(cos(a1), 0, sin(a1)) * 0.18
			_quad(st, b0, t0, t1, b1, trunk.darkened(0.1 * (i % 2)))
		var leaf = Color(0.3, 0.6, 0.2)
		for i in 7:
			var a = TAU * i / 7
			var dir = Vector3(cos(a), 0, sin(a))
			var side = Vector3(-dir.z, 0, dir.x) * 0.55
			var mid = top + dir * 2.0 + Vector3(0, 0.4, 0)
			var tip = top + dir * 3.6 + Vector3(0, -1.0, 0)
			_tri(st, top, mid + side, mid - side, leaf)
			_tri(st, mid + side, tip, mid - side, leaf.darkened(0.15))
		for k in 3:
			var cp = top + Vector3(cos(k * 2.1), -0.3, sin(k * 2.1)) * 0.35
			add_box(st, cp, Vector3(0.2, 0.2, 0.2), Color(0.45, 0.3, 0.12))
	elif kind == "pine":
		add_box(st, Vector3(0, 1.0, 0), Vector3(0.25, 1.0, 0.25), trunk)
		var green = Color(0.17, 0.42, 0.22) if theme_name != "snow" else Color(0.2, 0.38, 0.28)
		for layer in 3:
			var y0 = 1.4 + layer * 1.7
			var r = 2.2 - layer * 0.55
			for i in 7:
				var a0 = TAU * i / 7
				var a1 = TAU * (i + 1) / 7
				var p0 = Vector3(cos(a0) * r, y0, sin(a0) * r)
				var p1 = Vector3(cos(a1) * r, y0, sin(a1) * r)
				var tipc = green if theme_name != "snow" else Color(0.95, 0.97, 1.0)
				_tri(st, p0, Vector3(0, y0 + 2.4, 0), p1, green.darkened(0.08 * (i % 2)))
				_tri(st, p1, Vector3(0, y0 - 0.1, 0), p0, green.darkened(0.3))
				if theme_name == "snow" and layer == 2:
					_tri(st, p0.linear_interpolate(Vector3(0, y0 + 2.4, 0), 0.6), Vector3(0, y0 + 2.45, 0), p1.linear_interpolate(Vector3(0, y0 + 2.4, 0), 0.6), tipc)
	else:
		add_box(st, Vector3(0, 1.3, 0), Vector3(0.25, 1.3, 0.25), trunk)
		var g = Color(0.3, 0.58, 0.24)
		_blob(st, Vector3(0, 3.6, 0), 1.9, g)
		_blob(st, Vector3(0.9, 3.0, 0.4), 1.2, g.darkened(0.08))
	st.generate_normals()
	return st.commit()

func _blob(st, c, r, col):
	# low-poly ball (octahedron subdivided once)
	var v = [Vector3(0, 1, 0), Vector3(1, 0, 0), Vector3(0, 0, 1), Vector3(-1, 0, 0), Vector3(0, 0, -1), Vector3(0, -1, 0)]
	var faces = [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 1], [5, 2, 1], [5, 3, 2], [5, 4, 3], [5, 1, 4]]
	for f in faces:
		var a = v[f[0]]
		var b = v[f[1]]
		var cc = v[f[2]]
		var ab = (a + b).normalized()
		var bc = (b + cc).normalized()
		var ca = (cc + a).normalized()
		for t in [[a, ab, ca], [ab, b, bc], [ca, bc, cc], [ab, bc, ca]]:
			_tri(st, c + t[0] * r, c + t[2] * r, c + t[1] * r, col.darkened(0.1 * randf()))

func _rock_mesh():
	var st = SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	_blob(st, Vector3(0, 0.4, 0), 1.0, T["rock"])
	st.generate_normals()
	return st.commit()

func _cactus_mesh():
	var st = SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var g = Color(0.35, 0.55, 0.28)
	add_box(st, Vector3(0, 1.2, 0), Vector3(0.25, 1.2, 0.25), g)
	add_box(st, Vector3(0.55, 1.1, 0), Vector3(0.3, 0.15, 0.15), g)
	add_box(st, Vector3(0.75, 1.6, 0), Vector3(0.15, 0.5, 0.15), g)
	add_box(st, Vector3(-0.5, 1.5, 0), Vector3(0.25, 0.13, 0.13), g)
	add_box(st, Vector3(-0.68, 1.9, 0), Vector3(0.13, 0.4, 0.13), g)
	st.generate_normals()
	return st.commit()

func _multimesh(mesh, transforms, cull_off = false):
	if transforms.empty():
		return
	var mm = MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = mesh
	mm.instance_count = transforms.size()
	for i in transforms.size():
		mm.set_instance_transform(i, transforms[i])
	var mmi = MultiMeshInstance.new()
	mmi.multimesh = mm
	mmi.material_override = _mat(cull_off)
	add_child(mmi)

func _free_spot(p, min_dist_house = 4.0):
	for hs in houses:
		if Vector2(hs["center"].x, hs["center"].z).distance_to(Vector2(p.x, p.z)) < max(hs["w"], hs["d"]) * 0.75 + min_dist_house:
			return false
	for r in roads:
		var a = r[0]
		var b = r[1]
		var ab = b - a
		var t = clamp((Vector2(p.x, p.z) - a).dot(ab) / ab.length_squared(), 0, 1)
		if (a + ab * t).distance_to(Vector2(p.x, p.z)) < 5:
			return false
	return true

func _build_nature(with_collision):
	var count = 120 if UI.low_quality else 190
	var trees = []
	var rocks = []
	var cacti = []
	for i in count:
		var p = random_land_point(1.2)
		if not _free_spot(p):
			continue
		var s = rng.randf_range(0.8, 1.3)
		var tr = Transform(Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3(s, s, s)), p)
		trees.append(tr)
		obstacles.append(p)
		if with_collision:
			var cs = CollisionShape.new()
			var cyl = CylinderShape.new()
			cyl.radius = 0.4 * s
			cyl.height = 4.0
			cs.shape = cyl
			cs.translation = p + Vector3(0, 2, 0)
			static_body.add_child(cs)
	for i in 70:
		var p = random_land_point(0.6)
		if not _free_spot(p, 2.0):
			continue
		var s = rng.randf_range(0.6, 2.2)
		rocks.append(Transform(Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3(s * 1.3, s * 0.8, s)), p + Vector3(0, -0.2, 0)))
		if s > 1.2:
			obstacles.append(p)
			if with_collision:
				_collision_box(p + Vector3(0, s * 0.4, 0), Vector3(s * 0.9, s * 0.5, s * 0.7))
			if crate_spots.size() < 95 and rng.randf() < 0.5:
				crate_spots.append(p + Vector3(s * 1.6, 0, 0))
	if theme_name == "desert":
		for i in 50:
			var p = random_land_point(1.0)
			if _free_spot(p, 2.0):
				cacti.append(Transform(Basis(Vector3.UP, rng.randf() * TAU), p))
	_multimesh(_tree_mesh(T["trees"]), trees, T["trees"] == "palm")
	_multimesh(_rock_mesh(), rocks)
	_multimesh(_cactus_mesh(), cacti)
	# extra crates in the open (fields, beaches, road sides)
	for i in 18:
		var p = random_land_point(1.0)
		if _free_spot(p, 3.0):
			crate_spots.append(p)
	for i in crate_spots.size():
		crate_spots[i].y = height(crate_spots[i].x, crate_spots[i].z) if inside_house(crate_spots[i]) == null else crate_spots[i].y

# ------------------------------------------------------------ sky, light, fog
var env : Environment
var sun : DirectionalLight

func _build_environment():
	env = Environment.new()
	env.background_mode = Environment.BG_SKY
	var sky = ProceduralSky.new()
	sky.sky_top_color = T["sky_top"]
	sky.sky_horizon_color = T["sky_horizon"]
	sky.ground_horizon_color = T["sky_horizon"]
	sky.ground_bottom_color = T["water"].darkened(0.3)
	sky.sun_latitude = 40
	sky.sun_longitude = 160
	sky.radiance_size = Sky.RADIANCE_SIZE_32
	env.background_sky = sky
	env.ambient_light_color = T["sky_horizon"]
	env.ambient_light_energy = 0.5
	env.ambient_light_sky_contribution = 0.3
	env.fog_enabled = true
	env.fog_color = T["fog"]
	env.fog_sun_color = Color(1, 0.95, 0.8)
	env.fog_depth_begin = 110 if UI.low_quality else 170
	env.fog_depth_end = 330 if UI.low_quality else 480
	env.fog_depth_curve = 1.6
	env.fog_height_enabled = false
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	var we = WorldEnvironment.new()
	we.environment = env
	add_child(we)
	sun = DirectionalLight.new()
	sun.rotation_degrees = Vector3(-50, -35, 0)
	sun.light_energy = 1.05
	sun.light_color = Color(1.0, 0.96, 0.88)
	sun.shadow_enabled = not UI.low_quality
	sun.directional_shadow_mode = DirectionalLight.SHADOW_ORTHOGONAL
	sun.directional_shadow_max_distance = 60
	add_child(sun)

# ------------------------------------------------------------ path finding (bots)
func _nav_id(ix, iz):
	return iz * NAV_N + ix

func nav_cell(p):
	return Vector2(clamp(int((p.x + HALF) / NAV_STEP), 0, NAV_N - 1), clamp(int((p.z + HALF) / NAV_STEP), 0, NAV_N - 1))

func nav_pos(ix, iz):
	var x = -HALF + (ix + 0.5) * NAV_STEP
	var z = -HALF + (iz + 0.5) * NAV_STEP
	return Vector3(x, height(x, z), z)

func _build_nav():
	for hs in houses:
		var r = max(hs["w"], hs["d"]) * 0.5 + 0.6
		var c = hs["center"]
		for iz in range(int((c.z - r + HALF) / NAV_STEP), int((c.z + r + HALF) / NAV_STEP) + 1):
			for ix in range(int((c.x - r + HALF) / NAV_STEP), int((c.x + r + HALF) / NAV_STEP) + 1):
				var p = nav_pos(ix, iz)
				if inside_house(p) != null or inside_house(p + Vector3(1.5, 0, 0)) != null or inside_house(p - Vector3(1.5, 0, 0)) != null:
					nav_blocked[_nav_id(ix, iz)] = true
	for iz in NAV_N:
		for ix in NAV_N:
			var p = nav_pos(ix, iz)
			if p.y < 0.3 or nav_blocked.has(_nav_id(ix, iz)):
				continue
			astar.add_point(_nav_id(ix, iz), Vector2(p.x, p.z))
	for iz in NAV_N:
		for ix in NAV_N:
			var id = _nav_id(ix, iz)
			if not astar.has_point(id):
				continue
			for o in [[1, 0], [0, 1], [1, 1], [-1, 1]]:
				var jx = ix + o[0]
				var jz = iz + o[1]
				if jx < 0 or jz < 0 or jx >= NAV_N or jz >= NAV_N:
					continue
				var j = _nav_id(jx, jz)
				if astar.has_point(j):
					astar.connect_points(id, j)

func find_path(from, to):
	var a = astar.get_closest_point(Vector2(from.x, from.z))
	var b = astar.get_closest_point(Vector2(to.x, to.z))
	if a == -1 or b == -1:
		return []
	var pts = astar.get_point_path(a, b)
	var out = []
	for p in pts:
		out.append(Vector3(p.x, height(p.x, p.y), p.y))
	return out

# Line of sight over the terrain (walls/trees are checked with physics rays by the caller).
func terrain_clear(a, b):
	for i in range(1, 6):
		var p = a.linear_interpolate(b, i / 6.0)
		if height(p.x, p.z) > p.y:
			return false
	return true

# ------------------------------------------------------------ minimap
func _build_minimap():
	var size = 128
	var img = Image.new()
	img.create(size, size, false, Image.FORMAT_RGBA8)
	img.lock()
	for y in size:
		for x in size:
			var wx = -HALF + (x + 0.5) * (HALF * 2 / size)
			var wz = -HALF + (y + 0.5) * (HALF * 2 / size)
			var h = height(wx, wz)
			var c
			if h < 0:
				c = T["water"].darkened(0.1)
				c.a = 1
			elif h < 1.0:
				c = T["beach"]
			else:
				c = _ground_color(wx, wz, h, 0).darkened(clamp(h / 40.0, 0, 0.25))
			img.set_pixel(x, y, c)
	for r in roads:
		var steps = int(r[0].distance_to(r[1]))
		for i in steps:
			var p = r[0].linear_interpolate(r[1], float(i) / steps)
			var px = int((p.x + HALF) / (HALF * 2) * size)
			var py = int((p.y + HALF) / (HALF * 2) * size)
			if px >= 0 and py >= 0 and px < size and py < size:
				img.set_pixel(px, py, T["road"].darkened(0.2))
	for hs in houses:
		var px = int((hs["center"].x + HALF) / (HALF * 2) * size)
		var py = int((hs["center"].z + HALF) / (HALF * 2) * size)
		for dy in range(-1, 2):
			for dx in range(-1, 2):
				if px + dx >= 0 and py + dy >= 0 and px + dx < size and py + dy < size:
					img.set_pixel(px + dx, py + dy, Color(0.25, 0.22, 0.2))
	img.unlock()
	minimap_tex = ImageTexture.new()
	minimap_tex.create_from_image(img, Texture.FLAG_FILTER)

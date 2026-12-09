extends Spatial
# The blue safe zone: shrinks in phases; damage outside grows each phase.

# [wait seconds, shrink seconds, new radius, damage per second outside]
const PHASES = [
	[75, 40, 110, 1.0],
	[45, 30, 66, 2.0],
	[35, 25, 38, 4.0],
	[30, 20, 20, 7.0],
	[25, 20, 8, 10.0],
	[20, 25, 0.5, 15.0],
]

var center = Vector2.ZERO
var radius = 200.0
var next_center = Vector2.ZERO
var next_radius = 200.0
var phase = -1               # -1 = before the first circle is shown
var phase_t = 0.0
var shrinking = false
var dps = 0.5
var _from_c = Vector2.ZERO
var _from_r = 200.0
var wall : MeshInstance
var rng

func setup(r):
	rng = r
	wall = MeshInstance.new()
	var cyl = CylinderMesh.new()
	cyl.top_radius = 1.0
	cyl.bottom_radius = 1.0
	cyl.height = 1.0
	cyl.radial_segments = 48
	cyl.rings = 1
	wall.mesh = cyl
	var m = SpatialMaterial.new()
	m.albedo_color = Color(0.2, 0.45, 1.0, 0.33)
	m.flags_transparent = true
	m.flags_unshaded = true
	m.params_cull_mode = SpatialMaterial.CULL_DISABLED
	wall.material_override = m
	add_child(wall)
	_update_wall()
	_next_phase()
	return self

func _next_phase():
	phase += 1
	if phase >= PHASES.size():
		return
	phase_t = 0
	shrinking = false
	_from_c = center
	_from_r = radius
	next_radius = PHASES[phase][2]
	var room = max(0.0, radius - next_radius)
	var a = rng.randf() * TAU
	var c = center + Vector2(cos(a), sin(a)) * rng.randf() * room * 0.8
	# keep circles mostly over land
	if c.length() > 110 - next_radius * 0.5:
		c = c.normalized() * max(0.0, 110 - next_radius * 0.5)
	next_center = c

func time_to_shrink():
	if phase >= PHASES.size():
		return -1
	return max(0.0, PHASES[phase][0] - phase_t) if not shrinking else 0.0

func update(delta):
	if phase >= PHASES.size():
		return
	phase_t += delta
	var p = PHASES[phase]
	if not shrinking and phase_t >= p[0]:
		shrinking = true
		dps = p[3]
	if shrinking:
		var k = clamp((phase_t - p[0]) / p[1], 0.0, 1.0)
		center = _from_c.linear_interpolate(next_center, k)
		radius = lerp(_from_r, next_radius, k)
		if k >= 1.0:
			center = next_center
			radius = next_radius
			_next_phase()
	_update_wall()

func _update_wall():
	wall.translation = Vector3(center.x, 60, center.y)
	wall.scale = Vector3(max(radius, 0.5), 160, max(radius, 0.5))

func outside(p):
	return Vector2(p.x, p.z).distance_to(center) > radius

func outside_next(p):
	return Vector2(p.x, p.z).distance_to(next_center) > next_radius

extends Control
# The aim cross in the middle: white, red when an enemy is under it, green when locked on.
var color = Color(1, 1, 1, 0.9)
var spread = 10.0
var hit_t = 0.0

func _ready():
	mouse_filter = Control.MOUSE_FILTER_IGNORE

func set_state(c, s):
	if c != color or s != spread:
		color = c
		spread = s
		update()

func hit():
	hit_t = 0.25
	update()

func _process(delta):
	if hit_t > 0:
		hit_t -= delta
		if hit_t <= 0:
			update()

func _draw():
	var g = spread
	for d in [Vector2(1, 0), Vector2(-1, 0), Vector2(0, 1), Vector2(0, -1)]:
		draw_line(d * g, d * (g + 12), color, 3.0)
	draw_circle(Vector2.ZERO, 2.5, color)
	if hit_t > 0:
		for d in [Vector2(1, 1), Vector2(-1, 1), Vector2(1, -1), Vector2(-1, -1)]:
			draw_line(d * 6, d * 14, Color(1, 0.3, 0.2), 3.0)

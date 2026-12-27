extends Button
## Big round green camera button (bottom right), like a toy camera's shutter.

var active := false:
	set(v):
		active = v
		queue_redraw()


func _ready() -> void:
	focus_mode = Control.FOCUS_NONE
	custom_minimum_size = Vector2(118, 118)
	size = custom_minimum_size
	flat = true
	var empty := StyleBoxEmpty.new()
	for s in ["normal", "hover", "pressed", "focus"]:
		add_theme_stylebox_override(s, empty)
	mouse_entered.connect(func(): queue_redraw())
	mouse_exited.connect(func(): queue_redraw())


func _draw() -> void:
	var c := size / 2.0
	var r := size.x / 2.0 - 6.0
	var down := is_pressed()
	var base := Game.C_CORAL if active else Game.C_GREEN
	if is_hovered():
		base = base.lightened(0.1)
	draw_circle(c + Vector2(0, 6), r, Color(0.25, 0.15, 0.05, 0.22))
	draw_circle(c + Vector2(0, 4), r, base.darkened(0.25))
	draw_circle(c + Vector2(0, 2 if down else 0), r, base)
	draw_circle(c + Vector2(0, 2 if down else 0), r - 7, base.lightened(0.08))
	var o := c + Vector2(0, 2 if down else 0)
	if active:
		# an "X" to leave the camera view
		var k := 20.0
		draw_line(o + Vector2(-k, -k), o + Vector2(k, k), Color.WHITE, 9.0, true)
		draw_line(o + Vector2(-k, k), o + Vector2(k, -k), Color.WHITE, 9.0, true)
		return
	# camera icon
	var body := Rect2(o + Vector2(-30, -18), Vector2(60, 42))
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color.WHITE
	sb.set_corner_radius_all(10)
	draw_style_box(sb, body)
	draw_rect(Rect2(o + Vector2(-12, -26), Vector2(24, 10)), Color.WHITE)
	draw_circle(o + Vector2(0, 3), 14.0, base)
	draw_circle(o + Vector2(0, 3), 9.0, Color.WHITE)
	draw_circle(o + Vector2(0, 3), 5.0, base.darkened(0.2))
	draw_circle(o + Vector2(20, -10), 3.5, Game.C_YELLOW)

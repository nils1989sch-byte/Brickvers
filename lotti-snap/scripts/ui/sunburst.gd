extends Control
## Slowly rotating sunburst rays drawn behind a freshly taken photo.

var rays := 18
var radius := 520.0
var color_a := Color(1.0, 0.92, 0.6, 0.28)
var color_b := Color(1.0, 0.98, 0.88, 0.08)


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE


func _process(delta: float) -> void:
	rotation += delta * 0.25


func _draw() -> void:
	draw_circle(Vector2.ZERO, radius * 0.62, Color(1, 0.97, 0.82, 0.18))
	draw_circle(Vector2.ZERO, radius * 0.4, Color(1, 0.97, 0.82, 0.18))
	for i in rays:
		var a0 := TAU * i / rays
		var a1 := TAU * (i + 0.5) / rays
		var pts := PackedVector2Array([Vector2.ZERO, Vector2.from_angle(a0) * radius, Vector2.from_angle(a1) * radius])
		draw_colored_polygon(pts, color_a if i % 2 == 0 else color_b)

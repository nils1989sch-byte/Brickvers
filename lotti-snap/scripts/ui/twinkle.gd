extends Node2D
## A little four-pointed sparkle that grows, spins and fades. Frees itself.

var color := Color(1, 1, 0.85)
var size := 14.0
var life := 0.9
var _t := 0.0


func _process(delta: float) -> void:
	_t += delta
	rotation += delta * 2.0
	if _t >= life:
		queue_free()
	queue_redraw()


func _draw() -> void:
	var k := sin(clampf(_t / life, 0.0, 1.0) * PI)
	var s := size * k
	var w := s * 0.28
	var pts := PackedVector2Array([Vector2(0, -s), Vector2(w, -w), Vector2(s, 0), Vector2(w, w), Vector2(0, s), Vector2(-w, w), Vector2(-s, 0), Vector2(-w, -w)])
	draw_colored_polygon(pts, Color(color, 0.95 * k))
	draw_circle(Vector2.ZERO, s * 0.18, Color(1, 1, 1, k))

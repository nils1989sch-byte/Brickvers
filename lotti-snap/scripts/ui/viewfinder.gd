extends ColorRect
## Full-screen camera viewfinder: dims the outside, rounded grey bezel, white corner
## brackets (turn green when a new animal is framed) and a small focus ring.

var frame := Rect2(230, 100, 820, 520):
	set(v):
		frame = v
		_sync()
var good := false:
	set(v):
		if v != good:
			good = v
			queue_redraw_all()
var caption := "":
	set(v):
		if v != caption:
			caption = v
			queue_redraw_all()
var zoom_text := ""
var _mat: ShaderMaterial
var _pulse := 0.0
var _overlay: Control


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	color = Color.WHITE
	_mat = ShaderMaterial.new()
	_mat.shader = load("res://assets/shaders/viewfinder.gdshader")
	material = _mat
	_overlay = preload("res://scripts/ui/draw_proxy.gd").new()
	_overlay.set_anchors_preset(Control.PRESET_FULL_RECT)
	_overlay.draw_fn = draw_overlay
	add_child(_overlay)
	_sync()


func _sync() -> void:
	if _mat:
		_mat.set_shader_parameter("frame_rect", Vector4(frame.position.x, frame.position.y, frame.size.x, frame.size.y))
		_mat.set_shader_parameter("screen_size", get_viewport_rect().size)
		var r := minf(34.0, frame.size.y * 0.09)
		_mat.set_shader_parameter("radius", r)
	queue_redraw_all()


func _process(delta: float) -> void:
	if good:
		_pulse += delta
		queue_redraw_all()


func queue_redraw_all() -> void:
	if _overlay:
		_overlay.queue_redraw()


func draw_overlay(ci: CanvasItem) -> void:
	var f := frame.grow(-14)
	var L := minf(64.0, f.size.y * 0.22)
	var w := 7.0
	var col := Color.WHITE
	if good:
		col = Color("7ee07a").lerp(Color.WHITE, 0.25 + 0.25 * sin(_pulse * 8.0))
	var corners := [
		[f.position + Vector2(0, L), f.position, f.position + Vector2(L, 0)],
		[Vector2(f.end.x - L, f.position.y), Vector2(f.end.x, f.position.y), Vector2(f.end.x, f.position.y + L)],
		[Vector2(f.end.x, f.end.y - L), f.end, Vector2(f.end.x - L, f.end.y)],
		[Vector2(f.position.x + L, f.end.y), Vector2(f.position.x, f.end.y), Vector2(f.position.x, f.end.y - L)],
	]
	for c in corners:
		var pts := PackedVector2Array(c)
		ci.draw_polyline(pts, Color(0, 0, 0, 0.15), w + 3.0, true)
		ci.draw_polyline(pts, col, w, true)
		for p in pts:
			ci.draw_circle(p, w * 0.5, col)
	var c := frame.get_center()
	ci.draw_arc(c, 16.0, 0, TAU, 32, Color(1, 1, 1, 0.75), 3.0, true)
	ci.draw_circle(c, 3.0, Color(1, 1, 1, 0.85))
	if caption != "":
		var font: Font = Game.font_bold
		var fs := 30
		var tw := font.get_string_size(caption, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
		var box := Rect2(c.x - tw / 2.0 - 22, f.position.y + 16, tw + 44, 50)
		var sb: StyleBoxFlat = Game.card_style(Color("63bf5f") if good else Color(0, 0, 0, 0.45), 25, false)
		ci.draw_style_box(sb, box)
		ci.draw_string(font, Vector2(box.position.x + 22, box.position.y + 36), caption, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, Color.WHITE)
	if zoom_text != "":
		var font2: Font = Game.font_bold
		ci.draw_string(font2, Vector2(f.end.x - 90, f.end.y - 14), zoom_text, HORIZONTAL_ALIGNMENT_LEFT, -1, 24, Color(1, 1, 1, 0.9))

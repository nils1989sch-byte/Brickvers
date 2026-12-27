extends Control
## A white instant-photo card: picture on top, hand-written caption on the wide bottom
## border, optional washi tape strip on top. Empty slots show a dashed "?" placeholder.

var photo: Texture2D
var caption := ""
var sub := ""
var photo_size := Vector2(480, 304)
var margin := 18.0
var bottom := 74.0
var tape := -1
var caption_size := 30


func setup(tex: Texture2D, cap: String, psize: Vector2, tape_idx := -1, cap_size := 30, sub_text := "") -> Control:
	photo = tex
	caption = cap
	photo_size = psize
	tape = tape_idx
	caption_size = cap_size
	sub = sub_text
	margin = maxf(8.0, psize.x * 0.04)
	bottom = maxf(34.0, psize.y * 0.24)
	size = Vector2(psize.x + margin * 2.0, psize.y + margin + bottom)
	custom_minimum_size = size
	pivot_offset = size / 2.0
	mouse_filter = Control.MOUSE_FILTER_PASS
	if photo:
		var tr := TextureRect.new()
		tr.texture = photo
		tr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		tr.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
		tr.position = Vector2(margin, margin)
		tr.size = photo_size
		tr.clip_contents = true
		tr.mouse_filter = Control.MOUSE_FILTER_IGNORE
		add_child(tr)
	if tape >= 0:
		var w := TextureRect.new()
		w.texture = Game.tex("res://assets/ui/washi%d.png" % tape)
		w.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		w.stretch_mode = TextureRect.STRETCH_SCALE
		var tw := minf(size.x * 0.55, 180.0)
		w.size = Vector2(tw, tw * 0.29)
		w.position = Vector2(size.x / 2.0 - tw / 2.0, -w.size.y * 0.45)
		w.pivot_offset = w.size / 2.0
		w.rotation = deg_to_rad(randf_range(-6, 6))
		w.mouse_filter = Control.MOUSE_FILTER_IGNORE
		w.modulate.a = 0.92
		add_child(w)
	return self


func _draw() -> void:
	var r := Rect2(Vector2.ZERO, size)
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(1, 1, 0.99)
	sb.set_corner_radius_all(6)
	sb.shadow_color = Color(0.25, 0.15, 0.05, 0.25)
	sb.shadow_size = 8
	sb.shadow_offset = Vector2(2, 5)
	draw_style_box(sb, r)
	var pr := Rect2(Vector2(margin, margin), photo_size)
	if photo == null:
		draw_rect(pr, Color("f3ebdd"))
		_dashed_rect(pr.grow(-6), Color("cdbfa9"))
		var f: Font = Game.font_bold
		var fs := int(photo_size.y * 0.42)
		var q := "?"
		var qw := f.get_string_size(q, HORIZONTAL_ALIGNMENT_LEFT, -1, fs)
		draw_string(f, pr.get_center() + Vector2(-qw.x / 2.0, fs * 0.36), q, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, Color("d8cbb6"))
	else:
		draw_rect(pr, Color(0, 0, 0, 0.06))
	if caption != "":
		var f2: Font = Game.font_bold
		var cw := f2.get_string_size(caption, HORIZONTAL_ALIGNMENT_LEFT, -1, caption_size).x
		var cs := caption_size
		while cw > size.x - 12 and cs > 10:
			cs -= 1
			cw = f2.get_string_size(caption, HORIZONTAL_ALIGNMENT_LEFT, -1, cs).x
		var y := photo_size.y + margin + bottom * 0.5 + cs * 0.36
		if sub != "":
			y -= cs * 0.35
		draw_string(f2, Vector2(size.x / 2.0 - cw / 2.0, y), caption, HORIZONTAL_ALIGNMENT_LEFT, -1, cs, Color("5b4a3e"))
		if sub != "":
			var f3: Font = Game.font_main
			var ss := int(cs * 0.55)
			var sw := f3.get_string_size(sub, HORIZONTAL_ALIGNMENT_LEFT, -1, ss).x
			draw_string(f3, Vector2(size.x / 2.0 - sw / 2.0, y + ss * 1.2), sub, HORIZONTAL_ALIGNMENT_LEFT, -1, ss, Color("9a8775"))


func _dashed_rect(r: Rect2, c: Color) -> void:
	var pts := [r.position, Vector2(r.end.x, r.position.y), r.end, Vector2(r.position.x, r.end.y), r.position]
	for i in 4:
		var a: Vector2 = pts[i]
		var b: Vector2 = pts[i + 1]
		var n := int(a.distance_to(b) / 14.0)
		for k in n:
			if k % 2 == 0:
				draw_line(a.lerp(b, float(k) / n), a.lerp(b, float(k + 1) / n), c, 3.0)

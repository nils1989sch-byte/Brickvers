extends Control
## The "photo developed!" moment: dim background, rotating sunburst, the polaroid
## flies from the viewfinder into the centre, sticker pops out, confetti, Weiter button.

signal closed

const Polaroid := preload("res://scripts/ui/polaroid.gd")
const Sunburst := preload("res://scripts/ui/sunburst.gd")

var _open := false


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	visible = false


func show_photo(photo: Texture2D, from_rect: Rect2, title: String, sticker_id := "", is_new := false, sticker_text := "Neuer Sticker!") -> void:
	for c in get_children():
		c.queue_free()
	visible = true
	_open = true
	var vs := get_viewport_rect().size
	var dim := ColorRect.new()
	dim.color = Color(0.16, 0.12, 0.08, 0.0)
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	dim.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(dim)
	create_tween().tween_property(dim, "color:a", 0.55, 0.3)

	var center := Vector2(vs.x / 2.0, vs.y / 2.0 - 10)
	var sun := Sunburst.new()
	sun.position = center
	add_child(sun)
	Game.pop_in(sun, 0.1, 0.1)

	var psize := Vector2(470, 470 * from_rect.size.y / maxf(from_rect.size.x, 1.0))
	var pol: Control = Polaroid.new().setup(photo, title, psize, -1, 34)
	add_child(pol)
	pol.position = center - pol.size / 2.0
	var target_pos := pol.position
	var start_scale := from_rect.size.x / psize.x
	pol.position = from_rect.get_center() - pol.size / 2.0
	pol.scale = Vector2(start_scale, start_scale)
	var tw := create_tween().set_parallel()
	tw.tween_property(pol, "position", target_pos, 0.55).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_property(pol, "scale", Vector2.ONE, 0.55).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_property(pol, "rotation", deg_to_rad(-3.0), 0.55)

	if is_new and sticker_id != "":
		var st := TextureRect.new()
		st.texture = Game.sprite_tex(sticker_id)
		st.material = Game.sticker_material(false, 16.0)
		st.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		st.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		st.size = Vector2(170, 170)
		st.position = target_pos + Vector2(pol.size.x - 110, pol.size.y - 150)
		st.rotation = deg_to_rad(12)
		st.mouse_filter = Control.MOUSE_FILTER_IGNORE
		add_child(st)
		Game.pop_in(st, 0.7, 2.0)
		var tag := Game.make_label(sticker_text, 26, Color.WHITE, true, 8, Game.C_CORAL)
		add_child(tag)
		tag.position = st.position + Vector2(10, 150)
		tag.rotation = deg_to_rad(8)
		Game.pop_in(tag, 0.85)
		get_tree().create_timer(0.7).timeout.connect(func():
			Game.sfx("chime", 0.0)
			Game.confetti(self, Vector2(vs.x / 2.0, vs.y + 20), 110))

	var btn := Game.make_button("Weiter", Game.C_GREEN, 32)
	add_child(btn)
	btn.position = Vector2(vs.x / 2.0 - 90, vs.y - 84)
	btn.custom_minimum_size = Vector2(180, 0)
	btn.pressed.connect(close)
	Game.pop_in(btn, 0.6)


func close() -> void:
	if not _open:
		return
	_open = false
	var tw := create_tween()
	tw.tween_property(self, "modulate:a", 0.0, 0.2)
	await tw.finished
	visible = false
	modulate.a = 1.0
	for c in get_children():
		c.queue_free()
	closed.emit()


func _unhandled_input(event: InputEvent) -> void:
	if _open and (event.is_action_pressed("snap") or event.is_action_pressed("back")):
		get_viewport().set_input_as_handled()
		close()

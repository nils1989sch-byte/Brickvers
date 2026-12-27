extends Control
## Title screen: sunny valley, bouncing logo, happy Lotti, butterflies.

var args := {}
var _butterflies: Array = []
var _t := 0.0


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	size = Vector2(1280, 720)
	var bg := TextureRect.new()
	bg.texture = Game.tex("res://assets/bg/title_bg.jpg")
	bg.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	bg.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(bg)

	for i in 4:
		var b := Sprite2D.new()
		b.texture = Game.sprite_tex("butterfly")
		b.scale = Vector2(0.14, 0.14)
		b.set_meta("seed", randf() * 10.0)
		b.set_meta("base", Vector2(randf_range(150, 1130), randf_range(260, 560)))
		add_child(b)
		_butterflies.append(b)

	var logo := TextureRect.new()
	logo.texture = Game.tex("res://assets/ui/logo.png")
	logo.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	logo.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	logo.size = Vector2(760, 330)
	logo.position = Vector2(640 - 380, 6)
	add_child(logo)
	Game.pop_in(logo, 0.15, 0.2)
	var tw := logo.create_tween().set_loops()
	tw.tween_property(logo, "rotation", deg_to_rad(1.2), 1.6).set_trans(Tween.TRANS_SINE)
	tw.tween_property(logo, "rotation", deg_to_rad(-1.2), 1.6).set_trans(Tween.TRANS_SINE)

	var lotti := TextureRect.new()
	lotti.texture = Game.sprite_tex("lotti_jump")
	lotti.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	lotti.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	lotti.size = Vector2(300, 340)
	lotti.position = Vector2(70, 370)
	add_child(lotti)
	Game.pop_in(lotti, 0.35)
	var tw2 := lotti.create_tween().set_loops()
	tw2.tween_property(lotti, "position:y", 345.0, 0.5).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)
	tw2.tween_property(lotti, "position:y", 370.0, 0.5).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN)

	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 16)
	add_child(col)
	var play := Game.make_button("Los geht's!", Game.C_GREEN, 40)
	play.custom_minimum_size = Vector2(330, 0)
	play.pressed.connect(func(): Game.goto("map"))
	col.add_child(play)
	var album := Game.make_button("Fotoalbum", Game.C_ORANGE, 32)
	album.pressed.connect(func(): Game.goto("album", {"page": 0, "back": "title"}))
	col.add_child(album)
	col.reset_size()
	col.position = Vector2(640 - col.size.x / 2.0, 420)
	Game.pop_in(col, 0.5)

	var credit := Game.make_label("Bilder: Nano Banana 3  ·  Engine: Godot", 16, Color(1, 1, 1, 0.9), false, 5, Color(0.2, 0.3, 0.2, 0.6))
	credit.position = Vector2(1280 - 380, 690)
	add_child(credit)


func _process(delta: float) -> void:
	_t += delta
	for b in _butterflies:
		var s: float = b.get_meta("seed")
		var base: Vector2 = b.get_meta("base")
		b.position = base + Vector2(sin(_t * 0.5 + s) * 120.0, sin(_t * 1.3 + s * 2.0) * 40.0)
		b.scale = Vector2(0.14 * (1.0 - absf(sin(_t * 12.0 + s)) * 0.5), 0.14)


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("snap"):
		Game.goto("map")

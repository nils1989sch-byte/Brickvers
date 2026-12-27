extends Control
## "Wohin geht's heute?" – pick a place. Each place is a polaroid on the valley picture.

const Levels := preload("res://scripts/levels.gd")
const Polaroid := preload("res://scripts/ui/polaroid.gd")

var args := {}


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	size = Vector2(1280, 720)
	var bg := TextureRect.new()
	bg.texture = Game.tex("res://assets/bg/title_bg.jpg")
	bg.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	bg.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(bg)
	var veil := ColorRect.new()
	veil.color = Color(1, 0.97, 0.88, 0.25)
	veil.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(veil)

	var title := Game.make_label("Wohin geht's heute?", 54, Color.WHITE, true, 14, Game.C_ORANGE)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	title.size = Vector2(1280, 70)
	title.position = Vector2(0, 30)
	add_child(title)

	var xs := [250.0, 640.0, 1030.0]
	var rots := [-4.0, 2.0, -2.0]
	for i in Levels.ORDER.size():
		var id: String = Levels.ORDER[i]
		_place_card(id, Vector2(xs[i], 330), rots[i], i)

	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 18)
	add_child(row)
	var ride := Game.make_button("Ausflug spielen", Game.C_TEAL, 28)
	ride.disabled = not Game.ride_unlocked()
	ride.pressed.connect(func(): Game.goto("ride", {"to": ""}))
	row.add_child(ride)
	var album := Game.make_button("Fotoalbum", Game.C_ORANGE, 28)
	album.pressed.connect(func(): Game.goto("album", {"page": 0, "back": "map"}))
	row.add_child(album)
	var home := Game.make_button("Titel", Color("9c8f84"), 28)
	home.pressed.connect(func(): Game.goto("title"))
	row.add_child(home)
	row.reset_size()
	row.position = Vector2(640 - row.size.x / 2.0, 620)
	Game.pop_in(row, 0.4)
	if Game.data.get("ride_best", 0) > 0:
		var best := Game.make_label("Ausflug-Rekord: %d" % Game.data["ride_best"], 20, Color.WHITE, true, 6, Game.C_TEAL)
		best.position = Vector2(row.position.x, 585)
		add_child(best)


func _place_card(id: String, center: Vector2, rot: float, i: int) -> void:
	var L: Dictionary = Levels.DATA[id]
	var unlocked := Game.level_unlocked(id)
	var at := AtlasTexture.new()
	var bgtex: Texture2D = Game.tex(L["bg"])
	var w := bgtex.get_width()
	var h := bgtex.get_height()
	at.atlas = bgtex
	at.region = Rect2((w - h * 1.25) * 0.5, 0, h * 1.25, h)
	var found := Game.found_count(id)
	var total := Levels.list_targets(id).size()
	var sub := "%d von %d Fotos" % [found, total] if unlocked else "Noch verschlossen"
	if unlocked and Game.has_photo(id, Levels.secret_target(id)["id"]):
		sub += "  + Geheimfoto"
	var card: Control = Polaroid.new().setup(at, L["name"], Vector2(300, 240), i, 30, sub)
	card.position = center - card.size / 2.0
	card.rotation = deg_to_rad(rot)
	add_child(card)
	Game.pop_in(card, 0.1 + i * 0.12)
	if not unlocked:
		var lock := ColorRect.new()
		lock.color = Color(0.3, 0.27, 0.25, 0.55)
		lock.position = Vector2(card.margin, card.margin)
		lock.size = card.photo_size
		lock.mouse_filter = Control.MOUSE_FILTER_IGNORE
		card.add_child(lock)
		var l := Game.make_label("Erst die Fotoliste davor schaffen!", 22, Color.WHITE, true, 6, Color(0, 0, 0, 0.5))
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.size = Vector2(card.photo_size.x - 30, 80)
		l.position = Vector2(15, card.photo_size.y / 2.0 - 20)
		lock.add_child(l)
	elif found >= total:
		var badge := Game.make_label("Geschafft!", 26, Color.WHITE, true, 0)
		var p := PanelContainer.new()
		var sb := Game.pill(Game.C_GREEN)
		sb.content_margin_top = 4
		sb.content_margin_bottom = 8
		sb.content_margin_left = 16
		sb.content_margin_right = 16
		p.add_theme_stylebox_override("panel", sb)
		p.add_child(badge)
		p.position = Vector2(card.size.x - 150, -16)
		p.rotation = deg_to_rad(8)
		p.mouse_filter = Control.MOUSE_FILTER_IGNORE
		card.add_child(p)
	card.mouse_entered.connect(func():
		var tw := card.create_tween().set_parallel()
		tw.tween_property(card, "scale", Vector2(1.06, 1.06), 0.15)
		tw.tween_property(card, "rotation", 0.0, 0.15))
	card.mouse_exited.connect(func():
		var tw := card.create_tween().set_parallel()
		tw.tween_property(card, "scale", Vector2.ONE, 0.2)
		tw.tween_property(card, "rotation", deg_to_rad(rot), 0.2))
	card.gui_input.connect(func(ev: InputEvent):
		if ev is InputEventMouseButton and ev.pressed and ev.button_index == MOUSE_BUTTON_LEFT:
			if unlocked:
				Game.sfx("pop")
				Game.goto("level", {"level": id})
			else:
				Game.sfx("boop")
				var tw := card.create_tween()
				for k in 4:
					tw.tween_property(card, "rotation", deg_to_rad(rot + (5 if k % 2 == 0 else -5)), 0.05)
				tw.tween_property(card, "rotation", deg_to_rad(rot), 0.05))


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("back"):
		Game.goto("title")

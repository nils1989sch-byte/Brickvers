extends Control
## Lotti's scrapbook: one double page per place. Left page = taped-in polaroids,
## right page = sticker collection. Last page = the car-ride record.

const Levels := preload("res://scripts/levels.gd")
const Polaroid := preload("res://scripts/ui/polaroid.gd")

const LEFT_PAGE := Rect2(115, 70, 500, 590)
const RIGHT_PAGE := Rect2(665, 70, 500, 590)

var args := {}
var page := 0
var pages_root: Control
var _zoom_layer: Control


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	size = Vector2(1280, 720)
	page = clampi(int(args.get("page", 0)), 0, _page_count() - 1)
	var bg := TextureRect.new()
	bg.texture = Game.tex("res://assets/ui/scrapbook.jpg")
	bg.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	bg.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(bg)
	pages_root = Control.new()
	pages_root.size = size
	pages_root.pivot_offset = size / 2.0
	add_child(pages_root)

	var prev := Game.make_button("<", Game.C_ORANGE, 40)
	prev.position = Vector2(18, 320)
	prev.pressed.connect(func(): _turn(-1))
	add_child(prev)
	var nxt := Game.make_button(">", Game.C_ORANGE, 40)
	nxt.position = Vector2(1280 - 92, 320)
	nxt.pressed.connect(func(): _turn(1))
	add_child(nxt)
	var back := Game.make_button("Zurück", Game.C_TEAL, 26)
	back.position = Vector2(1280 - 180, 650)
	back.pressed.connect(_go_back)
	add_child(back)
	_zoom_layer = Control.new()
	_zoom_layer.set_anchors_preset(Control.PRESET_FULL_RECT)
	_zoom_layer.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_zoom_layer)
	_build_page()


func _page_count() -> int:
	return Levels.ORDER.size() + 1


func _go_back() -> void:
	var to: String = args.get("back", "map")
	if to == "level":
		Game.goto("level", {"level": args.get("level", "garden")})
	else:
		Game.goto(to)


func _turn(dir: int) -> void:
	var np := clampi(page + dir, 0, _page_count() - 1)
	if np == page:
		Game.sfx("boop")
		return
	page = np
	Game.sfx("whoosh")
	var tw := pages_root.create_tween()
	tw.tween_property(pages_root, "scale:x", 0.0, 0.14).set_trans(Tween.TRANS_SINE)
	tw.tween_callback(_build_page)
	tw.tween_property(pages_root, "scale:x", 1.0, 0.16).set_trans(Tween.TRANS_SINE)


func _build_page() -> void:
	for c in pages_root.get_children():
		c.queue_free()
	seed(page * 1000 + 7)
	if page < Levels.ORDER.size():
		_build_level_page(Levels.ORDER[page])
	else:
		_build_ride_page()
	var num := Game.make_label("Seite %d / %d" % [page + 1, _page_count()], 18, Color.WHITE, true, 5, Color(0, 0, 0, 0.25))
	num.position = Vector2(600, 684)
	pages_root.add_child(num)


func _heading(text: String, rect: Rect2, color := Game.C_CORAL) -> void:
	var l := Game.make_label(text, 40, color, true)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.size = Vector2(rect.size.x, 50)
	l.position = rect.position + Vector2(0, 8)
	l.rotation = deg_to_rad(randf_range(-2, 2))
	pages_root.add_child(l)


func _build_level_page(id: String) -> void:
	var L: Dictionary = Levels.DATA[id]
	_heading(L["name"], LEFT_PAGE)
	var targets: Array = L["targets"]
	var cell := Vector2(160, 160)
	for i in targets.size():
		var t: Dictionary = targets[i]
		var col := i % 3
		var row := i / 3
		var center := LEFT_PAGE.position + Vector2(85 + col * 165, 175 + row * 250)
		var tex: Texture2D = Game.photo_texture(id, t["id"]) if Game.has_photo(id, t["id"]) else null
		var name: String = t["name"] if tex or not t.get("secret", false) else "Geheimfoto"
		var card: Control = Polaroid.new().setup(tex, name, Vector2(140, 98), i % 4 if tex else -1, 20)
		card.position = center - card.size / 2.0
		card.rotation = deg_to_rad(randf_range(-6, 6))
		pages_root.add_child(card)
		if tex:
			var tid: String = t["id"]
			card.gui_input.connect(func(ev: InputEvent):
				if ev is InputEventMouseButton and ev.pressed and ev.button_index == MOUSE_BUTTON_LEFT:
					_zoom_photo(tex, name))
		else:
			var clue := Game.make_label(t["clue"], 14, Color("a08c78"))
			clue.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			clue.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			clue.size = Vector2(150, 50)
			clue.position = Vector2(card.size.x / 2.0 - 75, card.size.y + 2)
			card.add_child(clue)
	var cnt := Game.make_label("%d von %d Fotos" % [Game.found_count(id), Levels.list_targets(id).size()], 22, Color("8a7563"), true)
	cnt.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	cnt.size = Vector2(LEFT_PAGE.size.x, 30)
	cnt.position = Vector2(LEFT_PAGE.position.x, LEFT_PAGE.position.y + 58)
	pages_root.add_child(cnt)

	_heading("Sticker", RIGHT_PAGE, Game.C_TEAL)
	for i in targets.size():
		var t2: Dictionary = targets[i]
		var have := Game.has_photo(id, t2["id"])
		var st := TextureRect.new()
		st.texture = Game.sprite_tex(t2["id"])
		st.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		st.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		st.material = Game.sticker_material(not have, 14.0)
		st.size = Vector2(150, 150)
		var col2 := i % 3
		var row2 := i / 3
		st.position = RIGHT_PAGE.position + Vector2(10 + col2 * 160 + randf_range(-8, 8), 90 + row2 * 220 + randf_range(-10, 10))
		st.pivot_offset = st.size / 2.0
		st.rotation = deg_to_rad(randf_range(-14, 14))
		if t2.get("secret", false) and not have:
			st.modulate.a = 0.0
		pages_root.add_child(st)
		if have:
			Game.pop_in(st, 0.05 * i, 0.6)
	if Game.level_done(id):
		var done := Game.make_label("Super gemacht!", 30, Color.WHITE, true, 10, Game.C_GREEN)
		done.position = RIGHT_PAGE.position + Vector2(150, RIGHT_PAGE.size.y - 70)
		done.rotation = deg_to_rad(-5)
		pages_root.add_child(done)


func _build_ride_page() -> void:
	_heading("Ausflüge", LEFT_PAGE, Game.C_TEAL)
	var best: int = Game.data.get("ride_best", 0)
	var stars := Game.ride_stars(best)
	var l := Game.make_label("Rekord: %d Tiere" % best if best > 0 else "Noch kein Ausflug gemacht.", 32, Game.C_INK, true)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.size = Vector2(LEFT_PAGE.size.x, 40)
	l.position = LEFT_PAGE.position + Vector2(0, 110)
	pages_root.add_child(l)
	var info := Game.make_label("Auf jeder Fahrt zum nächsten Ort fliegen Vögel am Fenster vorbei. 4, 9 und 14 Fotos bringen je einen Stern.", 20, Color("8a7563"))
	info.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	info.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	info.size = Vector2(LEFT_PAGE.size.x - 60, 120)
	info.position = LEFT_PAGE.position + Vector2(30, 170)
	pages_root.add_child(info)
	var lotti := TextureRect.new()
	lotti.texture = Game.sprite_tex("lotti_camera")
	lotti.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	lotti.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	lotti.size = Vector2(240, 280)
	lotti.position = LEFT_PAGE.position + Vector2(130, 290)
	pages_root.add_child(lotti)

	_heading("Vogel-Sticker", RIGHT_PAGE, Game.C_TEAL)
	# 0 stars: none, 1: duck, 2: + kingfisher + seagull, 3: all
	var unlock := {"duck": 1, "kingfisher": 2, "seagull": 2, "heron": 3, "butterfly": 3}
	var i := 0
	for kind in unlock:
		var have: bool = stars >= int(unlock[kind])
		var st := TextureRect.new()
		st.texture = Game.sprite_tex(kind)
		st.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		st.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		st.material = Game.sticker_material(not have, 14.0)
		st.size = Vector2(160, 160)
		st.position = RIGHT_PAGE.position + Vector2(20 + (i % 3) * 155 + randf_range(-8, 8), 100 + (i / 3) * 220)
		st.pivot_offset = st.size / 2.0
		st.rotation = deg_to_rad(randf_range(-14, 14))
		pages_root.add_child(st)
		var need := Game.make_label("%d Sterne" % unlock[kind] if int(unlock[kind]) > 1 else "1 Stern", 16, Color("a08c78"))
		need.position = st.position + Vector2(45, 150)
		if not have:
			pages_root.add_child(need)
		i += 1


func _zoom_photo(tex: Texture2D, name: String) -> void:
	Game.sfx("pop")
	for c in _zoom_layer.get_children():
		c.queue_free()
	_zoom_layer.mouse_filter = Control.MOUSE_FILTER_STOP
	var dim := ColorRect.new()
	dim.color = Color(0.16, 0.12, 0.08, 0.5)
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	_zoom_layer.add_child(dim)
	var aspect := float(tex.get_height()) / tex.get_width()
	var card: Control = Polaroid.new().setup(tex, name, Vector2(620, 620 * aspect), 2, 36)
	card.position = Vector2(640, 360) - card.size / 2.0
	card.rotation = deg_to_rad(-2)
	card.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_zoom_layer.add_child(card)
	Game.pop_in(card, 0.0, 0.4)
	dim.gui_input.connect(func(ev: InputEvent):
		if ev is InputEventMouseButton and ev.pressed:
			_close_zoom())


func _close_zoom() -> void:
	for c in _zoom_layer.get_children():
		c.queue_free()
	_zoom_layer.mouse_filter = Control.MOUSE_FILTER_IGNORE


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("back"):
		if _zoom_layer.get_child_count() > 0:
			_close_zoom()
		else:
			_go_back()
	elif event.is_action_pressed("left"):
		_turn(-1)
	elif event.is_action_pressed("right"):
		_turn(1)

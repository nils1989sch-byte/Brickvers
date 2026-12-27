extends Node2D
## An explorable side-view location. Walk with Lotti, raise the camera, frame an
## animal from the Fotoliste and snap it. All five → the next trip unlocks.

const Levels := preload("res://scripts/levels.gd")
const Player := preload("res://scripts/player.gd")
const Animal := preload("res://scripts/animal.gd")
const Viewfinder := preload("res://scripts/ui/viewfinder.gd")
const Reveal := preload("res://scripts/ui/reveal.gd")
const PhotoList := preload("res://scripts/ui/photolist.gd")
const CameraButton := preload("res://scripts/ui/camera_button.gd")

const VIEW := Vector2(1280, 720)
const FRAME := Rect2(230, 92, 820, 520)
const ZOOM_MIN := 1.15
const ZOOM_MAX := 2.6

var args := {}
var level_id := "garden"
var L: Dictionary
var world_size := Vector2.ZERO
var world: Node2D
var cam: Camera2D
var player: Node2D
var animals: Array = []

var ui: CanvasLayer
var viewfinder: ColorRect
var reveal: Control
var photolist: Control
var cam_button: Button
var hint: Label
var bubble: PanelContainer
var bubble_label: Label
var flash: ColorRect
var done_panel: Control

var snapping := false
var busy := false
var zoom := 1.5
var look := Vector2.ZERO
var _mouse_look := Vector2.ZERO
var _bubble_t := 0.0
var _was_done := false


func _ready() -> void:
	level_id = args.get("level", "garden")
	L = Levels.DATA[level_id]
	_was_done = Game.level_done(level_id)
	_build_world()
	_build_ui()
	get_tree().create_timer(0.6).timeout.connect(func(): say(L["hello"], 3.5))


# ------------------------------------------------------------------ building

func _build_world() -> void:
	world = Node2D.new()
	add_child(world)
	var bg := Sprite2D.new()
	bg.texture = Game.tex(L["bg"])
	bg.centered = false
	var s := VIEW.y / bg.texture.get_height()
	bg.scale = Vector2(s, s)
	world.add_child(bg)
	world_size = Vector2(bg.texture.get_width() * s, VIEW.y)

	_add_motes()

	player = Player.new()
	player.position = Vector2(150, world_size.y * L["ground"])
	player.max_x = world_size.x - 60.0

	cam = Camera2D.new()
	cam.limit_left = 0
	cam.limit_top = 0
	cam.limit_right = int(world_size.x)
	cam.limit_bottom = int(world_size.y)
	cam.position_smoothing_enabled = true
	cam.position_smoothing_speed = 6.0
	cam.position = Vector2(player.position.x, VIEW.y / 2.0)
	world.add_child(cam)
	cam.make_current()

	for t in L["targets"]:
		var a := Animal.new()
		a.setup(t, level_id, world_size)
		a.cam = cam
		a.player = player
		world.add_child(a)
		animals.append(a)
	world.add_child(player)


func _add_motes() -> void:
	var p := CPUParticles2D.new()
	p.amount = 40
	p.lifetime = 9.0
	p.preprocess = 9.0
	p.emission_shape = CPUParticles2D.EMISSION_SHAPE_RECTANGLE
	p.emission_rect_extents = Vector2(world_size.x / 2.0, world_size.y / 2.0)
	p.position = world_size / 2.0
	p.direction = Vector2(1, -0.3)
	p.spread = 40.0
	p.gravity = Vector2(0, -4)
	p.initial_velocity_min = 6.0
	p.initial_velocity_max = 22.0
	p.scale_amount_min = 2.5
	p.scale_amount_max = 5.0
	p.color = L["mote"]
	var g := Gradient.new()
	g.offsets = PackedFloat32Array([0.0, 0.2, 0.8, 1.0])
	g.colors = PackedColorArray([Color(1, 1, 1, 0), Color(1, 1, 1, 1), Color(1, 1, 1, 1), Color(1, 1, 1, 0)])
	p.color_ramp = g
	world.add_child(p)


func _build_ui() -> void:
	ui = CanvasLayer.new()
	add_child(ui)

	viewfinder = Viewfinder.new()
	viewfinder.visible = false
	ui.add_child(viewfinder)
	viewfinder.frame = FRAME

	photolist = PhotoList.new()
	ui.add_child(photolist)
	photolist.setup(level_id)
	photolist.clue_requested.connect(func(text): say(text, 3.5))

	var top := HBoxContainer.new()
	top.add_theme_constant_override("separation", 12)
	top.position = Vector2(VIEW.x - 330, 18)
	ui.add_child(top)
	var album := Game.make_button("Album", Game.C_ORANGE, 26)
	album.pressed.connect(func(): Game.goto("album", {"page": Levels.ORDER.find(level_id), "back": "level", "level": level_id}))
	top.add_child(album)
	var home := Game.make_button("Karte", Game.C_TEAL, 26)
	home.pressed.connect(func(): Game.goto("map"))
	top.add_child(home)

	cam_button = CameraButton.new()
	cam_button.position = VIEW - Vector2(146, 146)
	cam_button.pressed.connect(func():
		if snapping:
			_set_snapping(false)
		else:
			_set_snapping(true))
	ui.add_child(cam_button)

	hint = Game.make_label("", 22, Color.WHITE, true, 7, Color(0.25, 0.18, 0.12, 0.85))
	hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hint.size = Vector2(VIEW.x, 40)
	hint.position = Vector2(0, VIEW.y - 54)
	hint.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ui.add_child(hint)

	bubble = PanelContainer.new()
	var sb := Game.card_style(Color.WHITE, 22)
	sb.content_margin_left = 20
	sb.content_margin_right = 20
	sb.content_margin_top = 10
	sb.content_margin_bottom = 12
	bubble.add_theme_stylebox_override("panel", sb)
	bubble_label = Game.make_label("", 24, Game.C_INK, true)
	bubble.add_child(bubble_label)
	bubble.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bubble.visible = false
	ui.add_child(bubble)

	flash = ColorRect.new()
	flash.color = Color(1, 1, 1, 0)
	flash.set_anchors_preset(Control.PRESET_FULL_RECT)
	flash.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ui.add_child(flash)

	reveal = Reveal.new()
	ui.add_child(reveal)
	reveal.closed.connect(_on_reveal_closed)
	_update_hint()


# ------------------------------------------------------------------ speech

func say(text: String, dur := 3.0) -> void:
	bubble_label.text = text
	bubble.reset_size()
	bubble.visible = true
	_bubble_t = dur
	Game.pop_in(bubble, 0.0, 0.6)


func _update_bubble(delta: float) -> void:
	if not bubble.visible:
		return
	_bubble_t -= delta
	if _bubble_t <= 0.0 or snapping:
		bubble.visible = false
		return
	var sp: Vector2 = player.get_global_transform_with_canvas().origin
	var p := sp + Vector2(-bubble.size.x * 0.3, -Player.HEIGHT - bubble.size.y - 24)
	p.x = clampf(p.x, 10, VIEW.x - bubble.size.x - 10)
	p.y = maxf(p.y, 150)
	bubble.position = p


# ------------------------------------------------------------------ loop

func _process(delta: float) -> void:
	_update_bubble(delta)
	if busy:
		return
	if snapping:
		var pan := Input.get_vector("left", "right", "up", "down")
		look += pan * 520.0 * delta / zoom
		if Input.is_action_pressed("zoom_in"):
			_set_zoom(zoom + 1.2 * delta)
		if Input.is_action_pressed("zoom_out"):
			_set_zoom(zoom - 1.2 * delta)
		var center := Vector2(player.position.x, VIEW.y * 0.52) + look
		center.x = clampf(center.x, VIEW.x / (2.0 * zoom), world_size.x - VIEW.x / (2.0 * zoom))
		center.y = clampf(center.y, VIEW.y / (2.0 * zoom), VIEW.y - VIEW.y / (2.0 * zoom))
		look = center - Vector2(player.position.x, VIEW.y * 0.52)
		cam.position = center
		cam.zoom = cam.zoom.lerp(Vector2(zoom, zoom), 10.0 * delta)
		# face the direction we look at
		if absf(look.x) > 40.0:
			player.facing = signf(look.x)
		var hit := _find_target()
		if hit.has("animal"):
			var a: Node2D = hit["animal"]
			var known := Game.has_photo(level_id, a.tid)
			if hit["ok"]:
				viewfinder.good = not known
				viewfinder.caption = a.info["name"] + ("" if not known else " (hast du schon)")
			else:
				viewfinder.good = false
				viewfinder.caption = "Näher ran!"
		else:
			viewfinder.good = false
			viewfinder.caption = ""
	else:
		cam.position = Vector2(player.position.x + player.facing * 90.0, VIEW.y / 2.0)
		cam.zoom = cam.zoom.lerp(Vector2.ONE, 8.0 * delta)


func _set_zoom(z: float) -> void:
	zoom = clampf(z, ZOOM_MIN, ZOOM_MAX)
	viewfinder.zoom_text = "%.1fx" % zoom
	viewfinder.queue_redraw_all()


func _unhandled_input(event: InputEvent) -> void:
	if busy:
		return
	if event.is_action_pressed("snap"):
		if snapping:
			_take_photo()
		else:
			_set_snapping(true)
		get_viewport().set_input_as_handled()
		return
	if event.is_action_pressed("back"):
		if snapping:
			_set_snapping(false)
		else:
			Game.goto("map")
		get_viewport().set_input_as_handled()
		return
	if event is InputEventMouseButton and event.pressed:
		if snapping:
			match event.button_index:
				MOUSE_BUTTON_LEFT:
					_take_photo()
				MOUSE_BUTTON_RIGHT:
					_set_snapping(false)
				MOUSE_BUTTON_WHEEL_UP:
					_set_zoom(zoom + 0.15)
				MOUSE_BUTTON_WHEEL_DOWN:
					_set_zoom(zoom - 0.15)
		else:
			if event.button_index == MOUSE_BUTTON_LEFT:
				var wp: Vector2 = world.get_global_mouse_position()
				player.target_x = clampf(wp.x, player.min_x, player.max_x)
			elif event.button_index == MOUSE_BUTTON_RIGHT:
				_set_snapping(true)
	if event is InputEventMouseMotion and snapping:
		look += event.relative * 0.9 / zoom


func _set_snapping(on: bool) -> void:
	if on == snapping:
		return
	snapping = on
	player.camera_mode = on
	cam_button.active = on
	viewfinder.visible = on
	photolist.visible = not on
	# first-person view through the camera: Lotti steps out of the picture
	player.create_tween().tween_property(player, "modulate:a", 0.0 if on else 1.0, 0.2)
	if on:
		Game.sfx("whoosh", 0.05, -6.0)
		look = Vector2(player.facing * 160.0, -40.0)
		_set_zoom(1.5)
		cam.position_smoothing_enabled = false
	else:
		cam.position_smoothing_enabled = true
		viewfinder.good = false
		viewfinder.caption = ""
	_update_hint()


func _update_hint() -> void:
	if snapping:
		hint.text = "Maus/Pfeile = schauen   ·   Klick/Leertaste = Foto   ·   Mausrad = Zoom   ·   Esc = zurück"
	else:
		hint.text = "A/D oder Klick = laufen   ·   Leertaste oder Kamera-Knopf = Kamera"


# ------------------------------------------------------------------ photos

## Finds the best animal inside the viewfinder. Returns {} or {animal, ok}.
func _find_target() -> Dictionary:
	var best := {}
	var best_score := -1.0
	for a in animals:
		if not a.photographable():
			continue
		var r: Rect2 = a.screen_rect()
		if r.size.x <= 1.0:
			continue
		var inter := r.intersection(FRAME)
		var frac := inter.get_area() / r.get_area()
		if frac < 0.6 or not FRAME.has_point(r.get_center()):
			continue
		var rel := r.size.y / FRAME.size.y
		var ok := rel >= 0.14
		var centered := 1.0 - (r.get_center() - FRAME.get_center()).length() / FRAME.size.x
		var score := rel * 2.0 + centered + (0.0 if Game.has_photo(level_id, a.tid) else 0.5) + (1.0 if ok else 0.0)
		if score > best_score:
			best_score = score
			best = {"animal": a, "ok": ok, "rect": r}
	return best


func _take_photo() -> void:
	if busy:
		return
	busy = true
	var hit := _find_target()
	Game.sfx("shutter", 0.02)
	# capture without any UI on top
	ui.visible = false
	await RenderingServer.frame_post_draw
	var img := get_viewport().get_texture().get_image()
	ui.visible = true
	var sc := Vector2(img.get_width(), img.get_height()) / get_viewport().get_visible_rect().size
	var r := Rect2i(Vector2i(FRAME.position * sc), Vector2i(FRAME.size * sc))
	var photo := img.get_region(r)
	photo.resize(560, int(560 * FRAME.size.y / FRAME.size.x), Image.INTERPOLATE_LANCZOS)
	flash.color.a = 1.0
	create_tween().tween_property(flash, "color:a", 0.0, 0.35)
	await get_tree().create_timer(0.18).timeout

	var title := "Schönes Foto!"
	var is_new := false
	var sticker := ""
	if hit.has("animal") and hit["ok"]:
		var a: Node2D = hit["animal"]
		sticker = a.tid
		is_new = Game.add_photo(level_id, a.tid, photo)
		if a.info.get("secret", false):
			title = "Geheimfoto: %s!" % a.info["name"]
		elif is_new:
			var art: String = a.info.get("a", "")
			if art == "":
				title = "Hurra, %s!" % a.info["name"]
			else:
				title = "Hurra, %s %s!" % [art, a.info["name"]]
		else:
			title = "Noch ein Foto: %s" % a.info["name"]
		photolist.refresh(a.tid if is_new else "")
		if is_new:
			player.cheer()
	elif hit.has("animal"):
		title = "Geh noch näher ran!"
	var tex := ImageTexture.create_from_image(photo)
	_set_hud(false)
	reveal.show_photo(tex, FRAME, title, sticker, is_new)


func _set_hud(on: bool) -> void:
	viewfinder.visible = on and snapping
	hint.visible = on
	cam_button.visible = on


func _on_reveal_closed() -> void:
	busy = false
	_set_hud(true)
	if not _was_done and Game.level_done(level_id):
		_was_done = true
		_set_snapping(false)
		_show_done()


func _show_done() -> void:
	busy = true
	Game.sfx("sparkle", 0.0)
	var root := Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	ui.add_child(root)
	done_panel = root
	var dim := ColorRect.new()
	dim.color = Color(0.16, 0.12, 0.08, 0.5)
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.add_child(dim)
	var lotti := TextureRect.new()
	lotti.texture = Game.sprite_tex("lotti_jump")
	lotti.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	lotti.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	lotti.size = Vector2(300, 340)
	lotti.position = Vector2(VIEW.x / 2.0 - 150, 150)
	root.add_child(lotti)
	Game.pop_in(lotti, 0.1)
	var tw := lotti.create_tween().set_loops()
	tw.tween_property(lotti, "position:y", 130.0, 0.35).set_trans(Tween.TRANS_SINE)
	tw.tween_property(lotti, "position:y", 150.0, 0.35).set_trans(Tween.TRANS_SINE)
	var title := Game.make_label("Fotoliste geschafft!", 64, Color.WHITE, true, 16, Game.C_CORAL)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	title.size = Vector2(VIEW.x, 80)
	title.position = Vector2(0, 50)
	root.add_child(title)
	Game.pop_in(title, 0.0)
	var nxt := Levels.next_level(level_id)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 20)
	root.add_child(row)
	if nxt != "":
		var b := Game.make_button("Ausflug: %s" % Levels.DATA[nxt]["name"], Game.C_GREEN, 32)
		b.pressed.connect(func(): Game.goto("ride", {"to": nxt}))
		row.add_child(b)
	else:
		var b2 := Game.make_button("Zum Fotoalbum", Game.C_GREEN, 32)
		b2.pressed.connect(func(): Game.goto("album", {"page": 0}))
		row.add_child(b2)
	var stay := Game.make_button("Weiter erkunden", Game.C_TEAL, 28)
	stay.pressed.connect(func():
		root.queue_free()
		busy = false
		if not Game.has_photo(level_id, Levels.secret_target(level_id)["id"]):
			say("Hier gibt es noch ein Geheimfoto …", 3.5))
	row.add_child(stay)
	row.reset_size()
	row.position = Vector2(VIEW.x / 2.0 - row.size.x / 2.0, VIEW.y - 150)
	Game.pop_in(row, 0.4)
	Game.confetti(root, Vector2(VIEW.x * 0.3, VIEW.y + 20))
	Game.confetti(root, Vector2(VIEW.x * 0.7, VIEW.y + 20))

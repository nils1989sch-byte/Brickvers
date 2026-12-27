extends Node
## An explorable 3D location. The world is real 3D (toon-shaded shapes, sky, light and
## shadows); Lotti and the animals are flat 2D cut-outs standing in it. Walk around,
## raise the camera (first-person view), frame an animal and snap it.

const Levels := preload("res://scripts/levels.gd")
const Player := preload("res://scripts/player.gd")
const Animal := preload("res://scripts/animal.gd")
const Builder := preload("res://scripts/world3d/builder.gd")
const T := preload("res://scripts/world3d/toon.gd")
const Viewfinder := preload("res://scripts/ui/viewfinder.gd")
const Reveal := preload("res://scripts/ui/reveal.gd")
const PhotoList := preload("res://scripts/ui/photolist.gd")
const CameraButton := preload("res://scripts/ui/camera_button.gd")

const VIEW := Vector2(1280, 720)
const FRAME := Rect2(230, 92, 820, 520)
const ZOOM_MIN := 1.0
const ZOOM_MAX := 3.5
const FOLLOW_OFFSET := Vector3(0, 4.3, 6.4)   # camera position relative to Lotti
const FOLLOW_FOV := 46.0
const SNAP_FOV := 62.0                         # field of view at zoom 1
const EYE := 0.95                              # eye height in camera mode

var args := {}
var level_id := "garden"
var L: Dictionary
var world: Node3D
var cam: Camera3D
var player: Node3D
var animals: Array = []
var bounds := Rect2()     # walkable area on the ground (x, z)
var blockers: Array = []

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
var zoom := 1.3
var yaw := 0.0     # camera mode: turning left/right (radians, 0 = looking into the scene)
var pitch := 0.0   # camera mode: looking up/down
var _bubble_t := 0.0
var _was_done := false
var _t := 0.0


func _ready() -> void:
	level_id = args.get("level", "garden")
	L = Levels.DATA[level_id]
	_was_done = Game.level_done(level_id)
	_build_world()
	_build_ui()
	get_tree().create_timer(0.6).timeout.connect(func(): say(L["hello"], 3.5))


# ------------------------------------------------------------------ building

func _build_world() -> void:
	world = Node3D.new()
	add_child(world)
	var b := Builder.new()
	b.build(level_id, world)
	blockers = b.blockers
	var bd: Array = L["bounds"]
	bounds = Rect2(bd[0], bd[1], bd[2] - bd[0], bd[3] - bd[1])

	player = Player.new()
	player.lvl = self
	var st: Array = L["start"]
	player.position = Vector3(st[0], 0, st[1])
	world.add_child(player)

	cam = Camera3D.new()
	cam.fov = FOLLOW_FOV
	cam.near = 0.1
	cam.far = 250.0
	world.add_child(cam)
	cam.global_transform = _follow_xf()
	cam.make_current()

	for t in L["targets"]:
		var a := Animal.new()
		a.lvl = self
		a.setup(t, level_id)
		a.player = player
		world.add_child(a)
		animals.append(a)
	_add_motes()


func _add_motes() -> void:
	# floating pollen / sparkles in the light
	var p := CPUParticles3D.new()
	p.amount = 60
	p.lifetime = 8.0
	p.preprocess = 8.0
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX
	p.emission_box_extents = Vector3(bounds.size.x / 2.0 + 4.0, 2.5, bounds.size.y / 2.0 + 4.0)
	p.position = Vector3(bounds.get_center().x, 2.5, bounds.get_center().y)
	p.direction = Vector3(1, 0.2, 0)
	p.spread = 60.0
	p.gravity = Vector3(0, 0.03, 0)
	p.initial_velocity_min = 0.1
	p.initial_velocity_max = 0.35
	p.scale_amount_min = 0.5
	p.scale_amount_max = 1.0
	var q := QuadMesh.new()
	q.size = Vector2(0.09, 0.09)
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	m.vertex_color_use_as_albedo = true
	m.albedo_texture = T.star_tex()
	q.material = m
	p.mesh = q
	p.color = L["mote"]
	var g := Gradient.new()
	g.offsets = PackedFloat32Array([0.0, 0.2, 0.8, 1.0])
	g.colors = PackedColorArray([Color(1, 1, 1, 0), Color(1, 1, 1, 1), Color(1, 1, 1, 1), Color(1, 1, 1, 0)])
	p.color_ramp = g
	world.add_child(p)


## Keeps a point inside the walkable area and pushes it out of blockers.
func clamp_walk(p: Vector3) -> Vector3:
	var q := Vector2(clampf(p.x, bounds.position.x, bounds.end.x), clampf(p.z, bounds.position.y, bounds.end.y))
	for bl in blockers:
		var c: Vector2 = bl[0]
		var r: Vector2 = bl[1] + Vector2(0.3, 0.3)   # Lotti's own width
		var d := (q - c) / r
		var l := d.length()
		if l < 1.0:
			if l < 0.001:
				d = Vector2(0, 1)
				l = 1.0
			q = c + d / l * r * 1.001
	return Vector3(q.x, 0, q.y)


func _follow_xf() -> Transform3D:
	var focus: Vector3 = player.position + Vector3(0, 0.7, -0.8)
	var xf := Transform3D(Basis(), player.position + FOLLOW_OFFSET)
	return xf.looking_at(focus, Vector3.UP)


func _eye() -> Vector3:
	return player.position + Vector3(0, EYE, 0)


func _snap_xf() -> Transform3D:
	var basis := Basis.from_euler(Vector3(pitch, yaw, 0))
	return Transform3D(basis, _eye())


## Turns the camera (camera mode) so it looks at a point.
func aim_at(p: Vector3) -> void:
	var d := p - _eye()
	yaw = atan2(-d.x, -d.z)
	pitch = atan2(d.y, Vector2(d.x, d.z).length())


func _build_ui() -> void:
	ui = CanvasLayer.new()
	ui.layer = 2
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
	var sp := cam.unproject_position(player.head_pos())
	var p := sp + Vector2(-bubble.size.x * 0.3, -bubble.size.y - 12)
	p.x = clampf(p.x, 10, VIEW.x - bubble.size.x - 10)
	p.y = clampf(p.y, 150, VIEW.y - 200)
	bubble.position = p


# ------------------------------------------------------------------ loop

func _process(delta: float) -> void:
	_t += delta
	_update_bubble(delta)
	for f in get_tree().get_nodes_in_group("flicker"):
		f.scale = Vector3(1.0 + sin(_t * 17.0 + f.position.z * 9.0) * 0.08, 1.0 + sin(_t * 13.0) * 0.15, 1.0)
	for w in get_tree().get_nodes_in_group("wave"):
		w.position.z = -9.2 + sin(_t * 0.9) * 0.45
		w.transparency = 0.15 + (sin(_t * 0.9) * 0.5 + 0.5) * 0.4
	if busy:
		return
	if snapping:
		var pan := Input.get_vector("left", "right", "up", "down")
		yaw -= pan.x * 1.3 * delta / zoom
		pitch = clampf(pitch - pan.y * 1.0 * delta / zoom, -1.25, 1.0)
		if Input.is_action_pressed("zoom_in"):
			_set_zoom(zoom + 1.4 * delta)
		if Input.is_action_pressed("zoom_out"):
			_set_zoom(zoom - 1.4 * delta)
		cam.global_transform = cam.global_transform.interpolate_with(_snap_xf(), minf(1.0, 18.0 * delta))
		cam.fov = lerpf(cam.fov, SNAP_FOV / zoom, minf(1.0, 12.0 * delta))
		var hit := _find_target()
		if hit.has("animal"):
			var a: Node3D = hit["animal"]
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
		cam.global_transform = cam.global_transform.interpolate_with(_follow_xf(), minf(1.0, 5.0 * delta))
		cam.fov = lerpf(cam.fov, FOLLOW_FOV, minf(1.0, 8.0 * delta))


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
				# walk to the clicked spot on the ground
				var o := cam.project_ray_origin(event.position)
				var n := cam.project_ray_normal(event.position)
				if n.y < -0.01:
					var hitp := o + n * (-o.y / n.y)
					player.walk_to(clamp_walk(hitp))
			elif event.button_index == MOUSE_BUTTON_RIGHT:
				_set_snapping(true)
	if event is InputEventMouseMotion and snapping:
		yaw -= event.relative.x * 0.0032 / zoom
		pitch = clampf(pitch - event.relative.y * 0.0032 / zoom, -1.25, 1.0)


func _set_snapping(on: bool) -> void:
	if on == snapping:
		return
	snapping = on
	player.camera_mode = on
	cam_button.active = on
	viewfinder.visible = on
	photolist.visible = not on
	# first-person view through the camera: Lotti steps out of the picture
	player.set_hidden(on)
	if on:
		Game.sfx("whoosh", 0.05, -6.0)
		match player.view:
			"front":
				yaw = PI
			"back":
				yaw = 0.0
			_:
				yaw = -PI / 2.0 * player.facing
		pitch = -0.12
		_set_zoom(1.3)
	else:
		viewfinder.good = false
		viewfinder.caption = ""
	_update_hint()


func _update_hint() -> void:
	if snapping:
		hint.text = "Maus/Pfeile = schauen   ·   Klick/Leertaste = Foto   ·   Mausrad = Zoom   ·   Esc = zurück"
	else:
		hint.text = "WASD/Pfeile oder Klick = laufen   ·   Leertaste oder Kamera-Knopf = Kamera"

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
		var ok := rel >= 0.11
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
		var a: Node3D = hit["animal"]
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

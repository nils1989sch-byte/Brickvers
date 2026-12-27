extends Node2D
## "Ausflug" minigame: the family drives to the next place. Through the car window
## birds and butterflies fly past – snap as many as you can in 40 seconds.

const Levels := preload("res://scripts/levels.gd")
const Viewfinder := preload("res://scripts/ui/viewfinder.gd")
const Twinkle := preload("res://scripts/ui/twinkle.gd")
const DrawProxy := preload("res://scripts/ui/draw_proxy.gd")

const VIEW := Vector2(1280, 720)
const DURATION := 40.0
const FRAME_SIZE := Vector2(340, 240)

var args := {}
var to_level := ""
var bg_a: Sprite2D
var bg_b: Sprite2D
var bg_w := 0.0
var scroll := 0.0
var critters: Node2D
var ui: CanvasLayer
var viewfinder: ColorRect
var window_frame: Control
var timer_label: Label
var score_label: Label
var counter_box: Control
var flash: ColorRect
var score := 0
var time_left := DURATION
var running := false
var finished := false
var _spawn_cd := 0.5
var _aim := VIEW / 2.0
var _cooldown := 0.0


func _ready() -> void:
	to_level = args.get("to", "")
	_build()
	_intro()


func _build() -> void:
	var tex: Texture2D = Game.tex("res://assets/bg/bg_ride.jpg")
	var s := VIEW.y / tex.get_height()
	bg_w = tex.get_width() * s
	bg_a = Sprite2D.new()
	bg_a.texture = tex
	bg_a.centered = false
	bg_a.scale = Vector2(s, s)
	add_child(bg_a)
	bg_b = Sprite2D.new()
	bg_b.texture = tex
	bg_b.centered = false
	bg_b.flip_h = true
	bg_b.scale = Vector2(s, s)
	add_child(bg_b)
	critters = Node2D.new()
	add_child(critters)

	ui = CanvasLayer.new()
	add_child(ui)
	viewfinder = Viewfinder.new()
	ui.add_child(viewfinder)
	viewfinder.frame = Rect2(VIEW / 2.0 - FRAME_SIZE / 2.0, FRAME_SIZE)
	viewfinder.visible = false

	# car window: thick rounded frame around the whole screen
	window_frame = DrawProxy.new()
	window_frame.set_anchors_preset(Control.PRESET_FULL_RECT)
	window_frame.draw_fn = _draw_window
	ui.add_child(window_frame)

	timer_label = Game.make_label("", 40, Color.WHITE, true, 12, Game.C_TEAL)
	timer_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	timer_label.size = Vector2(VIEW.x, 50)
	timer_label.position = Vector2(0, 26)
	ui.add_child(timer_label)
	score_label = Game.make_label("0", 46, Color.WHITE, true, 12, Game.C_CORAL)
	score_label.position = Vector2(118, 30)
	ui.add_child(score_label)
	counter_box = DrawProxy.new()
	counter_box.position = Vector2(44, 28)
	counter_box.size = Vector2(66, 60)
	counter_box.draw_fn = func(ci: CanvasItem):
		var sb := StyleBoxFlat.new()
		sb.bg_color = Color.WHITE
		sb.set_corner_radius_all(6)
		ci.draw_style_box(sb, Rect2(Vector2.ZERO, Vector2(56, 64)))
		ci.draw_rect(Rect2(Vector2(6, 6), Vector2(44, 40)), Color("9fd6e8"))
		ci.draw_circle(Vector2(28, 26), 9, Color("ffcf4d"))
	counter_box.pivot_offset = Vector2(28, 32)
	counter_box.rotation = deg_to_rad(-8)
	ui.add_child(counter_box)

	flash = ColorRect.new()
	flash.color = Color(1, 1, 1, 0)
	flash.set_anchors_preset(Control.PRESET_FULL_RECT)
	flash.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ui.add_child(flash)


func _draw_window(ci: CanvasItem) -> void:
	var sb := StyleBoxFlat.new()
	sb.draw_center = false
	sb.set_border_width_all(22)
	sb.border_color = Color("f6e7cf")
	sb.set_corner_radius_all(60)
	sb.anti_aliasing = true
	ci.draw_style_box(sb, Rect2(Vector2(-8, -8), VIEW + Vector2(16, 16)))
	var sb2 := StyleBoxFlat.new()
	sb2.draw_center = false
	sb2.set_border_width_all(4)
	sb2.border_color = Color(0.85, 0.75, 0.6, 0.8)
	sb2.set_corner_radius_all(46)
	ci.draw_style_box(sb2, Rect2(Vector2(12, 12), VIEW - Vector2(24, 24)))
	# window glare
	ci.draw_colored_polygon(PackedVector2Array([Vector2(VIEW.x - 300, 14), Vector2(VIEW.x - 230, 14), Vector2(VIEW.x - 420, 300), Vector2(VIEW.x - 490, 300)]), Color(1, 1, 1, 0.07))


func _intro() -> void:
	var box := VBoxContainer.new()
	box.alignment = BoxContainer.ALIGNMENT_CENTER
	box.add_theme_constant_override("separation", 14)
	ui.add_child(box)
	var dest: String = "zum " + Levels.DATA[to_level]["name"] if to_level != "" else "ins Blaue"
	var t := Game.make_label("Ausflug %s!" % dest, 54, Color.WHITE, true, 14, Game.C_ORANGE)
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(t)
	var t2 := Game.make_label("Knipse so viele Vögel und Schmetterlinge wie du kannst!", 28, Color.WHITE, true, 9, Color(0.25, 0.18, 0.12, 0.8))
	t2.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(t2)
	box.reset_size()
	box.size.x = VIEW.x
	box.position = Vector2(0, VIEW.y / 2.0 - box.size.y / 2.0 - 40)
	Game.pop_in(box)
	await get_tree().create_timer(2.4).timeout
	for n in ["3", "2", "1", "Los!"]:
		t.text = n
		t2.text = ""
		Game.pop_in(box, 0.0, 1.6)
		Game.sfx("pop", 0.0)
		await get_tree().create_timer(0.6).timeout
	box.queue_free()
	running = true
	viewfinder.visible = true
	Input.mouse_mode = Input.MOUSE_MODE_HIDDEN


func _exit_tree() -> void:
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE


func _process(delta: float) -> void:
	# scrolling landscape (two copies, second mirrored so the seam always matches)
	scroll += delta * (140.0 if not finished else 60.0)
	var off := fmod(scroll, bg_w * 2.0)
	bg_a.position.x = -off
	bg_b.position.x = bg_w - off
	if bg_a.position.x + bg_w < 0:
		bg_a.position.x += bg_w * 2.0
	if bg_b.position.x + bg_w < 0:
		bg_b.position.x += bg_w * 2.0
	position.y = sin(scroll * 0.05) * 1.5  # gentle road bump

	if not running:
		return
	time_left -= delta
	timer_label.text = "%d" % ceili(maxf(time_left, 0.0))
	if time_left <= 0.0:
		_finish()
		return
	_spawn_cd -= delta
	if _spawn_cd <= 0.0:
		_spawn_cd = randf_range(0.7, 1.4)
		_spawn()
	_cooldown -= delta
	var mv := Input.get_vector("left", "right", "up", "down")
	if mv.length() > 0.1:
		_aim += mv * 620.0 * delta
	_aim = _aim.clamp(FRAME_SIZE / 2.0 + Vector2(36, 36), VIEW - FRAME_SIZE / 2.0 - Vector2(36, 36))
	viewfinder.frame = Rect2(_aim - FRAME_SIZE / 2.0, FRAME_SIZE)
	var any := false
	for c in critters.get_children():
		if not c.get_meta("snapped", false) and viewfinder.frame.has_point(c.position):
			any = true
	viewfinder.good = any
	for c in critters.get_children():
		var t: float = c.get_meta("t") + delta
		c.set_meta("t", t)
		var spd: float = c.get_meta("speed")
		c.position.x -= spd * delta
		c.position.y = c.get_meta("y0") + sin(t * c.get_meta("freq")) * c.get_meta("amp")
		var s0: float = c.get_meta("s")
		var flap := absf(sin(t * c.get_meta("flap")))
		if c.get_meta("kind") == "butterfly":
			c.scale = Vector2(s0 * (1.0 - flap * 0.45), s0)
		else:
			c.scale = Vector2(s0, s0 * (1.0 - flap * 0.18))
		if c.position.x < -200:
			c.queue_free()


func _spawn() -> void:
	var kind: String = Levels.RIDE_ANIMALS[randi() % Levels.RIDE_ANIMALS.size()]
	var s := Sprite2D.new()
	s.texture = Game.sprite_tex(kind)
	var h := randf_range(60.0, 100.0)
	if kind == "heron":
		h = randf_range(90.0, 120.0)
	var sc := h / (s.texture.get_height() - 56.0)
	s.position = Vector2(VIEW.x + 140, randf_range(110, 430))
	s.set_meta("s", sc)
	s.scale = Vector2(sc, sc)
	s.set_meta("kind", kind)
	s.set_meta("t", randf() * 10.0)
	s.set_meta("y0", s.position.y)
	s.set_meta("speed", randf_range(150, 330) + (0.0 if kind != "kingfisher" else 120.0))
	s.set_meta("freq", randf_range(1.0, 2.5))
	s.set_meta("amp", randf_range(10, 50))
	s.set_meta("flap", 13.0 if kind == "butterfly" else randf_range(4.0, 7.0))
	critters.add_child(s)


func _input(event: InputEvent) -> void:
	if event is InputEventMouseMotion and running:
		_aim = event.position
	if not running or finished:
		return
	var shoot: bool = event.is_action_pressed("snap") or (event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT)
	if shoot and _cooldown <= 0.0:
		_cooldown = 0.25
		_snap()


func _snap() -> void:
	Game.sfx("shutter", 0.05, -2.0)
	var f: Rect2 = viewfinder.frame
	flash.color.a = 0.0
	var tw := create_tween()
	tw.tween_property(flash, "color:a", 0.55, 0.04)
	tw.tween_property(flash, "color:a", 0.0, 0.22)
	var got := 0
	for c in critters.get_children():
		if c.get_meta("snapped", false):
			continue
		if f.has_point(c.position):
			c.set_meta("snapped", true)
			got += 1
			c.modulate = Color(1.15, 1.15, 1.15)
			for i in 4:
				var tk := Twinkle.new()
				tk.position = c.position + Vector2(randf_range(-40, 40), randf_range(-40, 40))
				tk.size = randf_range(12, 20)
				add_child(tk)
			_fly_photo(c.position)
	if got > 0:
		score += got
		score_label.text = str(score)
		Game.sfx("sparkle", 0.1, -4.0)
		score_label.pivot_offset = score_label.size / 2.0
		score_label.scale = Vector2(1.6, 1.6)
		score_label.create_tween().tween_property(score_label, "scale", Vector2.ONE, 0.35).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


func _fly_photo(from: Vector2) -> void:
	var card := ColorRect.new()
	card.color = Color.WHITE
	card.size = Vector2(70, 80)
	card.position = from - card.size / 2.0
	card.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ui.add_child(card)
	var inner := ColorRect.new()
	inner.color = Color("9fd6e8")
	inner.position = Vector2(6, 6)
	inner.size = Vector2(58, 52)
	card.add_child(inner)
	var tw := card.create_tween().set_parallel()
	tw.tween_property(card, "position", counter_box.position, 0.5).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
	tw.tween_property(card, "rotation", deg_to_rad(-200), 0.5)
	tw.tween_property(card, "scale", Vector2(0.4, 0.4), 0.5)
	tw.chain().tween_callback(card.queue_free)


func _finish() -> void:
	running = false
	finished = true
	viewfinder.visible = false
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	timer_label.text = ""
	var best_before: int = Game.data.get("ride_best", 0)
	if score > best_before:
		Game.data["ride_best"] = score
		Game.save_game()
	var stars := Game.ride_stars(score)
	var root := Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	ui.add_child(root)
	var dim := ColorRect.new()
	dim.color = Color(0.16, 0.12, 0.08, 0.35)
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.add_child(dim)
	var panel := PanelContainer.new()
	panel.add_theme_stylebox_override("panel", Game.card_style(Game.C_CREAM, 30))
	root.add_child(panel)
	var v := VBoxContainer.new()
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	v.add_theme_constant_override("separation", 10)
	panel.add_child(v)
	var t := Game.make_label("Angekommen!", 52, Game.C_CORAL, true)
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(t)
	var t2 := Game.make_label("Du hast %d Tiere geknipst!" % score, 32, Game.C_INK, true)
	t2.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(t2)
	var star_row := DrawProxy.new()
	star_row.custom_minimum_size = Vector2(360, 100)
	star_row.draw_fn = func(ci: CanvasItem):
		for i in 3:
			_draw_star(ci, Vector2((ci as Control).size.x / 2.0 + (i - 1) * 110, 50), 42.0 if i != 1 else 50.0, i < stars)
	v.add_child(star_row)
	if score > best_before and best_before > 0:
		var nb := Game.make_label("Neuer Rekord!", 26, Game.C_GREEN, true)
		nb.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		v.add_child(nb)
	var btn := Game.make_button("Weiter", Game.C_GREEN, 32)
	btn.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	btn.pressed.connect(func():
		if to_level != "":
			Game.goto("level", {"level": to_level})
		else:
			Game.goto("map"))
	v.add_child(btn)
	panel.custom_minimum_size = Vector2(560, 0)
	panel.reset_size()
	panel.position = VIEW / 2.0 - panel.size / 2.0
	Game.pop_in(panel)
	Game.sfx("chime", 0.0)
	if stars > 0:
		Game.confetti(root, Vector2(VIEW.x / 2.0, VIEW.y + 20), 60 + stars * 30)


func _draw_star(ci: CanvasItem, c: Vector2, r: float, filled: bool) -> void:
	var pts := PackedVector2Array()
	for i in 10:
		var a := -PI / 2.0 + i * PI / 5.0
		var rr := r if i % 2 == 0 else r * 0.48
		pts.append(c + Vector2(cos(a), sin(a)) * rr)
	ci.draw_colored_polygon(pts, Game.C_YELLOW if filled else Color(0.85, 0.8, 0.72))
	pts.append(pts[0])
	ci.draw_polyline(pts, Color(0.85, 0.6, 0.1) if filled else Color(0.75, 0.7, 0.62), 4.0, true)

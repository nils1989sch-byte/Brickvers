extends Node
## Global game state (autoload "Game"): save data, screen switching, theme, sounds
## and a few UI helpers shared by every screen.

const Levels := preload("res://scripts/levels.gd")
const SAVE_PATH := "user://save.json"
const PHOTO_DIR := "user://photos"

const SCREENS := {
	"title": "res://scripts/title.gd",
	"map": "res://scripts/map.gd",
	"level": "res://scripts/level.gd",
	"ride": "res://scripts/ride.gd",
	"album": "res://scripts/album.gd",
}

# Palette (warm storybook colours)
const C_GREEN := Color("63bf5f")
const C_ORANGE := Color("f28c4b")
const C_TEAL := Color("3fa9a3")
const C_CORAL := Color("ef6f5e")
const C_YELLOW := Color("ffcf4d")
const C_CREAM := Color("fff6e3")
const C_INK := Color("4f3b30")

var font_main: Font
var font_bold: Font
var theme: Theme
var sticker_shader: Shader

var data := {"photos": {}, "ride_best": 0}
var current: Node = null

var _music: AudioStreamPlayer
var _sfx: Array[AudioStreamPlayer] = []
var _sfx_next := 0
var _sounds := {}
var _photo_cache := {}
var _tex_cache := {}
var _fade: ColorRect
var _busy := false


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_setup_input()
	font_main = load("res://assets/fonts/Fredoka-SemiBold.woff2")
	font_bold = load("res://assets/fonts/Fredoka-Bold.woff2")
	theme = _make_theme()
	get_tree().root.theme = theme
	# CanvasLayers break theme inheritance, so also merge into the engine default theme
	ThemeDB.get_default_theme().merge_with(theme)
	ThemeDB.get_default_theme().default_font = font_main
	ThemeDB.get_default_theme().default_font_size = 26
	sticker_shader = load("res://assets/shaders/sticker.gdshader")
	for n in ["shutter", "pop", "chime", "boop", "step", "sparkle", "whoosh"]:
		_sounds[n] = load("res://assets/audio/%s.wav" % n)
	for i in 8:
		var p := AudioStreamPlayer.new()
		add_child(p)
		_sfx.append(p)
	_music = AudioStreamPlayer.new()
	var m: AudioStreamWAV = load("res://assets/audio/music.wav")
	m.loop_mode = AudioStreamWAV.LOOP_FORWARD
	m.loop_begin = 0
	m.loop_end = int(m.get_length() * m.mix_rate)
	_music.stream = m
	_music.volume_db = -9.0
	add_child(_music)
	_music.play()
	var layer := CanvasLayer.new()
	layer.layer = 100
	add_child(layer)
	_fade = ColorRect.new()
	_fade.color = Color(C_CREAM, 0.0)
	_fade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_fade.set_anchors_preset(Control.PRESET_FULL_RECT)
	layer.add_child(_fade)
	load_game()


# ---------------------------------------------------------------- screens

func goto(screen: String, args := {}) -> void:
	if _busy:
		return
	_busy = true
	if current != null:
		var tw := create_tween()
		tw.tween_property(_fade, "color:a", 1.0, 0.22)
		await tw.finished
		current.queue_free()
		current = null
	var node: Node = load(SCREENS[screen]).new()
	node.set("args", args)
	get_tree().root.add_child.call_deferred(node)
	current = node
	await node.ready
	var tw2 := create_tween()
	tw2.tween_property(_fade, "color:a", 0.0, 0.3)
	_busy = false


# ---------------------------------------------------------------- input

func _setup_input() -> void:
	_add_keys("left", [KEY_A, KEY_LEFT])
	_add_keys("right", [KEY_D, KEY_RIGHT])
	_add_keys("up", [KEY_W, KEY_UP])
	_add_keys("down", [KEY_S, KEY_DOWN])
	_add_keys("snap", [KEY_SPACE, KEY_ENTER, KEY_E])
	_add_keys("back", [KEY_ESCAPE, KEY_Q])
	_add_keys("zoom_in", [KEY_EQUAL, KEY_KP_ADD, KEY_R])
	_add_keys("zoom_out", [KEY_MINUS, KEY_KP_SUBTRACT, KEY_F])
	_add_joy_button("snap", JOY_BUTTON_A)
	_add_joy_button("back", JOY_BUTTON_B)
	_add_joy_button("zoom_in", JOY_BUTTON_RIGHT_SHOULDER)
	_add_joy_button("zoom_out", JOY_BUTTON_LEFT_SHOULDER)
	_add_joy_axis("left", JOY_AXIS_LEFT_X, -1.0)
	_add_joy_axis("right", JOY_AXIS_LEFT_X, 1.0)
	_add_joy_axis("up", JOY_AXIS_LEFT_Y, -1.0)
	_add_joy_axis("down", JOY_AXIS_LEFT_Y, 1.0)


func _ensure(action: String) -> void:
	if not InputMap.has_action(action):
		InputMap.add_action(action, 0.3)


func _add_keys(action: String, keys: Array) -> void:
	_ensure(action)
	for k in keys:
		var ev := InputEventKey.new()
		ev.physical_keycode = k
		InputMap.action_add_event(action, ev)


func _add_joy_button(action: String, b: JoyButton) -> void:
	_ensure(action)
	var ev := InputEventJoypadButton.new()
	ev.button_index = b
	InputMap.action_add_event(action, ev)


func _add_joy_axis(action: String, axis: JoyAxis, dir: float) -> void:
	_ensure(action)
	var ev := InputEventJoypadMotion.new()
	ev.axis = axis
	ev.axis_value = dir
	InputMap.action_add_event(action, ev)


# ---------------------------------------------------------------- save data

func load_game() -> void:
	if not FileAccess.file_exists(SAVE_PATH):
		return
	var txt := FileAccess.get_file_as_string(SAVE_PATH)
	var parsed = JSON.parse_string(txt)
	if typeof(parsed) == TYPE_DICTIONARY:
		data.merge(parsed, true)


func save_game() -> void:
	var f := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify(data))


func reset_game() -> void:
	data = {"photos": {}, "ride_best": 0}
	_photo_cache.clear()
	var d := DirAccess.open(PHOTO_DIR)
	if d:
		for f in d.get_files():
			d.remove(f)
	save_game()


func has_photo(level_id: String, tid: String) -> bool:
	return data["photos"].get(level_id, {}).has(tid)


## Stores a photo. Returns true when this animal was photographed for the first time.
func add_photo(level_id: String, tid: String, img: Image) -> bool:
	var is_new := not has_photo(level_id, tid)
	if not data["photos"].has(level_id):
		data["photos"][level_id] = {}
	data["photos"][level_id][tid] = true
	DirAccess.make_dir_recursive_absolute(PHOTO_DIR)
	img.save_png("%s/%s_%s.png" % [PHOTO_DIR, level_id, tid])
	_photo_cache["%s_%s" % [level_id, tid]] = ImageTexture.create_from_image(img)
	save_game()
	return is_new


func photo_texture(level_id: String, tid: String) -> Texture2D:
	var key := "%s_%s" % [level_id, tid]
	if _photo_cache.has(key):
		return _photo_cache[key]
	var path := "%s/%s.png" % [PHOTO_DIR, key]
	if not FileAccess.file_exists(path):
		return null
	var img := Image.load_from_file(path)
	if img == null:
		return null
	var tex := ImageTexture.create_from_image(img)
	_photo_cache[key] = tex
	return tex


func found_count(level_id: String) -> int:
	var n := 0
	for t in Levels.list_targets(level_id):
		if has_photo(level_id, t["id"]):
			n += 1
	return n


func level_done(level_id: String) -> bool:
	return found_count(level_id) >= Levels.list_targets(level_id).size()


func level_unlocked(level_id: String) -> bool:
	var i := Levels.ORDER.find(level_id)
	return i <= 0 or level_done(Levels.ORDER[i - 1])


func ride_unlocked() -> bool:
	return level_done(Levels.ORDER[0])


func ride_stars(score: int) -> int:
	if score >= 14:
		return 3
	if score >= 9:
		return 2
	if score >= 4:
		return 1
	return 0


# ---------------------------------------------------------------- audio

func sfx(sound: String, pitch_jitter := 0.06, volume_db := 0.0) -> void:
	if not _sounds.has(sound):
		return
	var p := _sfx[_sfx_next]
	_sfx_next = (_sfx_next + 1) % _sfx.size()
	p.stream = _sounds[sound]
	p.pitch_scale = 1.0 + randf_range(-pitch_jitter, pitch_jitter)
	p.volume_db = volume_db
	p.play()


# ---------------------------------------------------------------- textures

func tex(path: String) -> Texture2D:
	if not _tex_cache.has(path):
		_tex_cache[path] = load(path)
	return _tex_cache[path]


func sprite_tex(id: String) -> Texture2D:
	return tex("res://assets/sprites/%s.png" % id)


func sticker_material(silhouette := false, width := 14.0) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = sticker_shader
	m.set_shader_parameter("silhouette", 1.0 if silhouette else 0.0)
	m.set_shader_parameter("width", width)
	return m


# ---------------------------------------------------------------- UI helpers

func _make_theme() -> Theme:
	var t := Theme.new()
	t.default_font = font_main
	t.default_font_size = 26
	t.set_font("font", "Button", font_bold)
	t.set_font_size("font_size", "Button", 30)
	for state in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
		t.set_color(state, "Button", Color.WHITE)
	t.set_color("font_disabled_color", "Button", Color(1, 1, 1, 0.7))
	_apply_button_styles(t, "Button", C_GREEN)
	t.set_color("font_color", "Label", C_INK)
	return t


func _apply_button_styles(t: Theme, type: String, c: Color) -> void:
	t.set_stylebox("normal", type, pill(c))
	t.set_stylebox("hover", type, pill(c.lightened(0.12)))
	t.set_stylebox("pressed", type, pill(c.darkened(0.1), true))
	t.set_stylebox("focus", type, StyleBoxEmpty.new())
	t.set_stylebox("disabled", type, pill(Color("b9b2a8")))


func pill(c: Color, pressed := false) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = c
	s.set_corner_radius_all(40)
	s.content_margin_left = 30
	s.content_margin_right = 30
	s.content_margin_top = 10 if not pressed else 14
	s.content_margin_bottom = 14 if not pressed else 10
	s.border_width_bottom = 2 if pressed else 6
	s.border_color = c.darkened(0.25)
	s.shadow_color = Color(0.25, 0.15, 0.05, 0.18)
	s.shadow_size = 6
	s.shadow_offset = Vector2(0, 4)
	s.anti_aliasing = true
	return s


func card_style(bg := C_CREAM, radius := 22, shadow := true) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.set_corner_radius_all(radius)
	s.set_content_margin_all(14)
	if shadow:
		s.shadow_color = Color(0.25, 0.15, 0.05, 0.22)
		s.shadow_size = 10
		s.shadow_offset = Vector2(0, 6)
	return s


func make_button(text: String, color := C_GREEN, size := 30) -> Button:
	var b := Button.new()
	b.text = text
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_font_size_override("font_size", size)
	if color != C_GREEN:
		b.add_theme_stylebox_override("normal", pill(color))
		b.add_theme_stylebox_override("hover", pill(color.lightened(0.12)))
		b.add_theme_stylebox_override("pressed", pill(color.darkened(0.1), true))
	b.mouse_entered.connect(func(): _wiggle(b))
	b.pressed.connect(func(): sfx("pop"))
	return b


func _wiggle(c: Control) -> void:
	c.pivot_offset = c.size / 2.0
	var tw := c.create_tween()
	tw.tween_property(c, "scale", Vector2(1.07, 1.07), 0.08)
	tw.tween_property(c, "scale", Vector2.ONE, 0.18).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


func make_label(text: String, size := 26, color := C_INK, bold := false, outline := 0, outline_color := Color.WHITE) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	if bold:
		l.add_theme_font_override("font", font_bold)
	if outline > 0:
		l.add_theme_constant_override("outline_size", outline)
		l.add_theme_color_override("font_outline_color", outline_color)
	return l


func pop_in(c: CanvasItem, delay := 0.0, from := 0.3) -> void:
	if c is Control:
		c.pivot_offset = c.size / 2.0
	c.scale = Vector2(from, from)
	c.modulate.a = 0.0
	var tw := c.create_tween()
	tw.tween_interval(delay)
	tw.tween_property(c, "modulate:a", 1.0, 0.12)
	tw.parallel().tween_property(c, "scale", Vector2.ONE, 0.45).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


func confetti(parent: Node, pos: Vector2, amount := 90) -> void:
	var p := CPUParticles2D.new()
	p.position = pos
	p.amount = amount
	p.one_shot = true
	p.explosiveness = 0.92
	p.lifetime = 2.2
	p.direction = Vector2(0, -1)
	p.spread = 70.0
	p.initial_velocity_min = 380.0
	p.initial_velocity_max = 720.0
	p.gravity = Vector2(0, 900)
	p.damping_min = 40.0
	p.damping_max = 90.0
	p.angular_velocity_min = -400.0
	p.angular_velocity_max = 400.0
	p.scale_amount_min = 7.0
	p.scale_amount_max = 12.0
	var g := Gradient.new()
	g.interpolation_mode = Gradient.GRADIENT_INTERPOLATE_CONSTANT
	g.offsets = PackedFloat32Array([0.0, 0.2, 0.4, 0.6, 0.8])
	g.colors = PackedColorArray([C_CORAL, C_YELLOW, C_GREEN, C_TEAL, Color("b48ce8")])
	p.color_initial_ramp = g
	parent.add_child(p)
	p.emitting = true
	get_tree().create_timer(3.0).timeout.connect(p.queue_free)

extends Node2D
## Lotti the red panda: walks left/right along the path, raises her camera,
## bounces when happy.

const SPEED := 270.0
const HEIGHT := 190.0

var tex_walk: Array[Texture2D] = []
var tex_idle: Texture2D
var tex_cam: Texture2D
var sprite: Sprite2D
var min_x := 60.0
var max_x := 2800.0
var target_x := NAN
var camera_mode := false
var facing := 1.0
var vel := 0.0
var _t := 0.0
var _frame_t := 0.0
var _frame := 0
var _happy := 0.0


func _ready() -> void:
	tex_walk = [Game.sprite_tex("lotti_walk1"), Game.sprite_tex("lotti_walk2")]
	tex_idle = Game.sprite_tex("lotti_idle")
	tex_cam = Game.sprite_tex("lotti_camera")
	sprite = Sprite2D.new()
	sprite.texture = tex_idle
	sprite.centered = true
	var s := HEIGHT / tex_idle.get_height()
	sprite.scale = Vector2(s, s)
	sprite.offset = Vector2(0, -tex_idle.get_height() / 2.0)
	add_child(sprite)


func _process(delta: float) -> void:
	_t += delta
	var input := 0.0
	if not camera_mode:
		input = Input.get_axis("left", "right")
	if absf(input) > 0.1:
		target_x = NAN
	elif not is_nan(target_x) and not camera_mode:
		var d := target_x - position.x
		if absf(d) < 8.0:
			target_x = NAN
		else:
			input = signf(d)
	vel = move_toward(vel, input * SPEED, SPEED * 6.0 * delta)
	position.x = clampf(position.x + vel * delta, min_x, max_x)
	if absf(vel) > 5.0:
		facing = signf(vel)
	sprite.flip_h = facing < 0.0

	var base := HEIGHT / tex_idle.get_height()
	if camera_mode:
		sprite.texture = tex_cam
		sprite.position.y = 0.0
		sprite.scale = Vector2(base, base)
	elif absf(vel) > 20.0:
		_frame_t += delta * absf(vel) / SPEED
		if _frame_t > 0.17:
			_frame_t = 0.0
			_frame = (_frame + 1) % 2
			if _frame == 0:
				Game.sfx("step", 0.15, -14.0)
		sprite.texture = tex_walk[_frame]
		sprite.position.y = -absf(sin(_t * 11.0)) * 7.0
		sprite.scale = Vector2(base, base)
		sprite.rotation = sin(_t * 11.0) * 0.03
	else:
		sprite.texture = tex_idle
		sprite.rotation = lerpf(sprite.rotation, 0.0, 10.0 * delta)
		var breathe := sin(_t * 2.4) * 0.012
		sprite.scale = Vector2(base * (1.0 - breathe), base * (1.0 + breathe))
		sprite.position.y = 0.0
	if _happy > 0.0:
		_happy -= delta
		sprite.position.y -= absf(sin(_happy * 14.0)) * 26.0 * (_happy / 0.9)
	queue_redraw()


func cheer() -> void:
	_happy = 0.9


func _draw() -> void:
	# soft contact shadow
	var w := 62.0 - absf(sprite.position.y) * 0.6
	var pts := PackedVector2Array()
	for i in 24:
		var a := TAU * i / 24.0
		pts.append(Vector2(cos(a) * w, sin(a) * w * 0.22 + 2.0))
	draw_colored_polygon(pts, Color(0.2, 0.12, 0.05, 0.18))

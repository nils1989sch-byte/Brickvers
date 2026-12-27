extends Node2D
## Lotti in the 2.5D world: walks freely over the ground (left/right/up/down),
## gets smaller further back, shows side, front and back views, raises her camera.

const SPEED := 300.0
const HEIGHT := 200.0   # on-screen height at the very front of the scene

var lvl: Node            # the level (gives depth_scale, walk area, blockers)
var tex_walk: Array[Texture2D] = []
var tex_idle: Texture2D
var tex_cam: Texture2D
var tex_front: Texture2D
var tex_back: Texture2D
var sprite: Sprite2D
var target := Vector2(NAN, NAN)
var camera_mode := false
var facing := 1.0          # -1 left, 1 right (side view)
var view := "side"         # side / front / back
var vel := Vector2.ZERO
var _t := 0.0
var _frame_t := 0.0
var _frame := 0
var _happy := 0.0


func _ready() -> void:
	tex_walk = [Game.sprite_tex("lotti_walk1"), Game.sprite_tex("lotti_walk2")]
	tex_idle = Game.sprite_tex("lotti_idle")
	tex_cam = Game.sprite_tex("lotti_camera")
	tex_front = Game.sprite_tex("lotti_front")
	tex_back = Game.sprite_tex("lotti_back")
	sprite = Sprite2D.new()
	sprite.texture = tex_idle
	add_child(sprite)


func _base_scale(tex: Texture2D) -> float:
	return HEIGHT * lvl.depth_scale(position.y) / tex.get_height()


func _process(delta: float) -> void:
	_t += delta
	var input := Vector2.ZERO
	if not camera_mode:
		input = Input.get_vector("left", "right", "up", "down")
		if input.length() > 0.1:
			target = Vector2(NAN, NAN)
		elif not is_nan(target.x):
			var d := target - position
			if d.length() < 10.0:
				target = Vector2(NAN, NAN)
			else:
				input = d.normalized()
	var ds: float = lvl.depth_scale(position.y)
	var want := input * SPEED * Vector2(1.0, 0.72) * (0.55 + 0.45 * ds)
	vel = vel.move_toward(want, SPEED * 7.0 * delta)
	var np := position + vel * delta
	np = lvl.resolve_walk(np)
	if np.distance_to(position + vel * delta) > 2.0 and not is_nan(target.x):
		# bumped into something while walking to a click: give up
		if vel.length() < 30.0:
			target = Vector2(NAN, NAN)
	position = np

	var moving := vel.length() > 25.0
	if moving:
		if absf(vel.x) > absf(vel.y) * 0.8:
			view = "side"
			facing = signf(vel.x)
		elif vel.y > 0.0:
			view = "front"
		else:
			view = "back"

	var tex: Texture2D = tex_idle
	var bob := 0.0
	var rot := 0.0
	var flip := facing < 0.0
	if camera_mode:
		tex = tex_cam
	elif moving:
		_frame_t += delta * vel.length() / SPEED
		if _frame_t > 0.17:
			_frame_t = 0.0
			_frame = (_frame + 1) % 2
			if _frame == 0:
				Game.sfx("step", 0.15, -14.0)
		bob = absf(sin(_t * 11.0)) * 7.0
		rot = sin(_t * 11.0) * 0.04
		match view:
			"side":
				tex = tex_walk[_frame]
			"front":
				tex = tex_front
				flip = _frame == 1
			"back":
				tex = tex_back
				flip = _frame == 1
	else:
		match view:
			"front":
				tex = tex_front
				flip = false
			"back":
				tex = tex_back
				flip = false
			_:
				tex = tex_idle
	sprite.texture = tex
	sprite.flip_h = flip
	var s := _base_scale(tex)
	if not moving and not camera_mode:
		var breathe := sin(_t * 2.4) * 0.012
		sprite.scale = Vector2(s * (1.0 - breathe), s * (1.0 + breathe))
	else:
		sprite.scale = Vector2(s, s)
	sprite.offset = Vector2(0, -tex.get_height() / 2.0)
	sprite.rotation = lerpf(sprite.rotation, rot, 12.0 * delta)
	sprite.position.y = -bob * ds
	if _happy > 0.0:
		_happy -= delta
		sprite.position.y -= absf(sin(_happy * 14.0)) * 30.0 * ds * (_happy / 0.9)
	queue_redraw()


func cheer() -> void:
	_happy = 0.9


func height_now() -> float:
	return HEIGHT * lvl.depth_scale(position.y)


func _draw() -> void:
	var ds: float = lvl.depth_scale(position.y)
	var w := (62.0 - absf(sprite.position.y) * 0.5) * ds
	var pts := PackedVector2Array()
	for i in 24:
		var a := TAU * i / 24.0
		pts.append(Vector2(cos(a) * w, sin(a) * w * 0.3 + 2.0))
	draw_colored_polygon(pts, Color(0.2, 0.12, 0.05, 0.2))

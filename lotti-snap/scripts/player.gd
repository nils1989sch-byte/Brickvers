extends Node3D
## Lotti: a flat 2D cut-out walking through the 3D world. She always faces the camera
## (billboard) and switches between side, front and back drawings while walking.

const T := preload("res://scripts/world3d/toon.gd")

const SPEED := 4.0     # meters per second
const HEIGHT := 1.3    # meters

var lvl: Node
var tex_walk: Array[Texture2D] = []
var tex_idle: Texture2D
var tex_cam: Texture2D
var tex_front: Texture2D
var tex_back: Texture2D
var sprite: Sprite3D
var shadow: MeshInstance3D
var has_target := false
var target := Vector3.ZERO
var camera_mode := false
var facing := 1.0          # -1 left, 1 right
var view := "side"         # side / front / back
var vel := Vector3.ZERO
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
	sprite = T.billboard(tex_idle)
	add_child(sprite)
	shadow = T.blob(0.42)
	add_child(shadow)


func walk_to(p: Vector3) -> void:
	target = p
	has_target = true


func _process(delta: float) -> void:
	_t += delta
	var input := Vector3.ZERO
	if not camera_mode:
		var v := Input.get_vector("left", "right", "up", "down")
		input = Vector3(v.x, 0, v.y)
		if input.length() > 0.1:
			has_target = false
		elif has_target:
			var d := target - position
			d.y = 0
			if d.length() < 0.15:
				has_target = false
			else:
				input = d.normalized()
	vel = vel.move_toward(input * SPEED, SPEED * 7.0 * delta)
	var want := position + vel * delta
	var np: Vector3 = lvl.clamp_walk(want)
	# walking into something on the way to a click: give up
	if has_target and np.distance_to(position) < SPEED * delta * 0.2 and vel.length() > 1.0:
		has_target = false
	position = np

	var moving := vel.length() > 0.4
	if moving:
		if absf(vel.x) > absf(vel.z) * 0.8:
			view = "side"
			facing = signf(vel.x)
		elif vel.z > 0.0:
			view = "front"
		else:
			view = "back"

	var tex: Texture2D = tex_idle
	var bob := 0.0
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
		bob = absf(sin(_t * 11.0)) * 0.06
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
	sprite.texture = tex
	sprite.flip_h = flip
	sprite.pixel_size = HEIGHT / tex.get_height()
	# feet on the node origin
	sprite.offset = Vector2(0, tex.get_height() / 2.0)
	var sq := Vector3.ONE
	if moving:
		var s := sin(_t * 22.0) * 0.03
		sq = Vector3(1.0 + s, 1.0 - s, 1.0)
	elif not camera_mode:
		var breathe := sin(_t * 2.4) * 0.012
		sq = Vector3(1.0 - breathe, 1.0 + breathe, 1.0)
	sprite.scale = sq
	sprite.position.y = bob
	if _happy > 0.0:
		_happy -= delta
		sprite.position.y += absf(sin(_happy * 14.0)) * 0.3 * (_happy / 0.9)
	shadow.scale = Vector3.ONE * (1.0 - sprite.position.y * 0.8)


func cheer() -> void:
	_happy = 0.9


func head_pos() -> Vector3:
	return global_position + Vector3(0, HEIGHT + 0.15, 0)


## In camera mode we look through Lotti's eyes, so she steps out of the picture.
func set_hidden(on: bool) -> void:
	create_tween().tween_property(sprite, "modulate:a", 0.0 if on else 1.0, 0.2)
	shadow.visible = not on

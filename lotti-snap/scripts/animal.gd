extends Node3D
## One photographable animal or object: a flat 2D cut-out standing in the 3D world.

const T := preload("res://scripts/world3d/toon.gd")

var info: Dictionary
var level_id := ""
var tid := ""
var move := "still"
var base := Vector3.ZERO
var alt := 0.0
var h := 0.5
var lvl: Node
var player: Node3D
var sprite: Sprite3D
var shadow: MeshInstance3D
var visible_amount := 1.0   # 0 = hidden (peek/flyby), 1 = fully visible
var _t := 0.0
var _react_cd := 0.0
var _react := 0.0
var _twinkle_cd := 2.0
var _fly_x := -99999.0
var _fly_cd := 6.0
var _lift := 0.0


func setup(t: Dictionary, lvl_id: String) -> void:
	info = t
	tid = t["id"]
	level_id = lvl_id
	move = t.get("move", "still")
	alt = t.get("alt", 0.0)
	h = t["h"]
	base = Vector3(t["x"], 0, t["z"])
	position = base
	_t = randf() * 100.0
	var tex := Game.sprite_tex(tid)
	sprite = T.billboard(tex)
	# sprites carry a 28px transparent margin: put the visible feet on the origin
	sprite.pixel_size = h / (tex.get_height() - 56.0)
	sprite.offset = Vector2(0, tex.get_height() / 2.0 - 28.0)
	add_child(sprite)
	shadow = T.blob(h * 0.45)
	add_child(shadow)
	if move == "peek" or move == "flyby":
		visible_amount = 0.0
		sprite.modulate.a = 0.0


## Middle of the visible animal in world space.
func center() -> Vector3:
	return global_position + Vector3(0, _lift + h * 0.5 * sprite.scale.y, 0)


## Rectangle of the visible animal on screen.
func screen_rect() -> Rect2:
	var cam: Camera3D = get_viewport().get_camera_3d()
	var c := center()
	if cam.is_position_behind(c):
		return Rect2()
	var right := cam.global_basis.x
	var up := cam.global_basis.y
	var aspect := float(sprite.texture.get_width() - 56) / float(sprite.texture.get_height() - 56)
	var hw := h * aspect * 0.5 * sprite.scale.x
	var hh := h * 0.5 * sprite.scale.y
	var r := Rect2(cam.unproject_position(c), Vector2.ZERO)
	for sx in [-1.0, 1.0]:
		for sy in [-1.0, 1.0]:
			r = r.expand(cam.unproject_position(c + right * hw * sx + up * hh * sy))
	return r


func photographable() -> bool:
	return visible_amount > 0.55


func _process(delta: float) -> void:
	_t += delta
	var sx := 1.0
	var sy := 1.0
	var p := base
	var lift := alt
	match move:
		"crawl", "crawl_small":
			var amp := 0.7 if move == "crawl" else 0.08
			var spd := 0.22 if move == "crawl" else 0.5
			p.x += sin(_t * spd) * amp
			sprite.flip_h = cos(_t * spd) > 0.0
			sy *= 1.0 + sin(_t * 6.0) * 0.03
			sx *= 1.0 - sin(_t * 6.0) * 0.03
		"flutter":
			p += Vector3(sin(_t * 0.8) * 1.1, 0, sin(_t * 0.5) * 0.6)
			lift += sin(_t * 1.9) * 0.3
			sx *= 1.0 - absf(sin(_t * 13.0)) * 0.45
		"hover":
			p += Vector3(sin(_t * 0.6) * 0.5, 0, cos(_t * 0.6) * 0.7)
			lift += sin(_t * 2.3) * 0.12
			sy *= 1.0 - absf(sin(_t * 16.0)) * 0.18
			sprite.flip_h = cos(_t * 0.6) > 0.0
		"glide":
			p += Vector3(cos(_t * 0.4) * 5.5, 0, sin(_t * 0.4) * 2.5)
			sprite.flip_h = -sin(_t * 0.4) > 0.0
			lift += sin(_t * 1.1) * 0.4
			sy *= 1.0 - absf(sin(_t * 4.0)) * 0.15
		"hop":
			var cyc := fmod(_t, 3.2)
			if cyc < 0.55:
				lift += sin(cyc / 0.55 * PI) * 0.35
				sy *= 1.08
				sx *= 0.94
			elif cyc < 0.7:
				sy *= 0.88
				sx *= 1.1
			p.x += sin(floor(_t / 3.2) * 1.7) * 0.3
		"patrol":
			p.x += sin(_t * 0.35) * 2.2
			p.z += sin(_t * 0.2) * 0.6
			sprite.flip_h = cos(_t * 0.35) > 0.0
			lift += absf(sin(_t * 7.0)) * 0.03
		"blink":
			if fmod(_t, 4.0) < 0.18:
				sy *= 0.9
			sx *= 1.0 + sin(_t * 0.8) * 0.02
		"bob":
			sy *= 1.0 + sin(_t * 2.5) * 0.025
		"wobble":
			sx *= 1.0 + sin(_t * 1.6) * 0.04
			sy *= 1.0 - sin(_t * 1.6) * 0.03
		"scuttle":
			p.x += sin(_t * 0.7) * 1.6 + sin(_t * 9.0) * 0.02
			sy *= 1.0 + sin(_t * 18.0) * 0.03
		"peek":
			var cyc2 := fmod(_t, 10.0)
			var target_vis := 1.0 if cyc2 > 4.0 else 0.0
			visible_amount = move_toward(visible_amount, target_vis, delta * 2.5)
			lift -= (1.0 - visible_amount) * h * 1.05
			sprite.modulate.a = clampf(visible_amount * 3.0, 0.0, 1.0)
			sy *= 1.0 + sin(_t * 3.0) * 0.02
		"flyby":
			_update_flyby(delta)
			p = Vector3(_fly_x, 0, base.z)
			lift += sin(_t * 2.0) * 0.25
			sy *= 1.0 - absf(sin(_t * 3.5)) * 0.2
		_:
			sy *= 1.0 + sin(_t * 2.0) * 0.01
	# react to Lotti walking by: a little jump of joy
	_react_cd -= delta
	if player and _react_cd <= 0.0 and visible_amount > 0.9 and move != "flyby" and (player.position - position).length() < 1.6:
		_react = 0.5
		_react_cd = 6.0
		Game.sfx("pop", 0.2, -8.0)
	if _react > 0.0:
		_react -= delta
		lift += sin((0.5 - _react) / 0.5 * PI) * 0.25
	position = p
	_lift = lift
	sprite.position = Vector3(0, lift, 0)
	sprite.scale = Vector3(sx, sy, 1.0)
	# soft ground shadow; flying animals cast a smaller one, peeking ones none
	shadow.visible = visible_amount > 0.3 and move != "peek"
	shadow.position.y = (alt if alt < 0.5 else 0.0) + 0.02
	shadow.scale = Vector3.ONE * (1.0 if alt < 0.5 else 0.6)
	# gentle hint sparkles for animals not yet photographed
	_twinkle_cd -= delta
	if _twinkle_cd <= 0.0:
		_twinkle_cd = randf_range(2.5, 5.0)
		if visible_amount > 0.9 and not Game.has_photo(level_id, tid):
			var off := Vector3(randf_range(-0.5, 0.5) * h, randf_range(0.2, 1.0) * h, 0.1)
			T.sparkle(lvl.world, global_position + Vector3(0, lift, 0) + off, clampf(h * 0.5, 0.15, 0.35))


func _update_flyby(delta: float) -> void:
	var cx: float = player.position.x if player else 0.0
	if _fly_x < -9000.0:
		_fly_cd -= delta
		visible_amount = 0.0
		sprite.modulate.a = 0.0
		if _fly_cd <= 0.0:
			_fly_x = cx + 16.0
		return
	_fly_x -= 3.2 * delta
	visible_amount = 1.0
	sprite.modulate.a = 1.0
	if _fly_x < cx - 18.0:
		_fly_x = -99999.0
		_fly_cd = randf_range(14.0, 20.0)

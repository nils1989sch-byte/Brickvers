extends Node2D
## One photographable animal or object in the 2.5D world. The node sits on the ground
## (so depth sorting works); flying animals lift only their sprite by "alt".

const Twinkle := preload("res://scripts/ui/twinkle.gd")

const SIZE := 1.35  # 2.5D view is zoomed out, so animals get a bit bigger

var info: Dictionary
var level_id := ""
var tid := ""
var move := "still"
var base := Vector2.ZERO
var alt := 0.0
var lvl: Node
var cam: Camera2D
var player: Node2D
var sprite: Sprite2D
var visible_amount := 1.0   # 0 = hidden (peek/flyby), 1 = fully visible
var _t := 0.0
var _react_cd := 0.0
var _react := 0.0
var _twinkle_cd := 2.0
var _fly_x := -99999.0
var _fly_cd := 6.0
var _ds := 1.0


func setup(t: Dictionary, lvl_id: String, world_size: Vector2) -> void:
	info = t
	tid = t["id"]
	level_id = lvl_id
	move = t.get("move", "still")
	alt = t.get("alt", 0.0)
	base = Vector2(t["u"] * world_size.x, t["v"] * world_size.y)
	position = base
	_t = randf() * 100.0
	sprite = Sprite2D.new()
	sprite.texture = Game.sprite_tex(tid)
	# sprites carry a 28px transparent margin: put the feet exactly on the node
	sprite.offset = Vector2(0, -sprite.texture.get_height() / 2.0 + 28.0)
	add_child(sprite)
	if move == "peek" or move == "flyby":
		visible_amount = 0.0
		modulate.a = 0.0


## Rectangle of the visible animal in screen (canvas) coordinates.
func screen_rect() -> Rect2:
	var r := sprite.get_rect().grow(-28.0)
	return sprite.get_global_transform_with_canvas() * r


func photographable() -> bool:
	return visible_amount > 0.55


func _process(delta: float) -> void:
	_t += delta
	_ds = lvl.depth_scale(base.y)
	var s0: float = info["h"] * SIZE * _ds / (sprite.texture.get_height() - 56.0)
	var sx := s0
	var sy := s0
	var p := base
	var lift := alt * _ds
	var rot := 0.0
	match move:
		"crawl", "crawl_small":
			var amp := 70.0 if move == "crawl" else 18.0
			var spd := 0.22 if move == "crawl" else 0.5
			p.x += sin(_t * spd) * amp * _ds
			sprite.flip_h = cos(_t * spd) > 0.0
			sy *= 1.0 + sin(_t * 6.0) * 0.03
			sx *= 1.0 - sin(_t * 6.0) * 0.03
		"flutter":
			p += Vector2(sin(_t * 0.8) * 110.0, sin(_t * 0.5) * 40.0) * _ds
			lift += sin(_t * 1.9) * 40.0 * _ds
			sx *= 1.0 - absf(sin(_t * 13.0)) * 0.45
			rot = sin(_t * 1.3) * 0.15
		"hover":
			p += Vector2(sin(_t * 0.6) * 50.0, cos(_t * 0.6) * 60.0) * _ds
			lift += sin(_t * 2.3) * 14.0
			sy *= 1.0 - absf(sin(_t * 16.0)) * 0.18
			sprite.flip_h = cos(_t * 0.6) > 0.0
		"glide":
			p += Vector2(cos(_t * 0.4) * 380.0, sin(_t * 0.4) * 160.0) * _ds
			sprite.flip_h = -sin(_t * 0.4) > 0.0
			rot = sin(_t * 0.8) * 0.12
			lift += sin(_t * 1.1) * 30.0
			sy *= 1.0 - absf(sin(_t * 4.0)) * 0.15
		"hop":
			var cyc := fmod(_t, 3.2)
			if cyc < 0.55:
				lift += sin(cyc / 0.55 * PI) * 46.0 * _ds
				sy *= 1.08
				sx *= 0.94
			elif cyc < 0.7:
				sy *= 0.88
				sx *= 1.1
			p.x += sin(floor(_t / 3.2) * 1.7) * 30.0 * _ds
		"patrol":
			p.x += sin(_t * 0.35) * 140.0 * _ds
			p.y += sin(_t * 0.2) * 30.0 * _ds
			sprite.flip_h = cos(_t * 0.35) > 0.0
			lift += absf(sin(_t * 7.0)) * 4.0
		"blink":
			rot = sin(_t * 0.8) * 0.05
			if fmod(_t, 4.0) < 0.18:
				sy *= 0.9
		"bob":
			sy *= 1.0 + sin(_t * 2.5) * 0.025
			rot = sin(_t * 1.2) * 0.03
		"wobble":
			rot = sin(_t * 1.6) * 0.06
		"scuttle":
			p.x += sin(_t * 0.7) * 120.0 * _ds + sin(_t * 9.0) * 3.0
			rot = sin(_t * 18.0) * 0.04
		"peek":
			var cyc2 := fmod(_t, 10.0)
			var target_vis := 1.0 if cyc2 > 4.0 else 0.0
			visible_amount = move_toward(visible_amount, target_vis, delta * 2.5)
			var hgt: float = info["h"] * SIZE * _ds
			lift -= (1.0 - visible_amount) * hgt * 0.9
			modulate.a = clampf(visible_amount * 1.6, 0.0, 1.0)
			sy *= 1.0 + sin(_t * 3.0) * 0.02
		"flyby":
			_update_flyby(delta)
			p = Vector2(_fly_x, base.y)
			lift += sin(_t * 2.0) * 20.0
			sy *= 1.0 - absf(sin(_t * 3.5)) * 0.2
		_:
			sy *= 1.0 + sin(_t * 2.0) * 0.01
	# react to Lotti walking by: a little jump of joy
	_react_cd -= delta
	if player and _react_cd <= 0.0 and visible_amount > 0.9 and move != "flyby" and (player.position - position).length() < 130.0:
		_react = 0.5
		_react_cd = 6.0
		Game.sfx("pop", 0.2, -8.0)
	if _react > 0.0:
		_react -= delta
		lift += sin((0.5 - _react) / 0.5 * PI) * 24.0 * _ds
	position = p
	sprite.position = Vector2(0, -lift)
	sprite.scale = Vector2(sx, sy)
	sprite.rotation = rot
	queue_redraw()
	# gentle hint sparkles for animals not yet photographed
	_twinkle_cd -= delta
	if _twinkle_cd <= 0.0:
		_twinkle_cd = randf_range(2.5, 5.0)
		if visible_amount > 0.9 and not Game.has_photo(level_id, tid):
			var tw := Twinkle.new()
			var r := sprite.get_rect().grow(-30.0)
			tw.position = sprite.position + Vector2(randf_range(r.position.x, r.end.x), randf_range(r.position.y, r.end.y)) * sprite.scale
			tw.size = randf_range(8, 14)
			add_child(tw)


func _draw() -> void:
	if move == "peek" or visible_amount < 0.3:
		return
	# soft ground shadow; flying animals cast a smaller, lighter one
	var w: float = info["h"] * SIZE * _ds * 0.45
	var k := 1.0 if alt <= 0.0 else 0.6
	var pts := PackedVector2Array()
	for i in 20:
		var a := TAU * i / 20.0
		pts.append(Vector2(cos(a) * w * k, sin(a) * w * 0.28 * k))
	draw_colored_polygon(pts, Color(0.2, 0.12, 0.05, 0.16 * k))


func _update_flyby(delta: float) -> void:
	if cam == null:
		return
	var view_half := 640.0 / cam.zoom.x
	if _fly_x < -9000.0:
		_fly_cd -= delta
		visible_amount = 0.0
		modulate.a = 0.0
		if _fly_cd <= 0.0:
			_fly_x = cam.get_screen_center_position().x + view_half + 120.0
		return
	_fly_x -= 200.0 * delta
	visible_amount = 1.0
	modulate.a = 1.0
	if _fly_x < cam.get_screen_center_position().x - view_half - 160.0:
		_fly_x = -99999.0
		_fly_cd = randf_range(14.0, 20.0)

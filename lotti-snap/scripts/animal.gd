extends Node2D
## One photographable animal or object in a level, with a small personality:
## crawling, fluttering, hopping, peeking out, flying past …

const Twinkle := preload("res://scripts/ui/twinkle.gd")

var info: Dictionary
var level_id := ""
var tid := ""
var move := "still"
var base := Vector2.ZERO
var cam: Camera2D
var player: Node2D
var sprite: Sprite2D
var visible_amount := 1.0   # 0 = hidden (peek/flyby), 1 = fully visible
var _t := 0.0
var _seed := 0.0
var _react_cd := 0.0
var _react := 0.0
var _twinkle_cd := 2.0
var _fly_x := -99999.0
var _fly_cd := 6.0


func setup(t: Dictionary, lvl: String, world_size: Vector2) -> void:
	info = t
	tid = t["id"]
	level_id = lvl
	move = t.get("move", "still")
	base = Vector2(t["u"] * world_size.x, t["v"] * world_size.y)
	position = base
	_seed = randf() * 100.0
	_t = _seed
	sprite = Sprite2D.new()
	sprite.texture = Game.sprite_tex(tid)
	var h: float = t["h"]
	var content_h := sprite.texture.get_height() - 56.0  # sprites carry a 28px margin
	var s := h / content_h
	sprite.scale = Vector2(s, s)
	if t.get("anchor", "bottom") == "bottom":
		sprite.offset = Vector2(0, -sprite.texture.get_height() / 2.0 + 28.0)
	add_child(sprite)
	if move == "peek":
		visible_amount = 0.0
	if move == "flyby":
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
	var s0: float = info["h"] / (sprite.texture.get_height() - 56.0)
	var sx := s0
	var sy := s0
	var p := base
	var rot := 0.0
	match move:
		"crawl", "crawl_small":
			var amp := 70.0 if move == "crawl" else 22.0
			var spd := 0.22 if move == "crawl" else 0.5
			p.x += sin(_t * spd) * amp
			sprite.flip_h = cos(_t * spd) > 0.0
			sy *= 1.0 + sin(_t * 6.0) * 0.03
			sx *= 1.0 - sin(_t * 6.0) * 0.03
		"flutter":
			p += Vector2(sin(_t * 0.8) * 95.0, sin(_t * 1.9) * 38.0)
			sx *= 1.0 - absf(sin(_t * 13.0)) * 0.45
			rot = sin(_t * 1.3) * 0.15
		"hover":
			p += Vector2(sin(_t * 0.6) * 60.0, sin(_t * 2.3) * 14.0)
			sy *= 1.0 - absf(sin(_t * 16.0)) * 0.18
			sprite.flip_h = cos(_t * 0.6) > 0.0
		"glide":
			p += Vector2(cos(_t * 0.45) * 240.0, sin(_t * 0.9) * 46.0)
			sprite.flip_h = -sin(_t * 0.45) > 0.0
			rot = sin(_t * 0.9) * 0.12
			sy *= 1.0 - absf(sin(_t * 4.0)) * 0.15
		"hop":
			var cyc := fmod(_t, 3.2)
			if cyc < 0.55:
				var k := cyc / 0.55
				p.y -= sin(k * PI) * 46.0
				sy *= 1.08
				sx *= 0.94
			elif cyc < 0.7:
				sy *= 0.88
				sx *= 1.1
			p.x += sin(floor(_t / 3.2) * 1.7) * 30.0
		"patrol":
			p.x += sin(_t * 0.35) * 120.0
			sprite.flip_h = cos(_t * 0.35) > 0.0
			p.y -= absf(sin(_t * 7.0)) * 4.0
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
			p.x += sin(_t * 0.7) * 110.0 + sin(_t * 9.0) * 3.0
			rot = sin(_t * 18.0) * 0.04
		"peek":
			var cyc2 := fmod(_t, 10.0)
			var target_vis := 1.0 if cyc2 > 4.0 else 0.0
			visible_amount = move_toward(visible_amount, target_vis, delta * 2.5)
			var hgt: float = info["h"]
			p.y += (1.0 - visible_amount) * hgt * 0.9
			modulate.a = clampf(visible_amount * 1.6, 0.0, 1.0)
			sy *= 1.0 + sin(_t * 3.0) * 0.02
		"flyby":
			_update_flyby(delta)
			p = Vector2(_fly_x, base.y + sin(_t * 2.0) * 20.0)
			sy *= 1.0 - absf(sin(_t * 3.5)) * 0.2
		_:
			sy *= 1.0 + sin(_t * 2.0) * 0.01
	# react to Lotti walking by: a little jump of joy
	_react_cd -= delta
	if player and _react_cd <= 0.0 and visible_amount > 0.9 and absf(player.position.x - position.x) < 110.0 and move != "flyby":
		_react = 0.5
		_react_cd = 6.0
		Game.sfx("pop", 0.2, -8.0)
	if _react > 0.0:
		_react -= delta
		p.y -= sin((0.5 - _react) / 0.5 * PI) * 22.0
	position = p
	sprite.scale = Vector2(sx, sy)
	sprite.rotation = rot
	# gentle hint sparkles for animals not yet photographed
	_twinkle_cd -= delta
	if _twinkle_cd <= 0.0:
		_twinkle_cd = randf_range(2.5, 5.0)
		if visible_amount > 0.9 and not Game.has_photo(level_id, tid):
			var tw := Twinkle.new()
			var r := sprite.get_rect().grow(-30.0)
			tw.position = Vector2(randf_range(r.position.x, r.end.x), randf_range(r.position.y, r.end.y)) * sprite.scale
			tw.size = randf_range(8, 14)
			add_child(tw)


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
	_fly_x -= 190.0 * delta
	visible_amount = 1.0
	modulate.a = 1.0
	if _fly_x < cam.get_screen_center_position().x - view_half - 160.0:
		_fly_x = -99999.0
		_fly_cd = randf_range(14.0, 20.0)

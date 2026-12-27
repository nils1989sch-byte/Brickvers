extends Control
## The "Fotoliste": a paper card showing which animals still need a photo.
## Missing ones are soft silhouettes; tapping one shows its clue.

signal clue_requested(text: String)

const Levels := preload("res://scripts/levels.gd")

var level_id := ""
var _slots := {}
var _count: Label
const SLOT := 70.0


func setup(id: String) -> void:
	level_id = id
	var targets: Array = Levels.DATA[id]["targets"]
	size = Vector2(32 + targets.size() * (SLOT + 8), 128)
	position = Vector2(18, 14)
	rotation = deg_to_rad(-1.2)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	var title := Game.make_label("Fotoliste", 24, Game.C_CORAL, true)
	title.position = Vector2(18, 4)
	add_child(title)
	_count = Game.make_label("", 22, Color("8a7563"), true)
	_count.position = Vector2(size.x - 70, 6)
	add_child(_count)
	var x := 16.0
	for t in targets:
		var slot := Control.new()
		slot.position = Vector2(x, 40)
		slot.size = Vector2(SLOT, SLOT)
		slot.mouse_filter = Control.MOUSE_FILTER_STOP
		slot.tooltip_text = ""
		add_child(slot)
		var tr := TextureRect.new()
		tr.texture = Game.sprite_tex(t["id"])
		tr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		tr.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		tr.size = slot.size
		tr.mouse_filter = Control.MOUSE_FILTER_IGNORE
		tr.pivot_offset = slot.size / 2.0
		slot.add_child(tr)
		var tdict: Dictionary = t
		slot.gui_input.connect(func(ev: InputEvent):
			if ev is InputEventMouseButton and ev.pressed and ev.button_index == MOUSE_BUTTON_LEFT:
				Game.sfx("pop")
				clue_requested.emit(_clue_for(tdict)))
		_slots[t["id"]] = {"slot": slot, "tex": tr, "secret": t.get("secret", false)}
		x += SLOT + 8
	refresh()


func _clue_for(t: Dictionary) -> String:
	if Game.has_photo(level_id, t["id"]):
		return "%s – schon geknipst!" % t["name"]
	if t.get("secret", false):
		return "Geheimfoto: " + t["clue"]
	return t["clue"]


func refresh(animate_id := "") -> void:
	for id in _slots:
		var s: Dictionary = _slots[id]
		var tr: TextureRect = s["tex"]
		var found := Game.has_photo(level_id, id)
		tr.material = Game.sticker_material(not found, 10.0)
		tr.visible = found or not s["secret"]
		if id == animate_id:
			tr.scale = Vector2(1.8, 1.8)
			var tw := tr.create_tween()
			tw.tween_property(tr, "scale", Vector2.ONE, 0.5).set_trans(Tween.TRANS_ELASTIC).set_ease(Tween.EASE_OUT)
	_count.text = "%d/%d" % [Game.found_count(level_id), Levels.list_targets(level_id).size()]
	queue_redraw()


func _draw() -> void:
	var sb := Game.card_style(Color("fffaf0"), 18)
	draw_style_box(sb, Rect2(Vector2.ZERO, size))
	# faint ruled lines like a notebook
	for i in range(1, 4):
		draw_line(Vector2(12, 34 + i * 26), Vector2(size.x - 12, 34 + i * 26), Color(0.55, 0.75, 0.85, 0.18), 2.0)
	for id in _slots:
		var s: Dictionary = _slots[id]
		var slot: Control = s["slot"]
		var r := Rect2(slot.position, slot.size)
		if s["secret"] and not Game.has_photo(level_id, id):
			draw_circle(r.get_center(), SLOT * 0.42, Color(1.0, 0.85, 0.35, 0.35))
			var f: Font = Game.font_bold
			draw_string(f, r.get_center() + Vector2(-9, 13), "?", HORIZONTAL_ALIGNMENT_LEFT, -1, 38, Color(0.85, 0.55, 0.1, 0.9))
		elif Game.has_photo(level_id, id):
			var c := r.end - Vector2(10, 10)
			draw_circle(c, 13, Color.WHITE)
			draw_circle(c, 10.5, Game.C_GREEN)
			draw_polyline(PackedVector2Array([c + Vector2(-5, 0), c + Vector2(-1, 4), c + Vector2(5, -4)]), Color.WHITE, 3.0, true)

extends Node
## Entry scene: hands control to the Game autoload, which manages all screens.
##
## Test hooks (only used from the command line, after "--"):
##   --screen=level --level=forest      start on a given screen
##   --shot=/tmp/a.png --after=2.0      save a screenshot after N seconds and quit
##   --snap=frog                        (level) aim the camera at an animal and take a photo
##   --fill                             pretend every photo except the last is already taken


func _ready() -> void:
	var opts := {}
	for a in OS.get_cmdline_user_args():
		var kv := a.trim_prefix("--").split("=", true, 1)
		opts[kv[0]] = kv[1] if kv.size() > 1 else "1"
	if opts.is_empty():
		Game.goto.call_deferred("title")
		return
	_run_test(opts)


func _run_test(opts: Dictionary) -> void:
	if opts.has("reset"):
		Game.reset_game()
	if opts.has("fill"):
		var img := Image.create(560, 355, false, Image.FORMAT_RGB8)
		img.fill(Color("9fd6e8"))
		for id in Game.Levels.ORDER:
			var ts: Array = Game.Levels.list_targets(id)
			for i in ts.size():
				if id == opts.get("level", "garden") and i == ts.size() - 1:
					continue
				Game.add_photo(id, ts[i]["id"], img)
	var screen: String = opts.get("screen", "title")
	var args := {}
	if opts.has("level"):
		args["level"] = opts["level"]
	if opts.has("to"):
		args["to"] = opts["to"]
	if opts.has("page"):
		args["page"] = int(opts["page"])
	await Game.goto(screen, args)
	var after := float(opts.get("after", "2.0"))
	if opts.has("snap"):
		await get_tree().create_timer(1.0).timeout
		var lvl = Game.current
		var target = null
		for a in lvl.animals:
			if a.tid == opts["snap"]:
				target = a
		lvl.player.position = lvl.resolve_walk(target.base + Vector2(-260.0, 160.0))
		lvl._set_snapping(true)
		await get_tree().create_timer(0.3).timeout
		lvl._set_zoom(float(opts.get("zoom", "1.8")))
		for i in 40:
			var mid: Vector2 = target.global_position + target.sprite.position + Vector2(0, -target.info["h"] * target.SIZE * 0.5 * lvl.depth_scale(target.base.y))
			lvl.look = mid - lvl._eye()
			await get_tree().process_frame
		if opts.has("shot_vf"):
			await get_tree().create_timer(0.4).timeout
			await _save_shot(opts["shot_vf"])
		var mid2: Vector2 = target.global_position + target.sprite.position + Vector2(0, -target.info["h"] * target.SIZE * 0.5 * lvl.depth_scale(target.base.y))
		lvl.look = mid2 - lvl._eye()
		await get_tree().process_frame
		print("DBG vf size ", lvl.viewfinder.size, " vis ", lvl.viewfinder.is_visible_in_tree(), " flash ", lvl.flash.size, " reveal ", lvl.reveal.size, " bubble ", lvl.bubble.size)
		lvl._take_photo()
		if opts.has("close"):
			await get_tree().create_timer(1.8).timeout
			lvl.reveal.close()
	if opts.has("ride_play"):
		await get_tree().create_timer(5.5).timeout
		var r = Game.current
		for i in 40:
			for c in r.critters.get_children():
				if c is Sprite2D and not c.get_meta("snapped", false) and c.position.x < 1100:
					r._aim = c.position
					break
			await get_tree().create_timer(0.1).timeout
			r._snap()
	if opts.has("shot"):
		await get_tree().create_timer(after).timeout
		_save_shot(opts["shot"])
		get_tree().quit()


func _save_shot(path: String) -> void:
	await RenderingServer.frame_post_draw
	var img := get_viewport().get_texture().get_image()
	img.save_png(path)
	print("SHOT ", path, " ", img.get_size())

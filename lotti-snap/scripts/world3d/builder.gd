extends RefCounted
## Builds the 3D scenery of each location: sky, light, ground, paths, water and props.
## Things Lotti cannot walk through are registered as blockers (ellipses on the ground).

const T := preload("res://scripts/world3d/toon.gd")
const P := preload("res://scripts/world3d/props.gd")

var root: Node3D
var blockers: Array = []   # [Vector2 center (x,z), Vector2 radius (rx,rz)]


func build(level_id: String, parent: Node3D) -> void:
	root = parent
	match level_id:
		"forest":
			_env(Color(0.5, 0.74, 0.86), Color(0.86, 0.9, 0.78), Color(1.0, 0.92, 0.78), 0.3)
			_forest()
		"beach":
			_env(Color(0.38, 0.7, 0.95), Color(0.86, 0.94, 0.98), Color(1.0, 0.97, 0.9), 0.3)
			_beach()
		_:
			_env(Color(0.42, 0.7, 0.95), Color(0.85, 0.93, 0.97), Color(1.0, 0.96, 0.88), 0.3)
			_garden()


# ------------------------------------------------------------------ helpers

func _env(top: Color, horizon: Color, sun: Color, ambient: float) -> void:
	var sky_mat := ProceduralSkyMaterial.new()
	sky_mat.sky_top_color = top
	sky_mat.sky_horizon_color = horizon
	sky_mat.ground_horizon_color = horizon
	sky_mat.ground_bottom_color = horizon.darkened(0.2)
	sky_mat.sun_angle_max = 20.0
	var sky := Sky.new()
	sky.sky_material = sky_mat
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color(0.95, 0.95, 1.0)
	env.ambient_light_energy = ambient
	env.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	env.fog_enabled = true
	env.fog_light_color = horizon
	env.fog_density = 0.0025
	env.fog_sky_affect = 0.0
	var we := WorldEnvironment.new()
	we.environment = env
	root.add_child(we)
	var light := DirectionalLight3D.new()
	light.light_color = sun
	light.light_energy = 0.72
	light.rotation_degrees = Vector3(-52, 28, 0)
	light.shadow_enabled = true
	light.shadow_opacity = 0.45
	light.directional_shadow_max_distance = 45.0
	light.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	root.add_child(light)


func _ground(tex: String, size := 160.0) -> void:
	var pm := PlaneMesh.new()
	pm.size = Vector2(size, size)
	var mi := MeshInstance3D.new()
	mi.mesh = pm
	mi.material_override = T.ground(tex, 4.0)
	root.add_child(mi)


## Stamps a soft path made of overlapping discs along a list of points.
func _path(points: Array, width: float, tex: String) -> void:
	var mat := T.ground(tex, 4.0)
	mat.render_priority = 1
	var disc := T.cyl(width / 2.0, width / 2.0, 0.02, 20)
	for i in points.size() - 1:
		var a: Vector3 = points[i]
		var b: Vector3 = points[i + 1]
		var steps := int(a.distance_to(b) / (width * 0.3)) + 1
		for s in steps:
			var p := a.lerp(b, float(s) / steps)
			var mi := MeshInstance3D.new()
			mi.mesh = disc
			mi.material_override = mat
			mi.position = p + Vector3(0, 0.012, 0)
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			root.add_child(mi)


func place(n: Node3D, x: float, z: float, rot_y := 0.0, block := true) -> Node3D:
	n.position = Vector3(x, n.position.y, z)
	n.rotation_degrees.y += rot_y
	root.add_child(n)
	if block and n.has_meta("r"):
		var r: float = n.get_meta("r")
		var rz: float = n.get_meta("rz", r)
		blockers.append([Vector2(x, z), Vector2(r, rz)])
	return n


func block(x: float, z: float, rx: float, rz: float) -> void:
	blockers.append([Vector2(x, z), Vector2(rx, rz)])


func _clouds() -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 11
	for k in 7:
		place(P.cloud(rng.randf_range(1.2, 2.2)), rng.randf_range(-60, 60), rng.randf_range(-75, -55), 0, false).position.y = rng.randf_range(16, 26)


# ------------------------------------------------------------------ garden

func _garden() -> void:
	_ground("res://assets/tex/grass.jpg")
	_path([Vector3(0.5, 0, 14), Vector3(-1.5, 0, 7), Vector3(-2.5, 0, 3), Vector3(1.5, 0, -1.5), Vector3(2.0, 0, -5), Vector3(0, 0, -9), Vector3(-0.5, 0, -14)], 2.2, "res://assets/tex/path.jpg")
	_clouds()
	# rolling hills and trees beyond the fence
	place(P.hill(Vector3(26, 7, 12), Color(0.5, 0.75, 0.38)), -24, -32, 0, false)
	place(P.hill(Vector3(30, 9, 14), Color(0.45, 0.7, 0.35)), 18, -38, 0, false)
	place(P.hill(Vector3(22, 5, 10), Color(0.55, 0.78, 0.4)), 0, -26, 0, false)
	for k in 9:
		place(P.tree(false, 1.3 + (k % 3) * 0.2, P.LEAF_2), -26 + k * 6.5, -18 - (k % 2) * 3, k * 40, false)
	# fence around the garden
	place(P.fence(Vector3(-16, 0, -11), Vector3(-1.6, 0, -11)), 0, 0, 0, false).position = Vector3(-16, 0, -11)
	place(P.fence(Vector3(1.4, 0, -11), Vector3(16, 0, -11)), 0, 0, 0, false).position = Vector3(1.4, 0, -11)
	place(P.fence(Vector3(-16, 0, -11), Vector3(-16, 0, 10)), 0, 0, 0, false).position = Vector3(-16, 0, -11)
	place(P.fence(Vector3(16, 0, -11), Vector3(16, 0, 10)), 0, 0, 0, false).position = Vector3(16, 0, -11)
	# shed and vegetable patch (the bunny hides between the cabbages)
	place(P.shed(), -11.5, -7.5, 8)
	place(P.veg_bed(3.4, 1.6), -10.5, -2.0)
	place(P.veg_bed(3.4, 1.6), -6.0, -3.5)
	# sunflowers along the fence and in a little group
	for k in 6:
		place(P.sunflower(2.0 + (k % 3) * 0.3), -7.0 + k * 0.9, -10.0, 0)
	for p in [Vector3(-6.5, 0, 3.0), Vector3(-7.4, 0, 3.6), Vector3(-6.0, 0, 4.0), Vector3(-7.0, 0, 2.4)]:
		place(P.sunflower(1.8 + p.x * -0.05), p.x, p.z, 0)
	# apple trees
	place(P.tree(true, 1.15), 5.5, -6.5, 20)
	place(P.tree(true, 1.0), -13.5, 5.5, 70)
	# pond with lily pads (frog)
	place(P.pond(3.0), 9.5, -0.5)
	# bushes (the ladybug sits on the one in the middle)
	place(P.bush(1.0), 3.5, 2.5)
	place(P.bush(1.2, Color(1.0, 0.85, 0.3)), 13.0, -8.0)
	place(P.bush(1.1), 12.5, 6.5)
	place(P.bush(1.0, Color(0.7, 0.6, 1.0)), -14.0, -4.5)
	place(P.wheelbarrow(), -3.5, 7.5, -25)
	place(P.rock(0.7), 6.5, 6.0)
	# foreground: plants right in front of the camera
	for k in 8:
		place(P.bush(0.9 + (k % 2) * 0.25, Color(0.97, 0.62, 0.75) if k % 3 else Color(1, 0.85, 0.3)), -17 + k * 5.0 + (k % 2), 13.2 + (k % 2), k * 30, false)
	place(P.sunflower(2.4), -8.0, 11.0, 0, false)


# ------------------------------------------------------------------ forest

func _forest() -> void:
	_ground("res://assets/tex/forest.jpg")
	_clouds()
	# the creek on the right
	var creek := T.add(root, T.box(Vector3(4.5, 0.05, 80)), T.water(Color(0.32, 0.6, 0.66), 1.6), Vector3(14.5, 0.02, -10))
	creek.rotation_degrees.y = 8
	block(14.5, 0, 2.8, 40)
	var rng := RandomNumberGenerator.new()
	rng.seed = 21
	for k in 16:
		var z := -26.0 + k * 3.0
		for side in [-1.0, 1.0]:
			place(P.rock(rng.randf_range(0.4, 0.7), rng.randf() < 0.4), 14.5 + side * 2.4 - z * 0.14, z + rng.randf_range(-0.6, 0.6), rng.randf() * 180, false)
	for z in [-3.0, 5.0]:
		place(P.rock(0.5), 14.6 - z * 0.14, z, 0, false)  # stepping stones
	# dense forest wall all around
	for k in 15:
		place(P.pine(1.8 + (k % 3) * 0.35), -24 + k * 3.4, -16 - (k % 2) * 3.0, k * 25, false)
	for k in 6:
		place(P.pine(2.0 + (k % 2) * 0.4), -21 - (k % 2) * 2.0, -12 + k * 4.5, k * 40, false)
		place(P.tree(false, 1.4, Color(0.4, 0.62, 0.3)), 20 + (k % 2) * 2.0, -12 + k * 4.5, k * 33, false)
	place(P.tree(false, 1.6, Color(0.85, 0.55, 0.25)), -12.5, -12.0, 0)
	place(P.tree(false, 1.3, Color(0.92, 0.7, 0.3)), 8.5, -12.5, 40)
	# campsite: tent, fire, logs, stumps (raccoon roasts marshmallows)
	place(P.tent(), -4.5, -8.5, 10)
	place(P.campfire(), -9.0, -3.5)
	place(P.trunk_log(2.2), -9.0, -1.4, 0)
	place(P.stump(), -11.4, -4.2)
	place(P.stump(), -6.9, -4.6)
	# the big gum tree with the owl
	place(P.gum_tree(1.0), 2.0, -5.0)
	# rocks, ferns, fallen log with mushrooms
	place(P.rock(1.3, true), 6.0, 1.5, 30)
	place(P.rock(0.9, true), -12.5, 4.5, 80)
	place(P.trunk_log(2.6), -2.5, -0.2, 20)
	for p in [Vector3(-5, 0, 2), Vector3(4.5, 0, -7.5), Vector3(9.0, 0, 4.5), Vector3(-13.5, 0, -7.0), Vector3(-1.0, 0, -9.5), Vector3(7.5, 0, -3.5)]:
		place(P.fern(1.2), p.x, p.z, p.x * 20)
	# foreground
	for k in 9:
		place(P.fern(1.5 + (k % 2) * 0.4), -18 + k * 4.4, 12.8 + (k % 2) * 1.2, k * 37, false)
	place(P.pine(2.4), -15.0, 13.5, 0, false)
	place(P.pine(2.2), 11.0, 14.0, 0, false)


# ------------------------------------------------------------------ beach

func _beach() -> void:
	_ground("res://assets/tex/sand.jpg")
	_clouds()
	# the sea, a gentle foam line and the horizon
	T.add(root, T.box(Vector3(200, 0.05, 120)), T.water(Color(0.2, 0.62, 0.78), 0.7), Vector3(0, 0.03, -69))
	var foam := T.add(root, T.box(Vector3(200, 0.06, 0.7)), T.glow(Color(0.97, 0.99, 1.0)), Vector3(0, 0.04, -9.2))
	foam.add_to_group("wave")
	block(0, -40, 200, 31)
	# pier and lighthouse on its rocks
	place(P.pier(10.0), 6.0, -8.0, 0, false)
	var rng := RandomNumberGenerator.new()
	rng.seed = 5
	for k in 9:
		place(P.rock(rng.randf_range(0.9, 1.6), k % 3 == 0), 11.0 + rng.randf_range(-2.5, 4.5), -10.5 + rng.randf_range(-2.0, 1.5), rng.randf() * 180, false)
	block(12.5, -10.5, 3.5, 2.0)
	var lh := place(P.lighthouse(), 13.5, -11.5, 0, false)
	lh.position.y = 0.6
	# dunes with grass at the sides and the back of the camera
	place(P.hill(Vector3(9, 2.5, 7), P.SAND), -22, 0, 0, false)
	place(P.hill(Vector3(9, 2.5, 7), P.SAND), 22, 3, 0, false)
	for k in 10:
		place(P.dune_grass(1.2 + (k % 3) * 0.3), -16.5 + (k % 2) * 1.2, -6 + k * 1.8, k * 33, false)
	block(-17, 0, 1.2, 20)
	# umbrellas, boat, rock pool, rocks
	place(P.umbrella(), -5.0, -2.5, 0)
	place(P.umbrella(Color(0.3, 0.66, 0.85)), 4.5, 1.0, 0)
	place(P.boat(), -8.5, -5.0, 15)
	place(P.rock_pool(1.7), -10.5, 5.0)
	place(P.rock(0.8), 9.5, 6.0)
	place(P.rock(0.6), -2.5, -7.0)
	# foreground
	for k in 9:
		place(P.dune_grass(1.4 + (k % 2) * 0.4), -18 + k * 4.5, 13.0 + (k % 2), k * 41, false)

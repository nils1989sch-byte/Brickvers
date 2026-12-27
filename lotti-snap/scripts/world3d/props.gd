extends RefCounted
## Cartoon 3D scenery built from simple toon-shaded shapes.
## Every builder returns a Node3D standing at the origin (feet on y = 0).

const T := preload("res://scripts/world3d/toon.gd")

const WOOD := Color(0.70, 0.48, 0.30)
const WOOD_DARK := Color(0.52, 0.34, 0.21)
const BARK := Color(0.50, 0.33, 0.21)
const LEAF := Color(0.38, 0.70, 0.29)
const LEAF_2 := Color(0.30, 0.60, 0.25)
const LEAF_DARK := Color(0.22, 0.45, 0.25)
const STONE := Color(0.66, 0.66, 0.63)
const MOSS := Color(0.47, 0.62, 0.28)
const SAND := Color(0.94, 0.84, 0.6)


static func _n() -> Node3D:
	return Node3D.new()


static func tree(apples := false, s := 1.0, leaf := LEAF) -> Node3D:
	var n := _n()
	T.add(n, T.cyl(0.17, 0.26, 1.7, 10), BARK, Vector3(0, 0.85, 0))
	T.add(n, T.cyl(0.05, 0.09, 0.9, 6), BARK, Vector3(0.32, 1.55, 0), Vector3.ONE, Vector3(0, 0, -45), 0.015)
	var blobs := [[Vector3(0, 2.35, 0), 1.2], [Vector3(-0.75, 2.0, 0.2), 0.85], [Vector3(0.8, 2.05, -0.1), 0.9],
		[Vector3(0.1, 2.95, -0.1), 0.8], [Vector3(0.2, 2.1, 0.6), 0.8]]
	var i := 0
	for b in blobs:
		T.add(n, T.sphere(b[1], 14), leaf if i % 2 == 0 else leaf.darkened(0.12), b[0])
		i += 1
	if apples:
		var rng := RandomNumberGenerator.new()
		rng.seed = 7
		for k in 11:
			var dir := Vector3(rng.randf_range(-1, 1), rng.randf_range(-0.6, 0.8), rng.randf_range(0.1, 1)).normalized()
			T.add(n, T.sphere(0.1, 8), Color(0.88, 0.2, 0.18), Vector3(0, 2.35, 0) + dir * 1.18, Vector3.ONE, Vector3.ZERO, 0.012)
	n.scale = Vector3.ONE * s
	n.set_meta("r", 0.45 * s)
	return n


static func pine(s := 1.0, c := LEAF_DARK) -> Node3D:
	var n := _n()
	T.add(n, T.cyl(0.14, 0.2, 1.2, 8), BARK, Vector3(0, 0.6, 0))
	for k in 3:
		var r := 1.3 - k * 0.32
		T.add(n, T.cyl(0.0, r, 1.5, 10), c.lightened(k * 0.06), Vector3(0, 1.4 + k * 0.85, 0))
	n.scale = Vector3.ONE * s
	n.set_meta("r", 0.4 * s)
	return n


## Tall pale gum tree with a low branch (the owl sits there).
static func gum_tree(s := 1.0) -> Node3D:
	var n := _n()
	var pale := Color(0.9, 0.88, 0.82)
	T.add(n, T.cyl(0.22, 0.36, 5.4, 12), pale, Vector3(0, 2.7, 0))
	T.add(n, T.cyl(0.07, 0.12, 1.8, 8), pale, Vector3(0.75, 3.35, 0.05), Vector3.ONE, Vector3(0, 0, -62), 0.02)
	T.add(n, T.cyl(0.06, 0.1, 1.6, 8), pale, Vector3(-0.6, 4.3, 0), Vector3.ONE, Vector3(0, 0, 50), 0.02)
	for b in [[Vector3(0, 5.8, 0), 1.3], [Vector3(-1.1, 5.2, 0.2), 0.9], [Vector3(1.0, 5.3, -0.2), 1.0], [Vector3(1.55, 4.1, 0.1), 0.65]]:
		T.add(n, T.sphere(b[1], 14), Color(0.34, 0.58, 0.3), b[0])
	# roots
	for k in 4:
		T.add(n, T.cyl(0.04, 0.14, 0.9, 6), pale, Vector3(cos(k * 1.6) * 0.35, 0.12, sin(k * 1.6) * 0.35), Vector3.ONE, Vector3(sin(k * 1.6) * 70, 0, -cos(k * 1.6) * 70), 0.015)
	n.scale = Vector3.ONE * s
	n.set_meta("r", 0.5 * s)
	return n


static func bush(s := 1.0, flower := Color(0.97, 0.62, 0.75)) -> Node3D:
	var n := _n()
	T.add(n, T.sphere(0.6, 14), LEAF, Vector3(0, 0.5, 0))
	T.add(n, T.sphere(0.45, 12), LEAF_2, Vector3(-0.5, 0.38, 0.1))
	T.add(n, T.sphere(0.48, 12), LEAF_2, Vector3(0.52, 0.4, -0.05))
	if flower.a > 0.0:
		var rng := RandomNumberGenerator.new()
		rng.seed = int(s * 100)
		for k in 9:
			var dir := Vector3(rng.randf_range(-1, 1), rng.randf_range(0.1, 1), rng.randf_range(0.2, 1)).normalized()
			T.add(n, T.sphere(0.07, 6), flower if k % 3 else Color.WHITE, Vector3(0, 0.5, 0) + dir * 0.62, Vector3.ONE, Vector3.ZERO, 0.0)
	n.scale = Vector3.ONE * s
	n.set_meta("r", 0.75 * s)
	return n


static func sunflower(h := 2.0) -> Node3D:
	var n := _n()
	T.add(n, T.cyl(0.035, 0.05, h, 6), Color(0.35, 0.62, 0.28), Vector3(0, h / 2.0, 0), Vector3.ONE, Vector3.ZERO, 0.012)
	T.add(n, T.sphere(0.22, 8), LEAF, Vector3(0.18, h * 0.45, 0), Vector3(1.2, 0.2, 0.6), Vector3(0, 0, -20), 0.012)
	T.add(n, T.sphere(0.22, 8), LEAF, Vector3(-0.18, h * 0.62, 0), Vector3(1.2, 0.2, 0.6), Vector3(0, 0, 20), 0.012)
	var head := _n()
	head.position = Vector3(0, h, 0.05)
	head.rotation_degrees = Vector3(70, 0, 0)
	n.add_child(head)
	for k in 12:
		var a := k * TAU / 12.0
		T.add(head, T.sphere(0.12, 8), Color(1.0, 0.8, 0.2), Vector3(cos(a) * 0.3, 0, sin(a) * 0.3), Vector3(1.0, 0.3, 0.55), Vector3(0, -rad_to_deg(a), 0), 0.012)
	T.add(head, T.cyl(0.2, 0.2, 0.1, 14), Color(0.45, 0.28, 0.15), Vector3(0, 0.04, 0), Vector3.ONE, Vector3.ZERO, 0.012)
	n.set_meta("r", 0.15)
	return n


## A wooden fence from a to b (on the ground).
static func fence(a: Vector3, b: Vector3) -> Node3D:
	var n := _n()
	n.position = a
	var d := b - a
	var length := d.length()
	n.rotation.y = -atan2(d.z, d.x)
	var posts := maxi(2, int(length / 1.6) + 1)
	for k in posts:
		var x := length * k / (posts - 1)
		T.add(n, T.box(Vector3(0.14, 1.05, 0.14)), WOOD_DARK, Vector3(x, 0.52, 0), Vector3.ONE, Vector3.ZERO, 0.015)
	for y in [0.38, 0.78]:
		T.add(n, T.box(Vector3(length, 0.11, 0.06)), WOOD, Vector3(length / 2.0, y, 0.06), Vector3.ONE, Vector3.ZERO, 0.015)
	return n


static func shed() -> Node3D:
	var n := _n()
	T.add(n, T.box(Vector3(3.0, 2.2, 2.6)), Color(0.68, 0.47, 0.3), Vector3(0, 1.1, 0))
	T.add(n, T.prism(Vector3(3.5, 1.2, 3.0)), Color(0.58, 0.3, 0.23), Vector3(0, 2.8, 0))
	T.add(n, T.box(Vector3(0.95, 1.65, 0.06)), WOOD_DARK, Vector3(-0.5, 0.83, 1.31), Vector3.ONE, Vector3.ZERO, 0.015)
	T.add(n, T.box(Vector3(0.7, 0.55, 0.06)), Color(0.62, 0.84, 0.92), Vector3(0.8, 1.35, 1.31), Vector3.ONE, Vector3.ZERO, 0.015)
	T.add(n, T.box(Vector3(0.12, 1.2, 0.12)), WOOD_DARK, Vector3(1.0, 0.4, 1.45), Vector3.ONE, Vector3(0, 0, 12), 0.012)  # rake handle
	T.add(n, T.cyl(0.18, 0.15, 0.35, 10), Color(0.6, 0.68, 0.72), Vector3(1.55, 0.18, 1.0))  # watering can
	n.set_meta("r", 1.7)
	return n


static func veg_bed(w := 3.0, d := 1.6) -> Node3D:
	var n := _n()
	T.add(n, T.box(Vector3(w, 0.28, d)), Color(0.5, 0.33, 0.2), Vector3(0, 0.14, 0))
	T.add(n, T.box(Vector3(w - 0.2, 0.06, d - 0.2)), Color(0.38, 0.25, 0.16), Vector3(0, 0.29, 0), Vector3.ONE, Vector3.ZERO, 0.0)
	var cols := int(w / 0.6)
	for r in 2:
		for c in cols:
			var p := Vector3(-w / 2.0 + 0.4 + c * (w - 0.8) / maxf(cols - 1, 1), 0.36, (r - 0.5) * d * 0.5)
			if r == 0:
				T.add(n, T.sphere(0.2, 10), Color(0.6, 0.82, 0.38), p, Vector3(1, 0.75, 1), Vector3.ZERO, 0.012)
			else:
				T.add(n, T.cyl(0.0, 0.07, 0.25, 6), Color(0.96, 0.55, 0.2), p + Vector3(0, 0.02, 0), Vector3.ONE, Vector3(180, 0, 0), 0.0)
				for k in 3:
					T.add(n, T.cyl(0.0, 0.03, 0.3, 4), Color(0.35, 0.68, 0.3), p + Vector3((k - 1) * 0.05, 0.25, 0), Vector3.ONE, Vector3(0, 0, (k - 1) * 20), 0.0)
	n.set_meta("r", maxf(w, d) * 0.5)
	return n


static func pond(r := 3.0) -> Node3D:
	var n := _n()
	T.add(n, T.cyl(r, r, 0.04, 32), T.water(Color(0.33, 0.66, 0.75)), Vector3(0, 0.03, 0), Vector3(1, 1, 0.7))
	var rng := RandomNumberGenerator.new()
	rng.seed = 3
	for k in 22:
		var a := k * TAU / 22.0
		var s := rng.randf_range(0.22, 0.38)
		T.add(n, T.sphere(s, 7), STONE.darkened(rng.randf_range(0, 0.15)), Vector3(cos(a) * r, 0.05, sin(a) * r * 0.7), Vector3(1.2, 0.6, 1.0), Vector3(0, rng.randf() * 90, 0), 0.015)
	for p in [Vector3(-0.8, 0.07, -0.3), Vector3(0.9, 0.07, 0.4), Vector3(0.2, 0.07, -0.9), Vector3(-1.4, 0.07, 0.8)]:
		T.add(n, T.cyl(0.32, 0.32, 0.03, 14), Color(0.42, 0.72, 0.34), p, Vector3.ONE, Vector3.ZERO, 0.012)
	for k in 5:
		T.add(n, T.cyl(0.0, 0.03, 1.0, 4), Color(0.4, 0.62, 0.3), Vector3(r * 0.85 + k * 0.1, 0.5, -0.6 + k * 0.2), Vector3.ONE, Vector3(0, 0, (k - 2) * 8), 0.0)
	n.set_meta("r", r)
	n.set_meta("rz", r * 0.7)
	return n


static func rock(s := 1.0, moss := false) -> Node3D:
	var n := _n()
	T.add(n, T.sphere(0.6, 8), STONE, Vector3(0, 0.25, 0), Vector3(1.2, 0.85, 1.0))
	T.add(n, T.sphere(0.4, 7), STONE.darkened(0.08), Vector3(0.55, 0.15, 0.2), Vector3(1.1, 0.8, 1.0))
	if moss:
		T.add(n, T.sphere(0.5, 8), MOSS, Vector3(-0.05, 0.55, -0.05), Vector3(1.2, 0.35, 1.0), Vector3.ZERO, 0.015)
	n.scale = Vector3.ONE * s
	n.set_meta("r", 0.75 * s)
	return n


static func trunk_log(length := 2.2) -> Node3D:
	var n := _n()
	T.add(n, T.cyl(0.26, 0.26, length, 12), BARK, Vector3(0, 0.26, 0), Vector3.ONE, Vector3(0, 0, 90))
	for side in [-1, 1]:
		T.add(n, T.cyl(0.2, 0.2, 0.02, 12), Color(0.85, 0.7, 0.5), Vector3(side * length / 2.0, 0.26, 0), Vector3.ONE, Vector3(0, 0, 90), 0.0)
	n.set_meta("r", 0.4)
	return n


static func stump() -> Node3D:
	var n := _n()
	T.add(n, T.cyl(0.36, 0.44, 0.55, 12), BARK, Vector3(0, 0.27, 0))
	T.add(n, T.cyl(0.3, 0.3, 0.02, 12), Color(0.85, 0.7, 0.5), Vector3(0, 0.56, 0), Vector3.ONE, Vector3.ZERO, 0.0)
	n.set_meta("r", 0.45)
	return n


static func campfire() -> Node3D:
	var n := _n()
	for k in 10:
		var a := k * TAU / 10.0
		T.add(n, T.sphere(0.18, 7), STONE, Vector3(cos(a) * 0.75, 0.08, sin(a) * 0.75), Vector3(1.1, 0.7, 1.0), Vector3.ZERO, 0.015)
	for k in 3:
		T.add(n, T.cyl(0.08, 0.08, 1.0, 8), BARK, Vector3(0, 0.12, 0), Vector3.ONE, Vector3(0, k * 60, 80), 0.015)
	var f1 := T.add(n, T.cyl(0.0, 0.32, 0.8, 10), T.glow(Color(1.0, 0.55, 0.2)), Vector3(0, 0.5, 0))
	var f2 := T.add(n, T.cyl(0.0, 0.18, 0.5, 8), T.glow(Color(1.0, 0.88, 0.35)), Vector3(0, 0.4, 0.05))
	f1.add_to_group("flicker")
	f2.add_to_group("flicker")
	var light := OmniLight3D.new()
	light.light_color = Color(1.0, 0.7, 0.4)
	light.omni_range = 4.0
	light.light_energy = 0.8
	light.position = Vector3(0, 0.8, 0)
	n.add_child(light)
	n.set_meta("r", 0.9)
	return n


static func tent() -> Node3D:
	var n := _n()
	T.add(n, T.prism(Vector3(2.4, 1.7, 2.8)), Color(0.96, 0.56, 0.26), Vector3(0, 0.85, 0))
	T.add(n, T.prism(Vector3(0.9, 1.1, 0.05)), Color(0.42, 0.24, 0.14), Vector3(0, 0.55, 1.42), Vector3.ONE, Vector3.ZERO, 0.0)
	T.add(n, T.cyl(0.025, 0.025, 0.7, 5), WOOD_DARK, Vector3(0, 1.95, 1.3), Vector3.ONE, Vector3.ZERO, 0.0)
	T.add(n, T.prism(Vector3(0.35, 0.22, 0.02)), Color(0.95, 0.8, 0.3), Vector3(0.18, 2.18, 1.3), Vector3.ONE, Vector3(0, 0, -90), 0.0)
	n.set_meta("r", 1.5)
	return n


static func fern(s := 1.0) -> Node3D:
	var n := _n()
	for k in 8:
		var a := k * TAU / 8.0 + 0.3
		var leaf := T.add(n, T.sphere(0.5, 8), Color(0.36, 0.66, 0.3) if k % 2 else Color(0.3, 0.58, 0.28), Vector3(cos(a) * 0.45, 0.3, sin(a) * 0.45), Vector3(0.28, 0.08, 1.0), Vector3(0, 0, 0), 0.012)
		leaf.rotation = Vector3(0, -a + PI / 2.0, 0)
		leaf.rotate_object_local(Vector3.RIGHT, -0.5)
	n.scale = Vector3.ONE * s
	n.set_meta("r", 0.3 * s)
	return n


static func wheelbarrow() -> Node3D:
	var n := _n()
	T.add(n, T.box(Vector3(1.1, 0.4, 0.7)), WOOD, Vector3(0, 0.55, 0), Vector3.ONE, Vector3(0, 0, -6))
	T.add(n, T.cyl(0.25, 0.25, 0.1, 14), WOOD_DARK, Vector3(0.75, 0.25, 0), Vector3.ONE, Vector3(90, 0, 0))
	for z in [-0.28, 0.28]:
		T.add(n, T.box(Vector3(1.3, 0.07, 0.07)), WOOD_DARK, Vector3(-0.35, 0.45, z), Vector3.ONE, Vector3(0, 0, 8), 0.012)
		T.add(n, T.box(Vector3(0.07, 0.4, 0.07)), WOOD_DARK, Vector3(-0.35, 0.2, z), Vector3.ONE, Vector3.ZERO, 0.012)
	for p in [Vector3(-0.2, 0.82, 0.1), Vector3(0.2, 0.8, -0.12), Vector3(0.05, 0.92, 0.0)]:
		T.add(n, T.sphere(0.2, 10), Color(0.96, 0.55, 0.2), p, Vector3(1, 0.75, 1), Vector3.ZERO, 0.015)
	n.set_meta("r", 0.7)
	return n


static func umbrella(c := Color(0.96, 0.45, 0.4)) -> Node3D:
	var n := _n()
	T.add(n, T.cyl(0.035, 0.035, 2.3, 6), Color(0.95, 0.93, 0.88), Vector3(0, 1.15, 0), Vector3.ONE, Vector3(0, 0, 4), 0.012)
	T.add(n, T.cyl(0.08, 1.35, 0.55, 12), c, Vector3(0.08, 2.15, 0))
	T.add(n, T.cyl(0.06, 0.7, 0.3, 12), Color(1.0, 0.82, 0.3), Vector3(0.08, 2.4, 0), Vector3.ONE, Vector3.ZERO, 0.015)
	T.add(n, T.box(Vector3(1.0, 0.04, 1.8)), Color(0.3, 0.68, 0.68), Vector3(0.7, 0.02, 0.4), Vector3.ONE, Vector3(0, 15, 0), 0.012)
	n.set_meta("r", 0.25)
	return n


static func lighthouse() -> Node3D:
	var n := _n()
	for k in 5:
		var r0 := 1.1 - k * 0.09
		var r1 := r0 - 0.09
		T.add(n, T.cyl(r1, r0, 1.4, 16), Color(0.92, 0.3, 0.27) if k % 2 == 0 else Color(0.98, 0.96, 0.92), Vector3(0, 0.7 + k * 1.4, 0))
	T.add(n, T.cyl(0.9, 0.9, 0.15, 16), Color(0.3, 0.3, 0.32), Vector3(0, 7.1, 0))
	T.add(n, T.cyl(0.5, 0.5, 0.8, 12), T.glow(Color(1.0, 0.95, 0.65)), Vector3(0, 7.55, 0))
	T.add(n, T.cyl(0.0, 0.7, 0.7, 12), Color(0.9, 0.28, 0.25), Vector3(0, 8.3, 0))
	T.add(n, T.box(Vector3(0.5, 0.8, 0.05)), Color(0.45, 0.3, 0.2), Vector3(0, 0.45, 1.08), Vector3.ONE, Vector3.ZERO, 0.015)
	n.set_meta("r", 1.2)
	return n


static func pier(length := 9.0) -> Node3D:
	var n := _n()
	T.add(n, T.box(Vector3(2.0, 0.16, length)), WOOD, Vector3(0, 0.45, -length / 2.0))
	for k in int(length / 2.0) + 1:
		for x in [-1.0, 1.0]:
			T.add(n, T.cyl(0.1, 0.1, 1.5, 8), WOOD_DARK, Vector3(x, 0.4, -k * 2.0), Vector3.ONE, Vector3.ZERO, 0.015)
	return n


static func dune_grass(s := 1.0) -> Node3D:
	var n := _n()
	T.add(n, T.sphere(0.6, 10), SAND, Vector3(0, -0.15, 0), Vector3(1.3, 0.5, 1.1), Vector3.ZERO, 0.0)
	var rng := RandomNumberGenerator.new()
	rng.seed = int(s * 77)
	for k in 12:
		var a := rng.randf() * TAU
		T.add(n, T.cyl(0.0, 0.04, rng.randf_range(0.7, 1.2), 4), Color(0.6, 0.72, 0.45).darkened(rng.randf() * 0.2), Vector3(cos(a) * 0.3, 0.45, sin(a) * 0.3), Vector3.ONE, Vector3(sin(a) * 18, 0, -cos(a) * 18), 0.0)
	n.scale = Vector3.ONE * s
	n.set_meta("r", 0.35 * s)
	return n


static func boat() -> Node3D:
	var n := _n()
	T.add(n, T.sphere(1.0, 16), Color(0.42, 0.6, 0.78), Vector3(0, 0, 0), Vector3(1.6, 0.55, 0.7))
	T.add(n, T.box(Vector3(3.0, 0.08, 0.1)), Color(0.98, 0.96, 0.9), Vector3(0, 0.38, 0.45), Vector3.ONE, Vector3.ZERO, 0.0)
	T.add(n, T.cyl(0.17, 0.13, 0.3, 10), Color(0.92, 0.25, 0.25), Vector3(1.4, 0.15, 0.9))
	T.add(n, T.box(Vector3(0.1, 0.5, 0.04)), Color(1.0, 0.8, 0.25), Vector3(1.75, 0.15, 0.85), Vector3.ONE, Vector3(0, 0, -35), 0.012)
	n.set_meta("r", 1.4)
	return n


static func rock_pool(r := 1.6) -> Node3D:
	var n := _n()
	T.add(n, T.cyl(r, r, 0.04, 24), T.water(Color(0.42, 0.74, 0.78), 2.0), Vector3(0, 0.03, 0), Vector3(1, 1, 0.75))
	for k in 12:
		var a := k * TAU / 12.0
		T.add(n, T.sphere(0.3, 7), STONE.darkened(0.05 * (k % 3)), Vector3(cos(a) * r, 0.08, sin(a) * r * 0.75), Vector3(1.1, 0.7, 1.0), Vector3(0, k * 30, 0), 0.015)
	n.set_meta("r", r * 0.9)
	return n


static func hill(size: Vector3, c: Color) -> Node3D:
	var n := _n()
	T.add(n, T.sphere(1.0, 24), c, Vector3.ZERO, size, Vector3.ZERO, 0.0)
	return n


static func cloud(s := 1.0) -> Node3D:
	var n := _n()
	var m := T.glow(Color(1, 1, 1))
	for b in [[Vector3(0, 0, 0), 1.6], [Vector3(-1.7, -0.3, 0), 1.1], [Vector3(1.8, -0.25, 0), 1.2], [Vector3(0.7, 0.6, 0), 1.0]]:
		T.add(n, T.sphere(b[1], 12), m, b[0], Vector3(1, 0.75, 1))
	n.scale = Vector3.ONE * s
	return n

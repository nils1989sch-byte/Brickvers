extends RefCounted
## Small toolkit for the cartoon 3D look: toon-shaded materials with an ink outline
## (inverted hull), primitive meshes, soft blob shadows, sparkle textures, billboards.

const INK := Color(0.32, 0.22, 0.15)
const WATER := preload("res://assets/shaders/water.gdshader")

static var _mats := {}
static var _star: Texture2D
static var _blob: Texture2D


static func mat(c: Color, outline := 0.03) -> StandardMaterial3D:
	var key := "%s/%.3f" % [c.to_html(), outline]
	if _mats.has(key):
		return _mats[key]
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.diffuse_mode = BaseMaterial3D.DIFFUSE_TOON
	m.specular_mode = BaseMaterial3D.SPECULAR_DISABLED
	m.roughness = 1.0
	if outline > 0.0:
		var o := StandardMaterial3D.new()
		o.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		o.cull_mode = BaseMaterial3D.CULL_FRONT
		o.grow = true
		o.grow_amount = outline
		o.albedo_color = INK
		m.next_pass = o
	_mats[key] = m
	return m


static func glow(c: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.albedo_color = c
	return m


static func ground(tex_path: String, tile := 4.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_texture = load(tex_path)
	m.albedo_color = Color(0.8, 0.8, 0.8)
	m.uv1_triplanar = true
	m.uv1_world_triplanar = true
	m.uv1_scale = Vector3.ONE / tile
	m.diffuse_mode = BaseMaterial3D.DIFFUSE_TOON
	m.specular_mode = BaseMaterial3D.SPECULAR_DISABLED
	m.roughness = 1.0
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	return m


static func water(deep := Color(0.22, 0.62, 0.72), freq := 1.0) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = WATER
	m.set_shader_parameter("deep", deep)
	m.set_shader_parameter("freq", freq)
	return m


static func sphere(r := 0.5, seg := 18) -> SphereMesh:
	var m := SphereMesh.new()
	m.radius = r
	m.height = r * 2.0
	m.radial_segments = seg
	m.rings = maxi(seg / 2, 3)
	return m


static func cyl(top: float, bottom: float, h: float, seg := 14) -> CylinderMesh:
	var m := CylinderMesh.new()
	m.top_radius = top
	m.bottom_radius = bottom
	m.height = h
	m.radial_segments = seg
	m.rings = 1
	return m


static func box(size: Vector3) -> BoxMesh:
	var m := BoxMesh.new()
	m.size = size
	return m


static func prism(size: Vector3) -> PrismMesh:
	var m := PrismMesh.new()
	m.size = size
	return m


## Adds a mesh to parent. material may be a Color (toon + outline) or a Material.
static func add(parent: Node3D, mesh: Mesh, material, pos := Vector3.ZERO, scl := Vector3.ONE, rot := Vector3.ZERO, outline := 0.03) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	if material is Color:
		mi.material_override = mat(material, outline)
	else:
		mi.material_override = material
	mi.position = pos
	mi.scale = scl
	mi.rotation_degrees = rot
	parent.add_child(mi)
	return mi


static func star_tex() -> Texture2D:
	if _star:
		return _star
	var n := 64
	var img := Image.create(n, n, false, Image.FORMAT_RGBA8)
	for y in n:
		for x in n:
			var u := (x + 0.5) / n * 2.0 - 1.0
			var v := (y + 0.5) / n * 2.0 - 1.0
			var star := clampf(1.0 - absf(u * v) * 14.0 - (u * u + v * v) * 0.9, 0.0, 1.0)
			var core := clampf(1.0 - sqrt(u * u + v * v) * 3.2, 0.0, 1.0)
			img.set_pixel(x, y, Color(1, 1, 1, clampf(star + core, 0.0, 1.0)))
	_star = ImageTexture.create_from_image(img)
	return _star


static func blob_tex() -> Texture2D:
	if _blob:
		return _blob
	var g := Gradient.new()
	g.offsets = PackedFloat32Array([0.0, 0.55, 1.0])
	g.colors = PackedColorArray([Color(0.18, 0.11, 0.05, 0.42), Color(0.18, 0.11, 0.05, 0.3), Color(0.18, 0.11, 0.05, 0.0)])
	var t := GradientTexture2D.new()
	t.gradient = g
	t.fill = GradientTexture2D.FILL_RADIAL
	t.fill_from = Vector2(0.5, 0.5)
	t.fill_to = Vector2(1.0, 0.5)
	t.width = 64
	t.height = 64
	_blob = t
	return _blob


## A soft round shadow lying on the ground.
static func blob(radius: float) -> MeshInstance3D:
	var q := QuadMesh.new()
	q.size = Vector2(radius * 2.0, radius * 2.0)
	q.orientation = PlaneMesh.FACE_Y
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.albedo_texture = blob_tex()
	m.render_priority = -1
	var mi := MeshInstance3D.new()
	mi.mesh = q
	mi.material_override = m
	mi.position.y = 0.02
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return mi


## A flat 2D character standing in the 3D world, always turned to the camera.
static func billboard(tex: Texture2D) -> Sprite3D:
	var s := Sprite3D.new()
	s.texture = tex
	s.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	s.alpha_cut = SpriteBase3D.ALPHA_CUT_OPAQUE_PREPASS
	s.shaded = false
	s.double_sided = true
	s.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	s.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return s


## A little twinkling star that pops up and fades (hint for not-yet-photographed animals).
static func sparkle(parent: Node, pos: Vector3, size := 0.22, color := Color(1.0, 0.95, 0.6)) -> void:
	var s := Sprite3D.new()
	s.texture = star_tex()
	s.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	s.shaded = false
	s.modulate = color
	s.no_depth_test = false
	s.pixel_size = size / 64.0
	s.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(s)
	s.global_position = pos
	s.scale = Vector3.ONE * 0.1
	var tw := s.create_tween()
	tw.tween_property(s, "scale", Vector3.ONE, 0.25).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_property(s, "scale", Vector3.ONE * 0.05, 0.5).set_delay(0.2)
	tw.tween_callback(s.queue_free)

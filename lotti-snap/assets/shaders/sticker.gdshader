shader_type canvas_item;
// White "sticker" outline around a transparent sprite, optional silhouette mode.
uniform float width = 14.0;               // outline width in texture pixels
uniform vec4 outline_color : source_color = vec4(1.0, 1.0, 1.0, 1.0);
uniform float silhouette = 0.0;
uniform float shadow = 0.22;              // soft drop shadow under the sticker           // 1 = flat silhouette (not yet found)
uniform vec4 silhouette_color : source_color = vec4(0.42, 0.36, 0.33, 0.35);

void fragment() {
	vec4 c = texture(TEXTURE, UV);
	vec2 px = TEXTURE_PIXEL_SIZE * width;
	float a = 0.0;
	for (int i = 0; i < 16; i++) {
		float ang = 6.2831853 * float(i) / 16.0;
		vec2 d = vec2(cos(ang), sin(ang));
		a = max(a, texture(TEXTURE, UV + d * px).a);
		a = max(a, texture(TEXTURE, UV + d * px * 0.5).a);
	}
	// drop shadow: outline shape shifted down-right
	float sa = 0.0;
	vec2 so = TEXTURE_PIXEL_SIZE * vec2(width * 0.35, width * 0.6);
	for (int i = 0; i < 8; i++) {
		float ang = 6.2831853 * float(i) / 8.0;
		sa = max(sa, texture(TEXTURE, UV - so + vec2(cos(ang), sin(ang)) * px).a);
	}
	vec4 sh = vec4(0.3, 0.2, 0.1, sa * shadow);
	vec4 o = outline_color;
	o.a *= a;
	vec4 col = mix(o, vec4(c.rgb, 1.0), c.a);
	col.a = max(o.a, c.a);
	col = mix(sh, col, col.a);
	col.a = max(col.a, sh.a);
	if (silhouette > 0.5) {
		col = vec4(silhouette_color.rgb, silhouette_color.a * c.a);
	}
	COLOR = col * COLOR;
}

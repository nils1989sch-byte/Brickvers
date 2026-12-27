shader_type canvas_item;
// Camera viewfinder: dims everything outside a rounded frame and draws a grey bezel.
uniform vec4 frame_rect = vec4(230.0, 100.0, 820.0, 520.0);
uniform vec2 screen_size = vec2(1280.0, 720.0);
uniform float radius = 34.0;
uniform float border = 12.0;
uniform vec4 dim_color : source_color = vec4(0.10, 0.12, 0.16, 0.42);
uniform vec4 bezel_color : source_color = vec4(0.62, 0.65, 0.69, 0.96);

float sd_round_box(vec2 p, vec2 b, float r) {
	vec2 q = abs(p) - b + r;
	return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void fragment() {
	vec2 px = UV * screen_size;
	vec2 c = frame_rect.xy + frame_rect.zw * 0.5;
	float d = sd_round_box(px - c, frame_rect.zw * 0.5, radius);
	float inside = 1.0 - smoothstep(-1.0, 1.0, d);
	float outer = 1.0 - smoothstep(border - 1.0, border + 1.0, d);
	float band = outer * (1.0 - inside);
	vec4 col = dim_color * (1.0 - inside);
	col = mix(col, bezel_color, band);
	// soft inner shadow just inside the bezel
	float sh = (1.0 - smoothstep(0.0, 18.0, -d)) * inside * 0.18;
	col = mix(col, vec4(0.0, 0.0, 0.0, 1.0), sh * (1.0 - band));
	col.a = max(col.a, sh);
	COLOR = col;
}

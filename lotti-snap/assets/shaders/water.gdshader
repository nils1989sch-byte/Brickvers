shader_type spatial;
render_mode unshaded, cull_disabled;
// Cartoon water: flat color with drifting light glints (world-space, so tiles never show).
uniform vec4 deep : source_color = vec4(0.22, 0.62, 0.72, 1.0);
uniform vec4 shine : source_color = vec4(0.72, 0.93, 0.95, 1.0);
uniform float freq = 1.0;
varying vec3 wpos;

void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	float a = sin(wpos.x * 1.3 * freq + TIME * 1.1 + sin(wpos.z * 0.9 * freq + TIME * 0.6) * 2.0);
	float b = sin(wpos.z * 2.4 * freq - TIME * 1.4 + wpos.x * 0.5);
	float hl = smoothstep(0.82, 0.97, a * 0.5 + 0.5) * smoothstep(0.3, 0.9, b * 0.5 + 0.5);
	ALBEDO = mix(deep.rgb, shine.rgb, hl * 0.85);
}

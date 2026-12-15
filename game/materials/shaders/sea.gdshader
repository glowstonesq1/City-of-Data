shader_type spatial;
// The Arabian Sea off a city beach: brown-green, short chop, foam where it meets the sand.
render_mode cull_disabled;
global uniform float rain;
global uniform float night;
uniform sampler2D noise : filter_linear_mipmap, repeat_enable;
varying vec3 wp;

void vertex() {
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	VERTEX.y += (sin(wp.x * 0.16 + TIME * 0.9) + sin(wp.z * 0.11 + wp.x * 0.07 + TIME * 0.6)) * 0.055 * (1.0 + rain);
}

void fragment() {
	vec2 p = wp.xz;
	float a = texture(noise, p * 0.045 + vec2(TIME * 0.012, TIME * 0.006)).r;
	float b = texture(noise, p * 0.11 - vec2(TIME * 0.017, -TIME * 0.010)).r;
	float c = texture(noise, p * 0.33 + vec2(-TIME * 0.03, TIME * 0.02)).r;
	vec2 slope = vec2(a - texture(noise, p * 0.045 + vec2(TIME * 0.012 + 0.012, TIME * 0.006)).r, b - texture(noise, p * 0.11 - vec2(TIME * 0.017, -TIME * 0.010 - 0.02)).r) * 1.9 + (c - 0.5) * 0.10;
	vec3 n = normalize(vec3(slope.x, 1.0, slope.y));
	NORMAL = normalize((VIEW_MATRIX * vec4(n, 0.0)).xyz);
	float swash = -245.5 - 2.6 * sin(TIME * 0.42 + p.y * 0.045) - 2.0 * a;  // where each wave gives up
	float shore = smoothstep(-268.0, -246.0, p.x);
	float foam = smoothstep(0.0, 1.6, p.x - swash + 1.4) * smoothstep(0.42, 0.62, c + 0.15);
	foam = max(foam, smoothstep(0.66, 0.78, b * 0.6 + c * 0.45) * 0.30 * (0.4 + shore));
	vec3 deep = mix(vec3(0.030, 0.085, 0.090), vec3(0.16, 0.17, 0.12), shore);
	ALBEDO = mix(deep, vec3(0.80, 0.82, 0.78), foam);
	ROUGHNESS = mix(0.10 + rain * 0.18, 0.8, foam);
	SPECULAR = 0.6;
	METALLIC = 0.0;
}

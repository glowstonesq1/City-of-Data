shader_type spatial;
// Roads, footpaths, maidan. World-space UVs, a second surface breaking through, oil and damp, and real puddles in the rain.
global uniform float wetness;
global uniform float rain;

uniform sampler2D albedo_tex : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D normal_tex : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D arm_tex : filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D albedo_b : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D normal_b : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D noise : filter_linear_mipmap, repeat_enable;
uniform float scale_a = 0.4;
uniform float scale_b = 0.4;
uniform float blend_lo = 0.62;
uniform float blend_hi = 0.72;
uniform vec3 tone : source_color = vec3(1.0);
uniform float puddle = 1.0;
varying vec3 wp;

void vertex() {
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

float ripple(vec2 p, float t) {
	vec2 c = floor(p);
	float h = fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453);
	float age = fract(t + h);
	vec2 centre = 0.3 + 0.4 * fract(vec2(h * 17.0, h * 31.0));
	float d = length(fract(p) - centre);
	return sin((d - age * 0.45) * 60.0) * smoothstep(0.06, 0.0, abs(d - age * 0.45)) * (1.0 - age);
}

void fragment() {
	vec2 p = wp.xz;
	float broad = texture(noise, p * 0.021).r;
	float mid = texture(noise, p * 0.13 + 0.5).r;
	float patchy = smoothstep(blend_lo, blend_hi, broad * 0.6 + mid * 0.4);
	// break up tiling by crossfading two scales
	vec3 a = mix(texture(albedo_tex, p * scale_a).rgb, texture(albedo_tex, p.yx * scale_a * 0.37 + 0.21).rgb, 0.35);
	vec3 b = texture(albedo_b, p * scale_b).rgb;
	vec3 arm = texture(arm_tex, p * scale_a).rgb;
	vec3 col = mix(a, b, patchy) * tone * mix(0.80, 1.14, broad) * COLOR.rgb;
	float oil = smoothstep(0.60, 0.80, texture(noise, p * 0.37).r) * 0.25;
	col *= 1.0 - oil;
	vec3 n = mix(texture(normal_tex, p * scale_a).rgb, texture(normal_b, p * scale_b).rgb, patchy);
	float flat_up = smoothstep(0.85, 0.98, normalize((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz).y);
	float depth = smoothstep(0.64 - wetness * 0.26 * puddle, 0.72 - wetness * 0.20 * puddle, texture(noise, p * 0.052 + 0.13).r * 0.75 + mid * 0.25) * flat_up * smoothstep(0.15, 0.6, wetness);
	float damp = wetness * (0.55 + 0.45 * mid);
	ALBEDO = mix(col * mix(1.0, 0.50, damp), col * 0.24, depth);
	ROUGHNESS = mix(mix(arm.g, 0.34, damp * 0.85), 0.02, depth);
	SPECULAR = mix(0.4, 0.6, depth);
	float r = (ripple(p * 2.1, TIME * 1.3) + ripple(p * 3.3 + 4.0, TIME * 1.7)) * rain;
	vec3 calm = vec3(0.5 + r * 0.10, 0.5 + r * 0.08, 1.0);
	NORMAL_MAP = mix(n, calm, depth);
	NORMAL_MAP_DEPTH = mix(1.0, 0.6, depth);
	AO = mix(arm.r, 1.0, depth);
}

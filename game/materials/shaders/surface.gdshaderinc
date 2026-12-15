// Shared by every kit surface: scanned texture, vertex-colour paint, city grime, monsoon wetness.
global uniform float wetness;

uniform sampler2D albedo_tex : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D normal_tex : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D arm_tex : filter_linear_mipmap_anisotropic, repeat_enable;
uniform vec3 tex_mean = vec3(0.5);
uniform float uv_scale = 0.5;
uniform float tint : hint_range(0.0, 1.0) = 1.0;   // 1: paint colour with texture detail, 0: texture times paint
uniform float grime : hint_range(0.0, 1.0) = 0.5;
uniform float rough_mul = 1.0;
uniform float metal_mul = 0.0;
uniform float normal_strength = 1.0;
uniform float takes_paint = 0.0;  // plaster only: lets each building instance have its own colour
instance uniform vec3 paint : source_color, instance_index(0) = vec3(1.0);
uniform sampler2D grime_noise : filter_linear_mipmap, repeat_enable;

varying vec3 world_pos;
varying vec3 world_nrm;

void vertex() {
	world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	world_nrm = normalize(MODEL_NORMAL_MATRIX * NORMAL);
}

void fragment() {
	vec2 uv = UV * uv_scale;
	vec3 t = texture(albedo_tex, uv).rgb;
	vec3 arm = texture(arm_tex, uv).rgb;
	vec3 base = mix(t * COLOR.rgb, COLOR.rgb * clamp(t / tex_mean, 0.0, 2.2), tint);
	base *= mix(vec3(1.0), paint, takes_paint);
	float side = 1.0 - abs(world_nrm.y);
	vec2 wall = vec2(world_pos.x + world_pos.z, world_pos.y);
	float streak = texture(grime_noise, wall * vec2(0.31, 0.018)).r;
	float blotch = texture(grime_noise, wall * 0.043 + 0.37).r;
	float low = smoothstep(1.3, 0.0, world_pos.y + (blotch - 0.5) * 1.2);
	float dirt = grime * side * (smoothstep(0.50, 0.74, streak) * smoothstep(0.30, 0.65, blotch) * 0.75 + low * 0.45);
	base = mix(base, base * vec3(0.30, 0.27, 0.23), clamp(dirt, 0.0, 0.85));
	base *= mix(0.88, 1.10, blotch);
	float up = smoothstep(0.2, 0.9, world_nrm.y);
	float wet = wetness * mix(0.45 * smoothstep(0.35, 0.65, streak), 1.0, up);
	ALBEDO = base * mix(1.0, 0.62, wet);
	ROUGHNESS = clamp(mix(arm.g * rough_mul, 0.22, wet * 0.8), 0.03, 1.0);
	METALLIC = arm.b * metal_mul;
	AO = arm.r;
	NORMAL_MAP = texture(normal_tex, uv).rgb;
	NORMAL_MAP_DEPTH = normal_strength;
}

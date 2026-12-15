shader_type spatial;
render_mode cull_disabled, depth_prepass_alpha;
// Leaf cards and potted plants: alpha from texture (or solid), wind sway, light through the leaf.
global uniform float wetness;
global uniform float wind;
uniform sampler2D albedo_tex : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform bool cards = true;
varying vec3 wp;

void vertex() {
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float s = sin(TIME * 1.7 + wp.x * 0.7 + wp.z * 0.5) + 0.5 * sin(TIME * 4.3 + wp.x * 2.1 + wp.y);
	VERTEX += vec3(s, 0.3 * s, 0.6 * s) * wind * 0.035 * COLOR.a;
}

void fragment() {
	vec4 t = cards ? texture(albedo_tex, UV) : vec4(1.0);
	if (t.a < 0.42) { discard; }
	ALBEDO = t.rgb * COLOR.rgb * mix(1.0, 0.75, wetness);
	ROUGHNESS = mix(0.62, 0.25, wetness);
	SPECULAR = 0.35;
	BACKLIGHT = ALBEDO * 0.55;
	if (!FRONT_FACING) { NORMAL = -NORMAL; }
}

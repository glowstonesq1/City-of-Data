shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, blend_add;
// A marker you can see from across the maidan and barely notice once you stand in it.
uniform vec3 tint : source_color = vec3(1.0);
varying float away;

void vertex() {
	away = distance(CAMERA_POSITION_WORLD, (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz);
}

void fragment() {
	float rise = pow(UV.y * 2.0 > 1.0 ? 1.0 : UV.y * 2.0, 2.5);
	ALBEDO = tint;
	ALPHA = rise * mix(0.05, 0.34, smoothstep(4.0, 14.0, away));
}

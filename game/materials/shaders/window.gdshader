shader_type spatial;
render_mode cull_disabled;
// Glass with a suggestion of a room behind it. COLOR holds four random numbers per window.
global uniform float night;
global uniform float wetness;

void fragment() {
	vec4 r = COLOR;
	float lit = step(r.a, night * 0.58);
	float curtain = step(0.45, r.g) * smoothstep(0.02, 0.06, abs(fract(UV.x + r.b) - 0.5) - (0.10 + 0.32 * r.r));
	vec3 cloth = 0.5 + 0.4 * cos(6.283 * (r.r + vec3(0.0, 0.33, 0.60)));
	cloth = mix(cloth, vec3(0.8, 0.74, 0.62), 0.55) * (0.75 + 0.25 * sin(UV.x * 70.0));
	vec3 room = mix(vec3(0.020, 0.024, 0.028), cloth * 0.16, curtain);
	ALBEDO = room;
	ROUGHNESS = 0.07;
	SPECULAR = 0.65;
	METALLIC = 0.0;
	vec3 lamp = mix(vec3(1.0, 0.66, 0.34), vec3(0.78, 0.90, 1.0), step(0.62, r.b));
	float falloff = 0.45 + 0.75 * UV.y;
	EMISSION = lit * lamp * falloff * mix(1.5, 0.85, curtain) * mix(vec3(1.0), cloth, curtain);
}

shader_type spatial;
// World-space pavers (footpath) or asphalt (road) for dev scenes. Real street surfaces come from Blender.

uniform bool asphalt = false;
uniform sampler2D grain : filter_linear_mipmap_anisotropic, repeat_enable;
varying vec3 world_pos;

void vertex() {
	world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec2 p = world_pos.xz;
	float fine = texture(grain, p * 1.7).r;
	float broad = texture(grain, p * 0.11).r;
	if (asphalt) {
		ALBEDO = mix(vec3(0.045, 0.045, 0.048), vec3(0.11, 0.105, 0.10), fine * 0.6 + broad * 0.4);
		ROUGHNESS = 0.92 - broad * 0.15;
	} else {
		vec2 tile = p / 0.4;
		vec2 edge = abs(fract(tile) - 0.5);
		float w = fwidth(tile.x) + fwidth(tile.y);
		float joint = smoothstep(0.490 - w * 0.5, 0.494, max(edge.x, edge.y)) * (1.0 - smoothstep(0.15, 0.6, w)); // fade before it aliases
		float tint = fract(sin(dot(floor(tile), vec2(12.99, 78.23))) * 43758.5);
		vec3 paver = mix(vec3(0.24, 0.215, 0.18), vec3(0.33, 0.30, 0.26), tint * 0.5 + fine * 0.5);
		ALBEDO = mix(paver * mix(0.72, 1.05, broad), vec3(0.07, 0.06, 0.05), joint);
		ROUGHNESS = 0.9;
	}
}

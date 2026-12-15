shader_type spatial;
global uniform float night;
global uniform float wetness;
uniform sampler2D albedo_tex : source_color, filter_linear_mipmap_anisotropic;
uniform float glow = 0.9;
uniform bool rotates = false;  // hoardings: each building shows a different one of the four
instance uniform float page : instance_index(1) = 0.0;  // slot 0 belongs to surface.gdshaderinc paint

void fragment() {
	vec2 uv = rotates ? fract(UV + vec2(mod(page, 2.0), floor(page * 0.5)) * 0.5) : UV;
	vec3 t = texture(albedo_tex, uv).rgb;
	ALBEDO = t * 0.92;
	ROUGHNESS = mix(0.55, 0.25, wetness);
	EMISSION = t * night * glow;
}

shader_type sky;
render_mode use_half_res_pass;
// Mumbai sky: sea haze, drifting cumulus, flat monsoon grey, sodium glow on the clouds at night.
uniform vec3 zenith : source_color = vec3(0.20, 0.40, 0.68);
uniform vec3 horizon : source_color = vec3(0.78, 0.82, 0.84);
uniform vec3 sun_tint : source_color = vec3(1.0, 0.92, 0.78);
uniform float cover : hint_range(0.0, 1.0) = 0.35;
uniform float storm : hint_range(0.0, 1.0) = 0.0;
uniform float night_amount : hint_range(0.0, 1.0) = 0.0;
uniform float energy = 1.0;
uniform sampler2D noise : filter_linear_mipmap, repeat_enable;

void sky() {
	vec3 d = EYEDIR;
	float h = max(d.y, 0.0);
	vec3 col = mix(horizon, zenith, pow(h, 0.48));
	float s = max(dot(d, LIGHT0_DIRECTION), 0.0);
	float day = 1.0 - night_amount;
	col += sun_tint * (pow(s, 6.0) * 0.16 + pow(s, 60.0) * 0.30) * (1.0 - storm) * day;
	if (d.y > 0.015) {
		vec2 p = d.xz / (d.y + 0.14);
		vec2 drift = vec2(TIME * 0.0022, TIME * 0.0009);
		float n = texture(noise, p * 0.085 + drift).r * 0.60 + texture(noise, p * 0.22 - drift * 1.7).r * 0.28 + texture(noise, p * 0.61 + drift).r * 0.12;
		float amount = mix(cover, 1.0, storm);
		float c = smoothstep(0.66 - amount * 0.34, 0.80 - amount * 0.24, n);
		float depth = smoothstep(0.5, 0.85, n);
		vec3 lit = mix(vec3(1.02, 1.0, 0.97), sun_tint * 1.25, pow(s, 3.0) * 0.7);
		vec3 cloud = mix(lit, vec3(0.62, 0.66, 0.72), depth * 0.55);
		cloud = mix(cloud, vec3(0.30, 0.33, 0.37) * (0.75 + 0.5 * n), storm);
		cloud = mix(cloud, vec3(0.055, 0.048, 0.050) + vec3(0.07, 0.042, 0.02) * exp(-h * 3.0), night_amount);
		col = mix(col, cloud * mix(1.0, length(horizon) * 0.62, 0.4), c * smoothstep(0.015, 0.16, d.y) * mix(0.9, 1.0, storm));
		if (night_amount > 0.3 && !AT_CUBEMAP_PASS) {
			vec2 g = floor(p * 420.0);
			float star = step(0.9988, fract(sin(dot(g, vec2(12.9898, 78.233))) * 43758.5453));
			col += star * 0.5 * night_amount * (1.0 - c) * h;
		}
	}
	col = mix(col, vec3(0.34, 0.37, 0.40) * mix(1.0, 0.12, night_amount), storm * 0.55);
	if (LIGHT0_ENABLED && !AT_CUBEMAP_PASS) {
		col += sun_tint * smoothstep(0.99985, 0.99995, dot(d, LIGHT0_DIRECTION)) * 9.0 * (1.0 - storm) * day;
	}
	if (d.y < 0.0) {
		col = mix(horizon, vec3(0.30, 0.28, 0.25) * max(day, 0.08), smoothstep(0.0, -0.25, d.y));
	}
	COLOR = col * energy;
}

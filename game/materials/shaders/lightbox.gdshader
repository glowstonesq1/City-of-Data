shader_type spatial;
global uniform float night;
void fragment() {
	ALBEDO = COLOR.rgb;
	EMISSION = COLOR.rgb * mix(0.9, 3.2, night);
}

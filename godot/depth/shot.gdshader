shader_type spatial;
render_mode fog_disabled;
// A weapon in flight: its colours are in its corners, and beside them how much it gleams (UV.x) and shines by itself
// (UV.y), as in client/projectileShapes.ts. The haze must not wash it out, for it is a few pixels large.

void vertex() {
	COLOR.rgb = mix(pow((COLOR.rgb + 0.055) / 1.055, vec3(2.4)), COLOR.rgb / 12.92, lessThan(COLOR.rgb, vec3(0.04045)));
}

void fragment() {
	ALBEDO = COLOR.rgb;
	METALLIC = 0.0;
	SPECULAR = clamp(UV.x * 0.6, 0.0, 1.0);
	ROUGHNESS = clamp(0.75 - UV.x * 0.4, 0.22, 1.0);
	// A little light of its own, so that its colours are told also at night and in a cavern
	EMISSION = COLOR.rgb * (0.12 + 0.5 * UV.y);
}

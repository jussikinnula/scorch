shader_type spatial;
render_mode cull_disabled, shadows_disabled;
// A stone on the slopes (growth.gd), in the colour of the rock of the land. Light comes through it a little, for the sun is
// behind the field and the side that is seen would be black.

uniform sampler2D noise : filter_linear_mipmap, repeat_enable;

varying vec3 at;

void vertex() {
	at = VERTEX * 100.0;
}

void fragment() {
	float grain = texture(noise, vec2(at.x + at.z * 0.7, at.y + at.z * 0.4) * 0.35).r;
	ALBEDO = COLOR.rgb * (0.55 + 0.9 * grain);
	// The corners of the ball go the other way around (plants.gd)
	NORMAL = FRONT_FACING ? -NORMAL : NORMAL;
	BACKLIGHT = ALBEDO * 0.6;
	ROUGHNESS = 0.95;
	SPECULAR = 0.1;
}

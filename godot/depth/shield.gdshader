shader_type spatial;
render_mode unshaded, blend_premul_alpha, depth_test_disabled, fog_disabled, shadows_disabled;
// A shield. It is seen whole, also where it is in the dirt: how far it reaches is a thing to know. It is on a pane in the
// plane of play: a ball beside the eye would be drawn out long, and tell a wrong reach.

#include "res://shaders/shield.gdshaderinc"

void fragment() {
	vec4 drawn = shield((UV * 2.0 - 1.0) * ROOM);
	ALBEDO = drawn.rgb;
	ALPHA = drawn.a;
	PREMUL_ALPHA_FACTOR = 1.0;
}

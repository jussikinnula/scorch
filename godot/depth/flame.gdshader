shader_type spatial;
render_mode unshaded, blend_premul_alpha, cull_disabled, shadows_disabled, fog_disabled, depth_draw_never;
// The flames that come up behind a wreck: panes a little behind it, so that it is seen against them.

#include "res://shaders/flame.gdshaderinc"

uniform sampler3D volume : filter_linear, repeat_enable;
uniform float number = 0.0;
// Before lit ground a flame is less bright than before the sky, or it would be white
uniform vec3 dims = vec3(1.0);
// Of many that are drawn at once each has its own (streams.gd)
varying flat float own_number;

void vertex() {
	own_number = number + INSTANCE_CUSTOM.x;
}

void fragment() {
	vec4 seen = flame_at(volume, vec2(UV.x * 2.0 - 1.0, 1.0 - UV.y), own_number, TIME);
	ALBEDO = seen.rgb * dims;
	ALPHA = seen.a;
}

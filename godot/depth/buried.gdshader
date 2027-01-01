shader_type spatial;
render_mode unshaded, shadows_disabled, fog_disabled, blend_mix, depth_draw_always;
// What of a tank is under the ground, drawn faintly through it (tanks.gd), so that its player finds it and sees which way its
// gun points. Only what the dirt hides is drawn: what is in sight is the tank itself.
//
// It is drawn three times. The first time only its depth, moved in front of all the rest, so that of the tank itself what is
// nearest is seen the next times (buried_seen.gdshader), and not the wheels of the other side through the hull.

#include "buried.gdshaderinc"

void vertex() {
	POSITION = in_front(PROJECTION_MATRIX * (MODELVIEW_MATRIX * vec4(VERTEX + NORMAL * EDGE, 1.0)), 0.0);
}

void fragment() {
	ALBEDO = vec3(0.0);
	ALPHA = 0.0;
}

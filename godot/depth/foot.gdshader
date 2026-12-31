shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, depth_draw_never;
// The shade at the foot of a tree or a stone on the slopes (growth.gd): without it they seem to float.

void fragment() {
	ALBEDO = vec3(0.0);
	ALPHA = 0.55 * smoothstep(1.0, 0.1, length(UV * 2.0 - 1.0));
}

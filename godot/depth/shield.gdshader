shader_type spatial;
render_mode unshaded, blend_add, depth_test_disabled, fog_disabled, shadows_disabled;
// A shield: a thin bubble that is brightest at its rim. It is seen whole, also where it is in the dirt: how far it
// reaches is a thing to know.

uniform sampler2D noise : filter_linear_mipmap, repeat_enable;
uniform vec3 color : source_color = vec3(0.35, 0.75, 1.0);
uniform float strength = 1.0;
uniform bool thick = false;

void fragment() {
	// On a pane in the plane of play: a ball beside the eye would be drawn out long, and tell a wrong reach
	vec2 p = (UV * 2.0 - 1.0) * vec2(1.0, -1.0) * 1.05;
	float r = length(p);
	float inside = smoothstep(1.0, 1.0 - fwidth(r) * 1.5, r);
	vec3 ball = vec3(p, sqrt(max(0.0, 1.0 - r * r)));
	float rim = pow(1.0 - ball.z, thick ? 1.6 : 2.6);
	float film = texture(noise, ball.xy * 0.22 + ball.z * 0.1 + vec2(TIME * 0.05, -TIME * 0.03)).r;
	float shine = pow(max(0.0, dot(ball, normalize(vec3(-0.45, 0.6, 0.66)))), 60.0);
	ALBEDO = color * (rim * 1.25 + 0.03 + 0.16 * smoothstep(0.5, 0.8, film) + shine * 1.2) * (0.35 + 0.65 * strength) * inside;
}

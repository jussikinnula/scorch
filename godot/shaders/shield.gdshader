shader_type canvas_item;
render_mode blend_add;
// A shield: a thin bubble that is brightest at its rim, with something moving on it.

uniform sampler2D noise : filter_linear_mipmap, repeat_enable;
uniform vec3 color : source_color = vec3(0.35, 0.75, 1.0);
uniform float strength = 1.0;
uniform bool thick = false;

void fragment() {
	vec2 p = (UV * 2.0 - 1.0) * 1.15;
	float r = length(p);
	float rim = pow(clamp(r, 0.0, 1.0), thick ? 3.5 : 7.0) * smoothstep(1.0, 0.965, r);
	float film = texture(noise, p * 0.22 + vec2(TIME * 0.05, -TIME * 0.03)).r;
	float shine = pow(max(0.0, 1.0 - length(p - vec2(-0.38, -0.5)) * 2.2), 2.0);
	float body = (0.05 + 0.22 * smoothstep(0.5, 0.8, film)) * smoothstep(1.0, 0.96, r);
	COLOR = vec4(color * (rim * 1.7 + body + shine * 0.7) * (0.35 + 0.65 * strength), 1.0);
}

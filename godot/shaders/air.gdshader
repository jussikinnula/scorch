shader_type canvas_item;
render_mode blend_add;
// The haze of the air, lit by the explosions: the hills cast shadows into it.

#include "field.gdshaderinc"

uniform float haze = 0.5;

varying vec2 at;

void vertex() {
	at = VERTEX;
}

void fragment() {
	vec3 glow = vec3(0.0);
	bool dirt = depth_in(runs, at) >= 0.0;
	float mist = 0.65 + 0.7 * texture(noise, at / vec2(900.0, 500.0) + vec2(TIME * 0.006, 0.0)).r;
	for (int i = 0; i < light_count; i++) {
		float far = distance(at, lights[i].xy);
		if (far > lights[i].z) continue;
		float fade = pow(1.0 - far / lights[i].z, 3.0);
		float through = exp(-dirt_between(at, lights[i].xy, 18, dither(FRAGCOORD.xy)) / 22.0);
		glow += light_colors[i] * lights[i].w * fade * through;
	}
	COLOR = vec4(glow * haze * mist * (dirt ? 0.12 : 0.4), 1.0);
}

shader_type canvas_item;
// What is done to the finished picture: the waves of pressure bend it, the sun shines past the edges of the hills, and the
// corners are a little darker.

uniform sampler2D screen : hint_screen_texture, filter_linear, repeat_disable;
// Each wave, in parts of the height of the picture: where it is, its radius and how strong it is
uniform vec4 waves[4];
uniform int wave_count = 0;
uniform vec2 sun = vec2(0.5, 0.7);
uniform float rays = 0.5;
uniform float aspect = 1.7778;

void fragment() {
	vec2 uv = SCREEN_UV;
	vec2 p = uv * vec2(aspect, 1.0);
	vec2 bend = vec2(0.0);
	for (int i = 0; i < wave_count; i++) {
		vec2 way = p - waves[i].xy;
		float far = length(way);
		float ring = (far - waves[i].z) / 0.045;
		bend += normalize(way + 1e-5) * exp(-ring * ring) * waves[i].w;
	}
	bend /= vec2(aspect, 1.0);
	vec3 color;
	color.r = texture(screen, uv - bend * 1.12).r;
	color.g = texture(screen, uv - bend).g;
	color.b = texture(screen, uv - bend * 0.88).b;

	if (rays > 0.0) {
		vec2 way = (sun - uv) / 28.0;
		vec2 step_at = uv + way * fract(52.9829189 * fract(dot(FRAGCOORD.xy, vec2(0.06711056, 0.00583715))));
		vec3 shine = vec3(0.0);
		for (int i = 0; i < 28; i++) {
			shine += max(vec3(0.0), min(texture(screen, step_at).rgb, vec3(4.0)) - 0.9) * (1.0 - float(i) / 40.0);
			step_at += way;
		}
		color += shine / 28.0 * rays * exp(-distance(p, sun * vec2(aspect, 1.0)) * 1.6);
	}
	color *= 1.0 - 0.32 * pow(length((uv - 0.5) * 1.25), 3.0);
	COLOR = vec4(color, 1.0);
}

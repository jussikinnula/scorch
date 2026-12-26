shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled;
// The sky of the flat field on a pane far behind: its colours, the sun, clouds that it lights and stars.

uniform sampler2D noise : filter_linear_mipmap, repeat_enable;
uniform vec2 size = vec2(1280.0, 720.0);
uniform vec2 sun = vec2(600.0, 520.0);
uniform vec3 top : source_color;
uniform vec3 middle : source_color;
uniform vec3 low : source_color;
uniform vec3 sun_color : source_color;
uniform float sun_size = 26.0;
uniform float clouds = 0.6;
uniform float stars = 0.0;
uniform float wind = 0.0;
uniform float flash = 0.0;

// Where on the field the eye sees it from the middle
// How much light there is around the sun: none in a round with a rainbow, which is opposite it
uniform float sun_glow = 1.0;

#include "res://shaders/rain.gdshaderinc"
#include "res://shaders/aurora.gdshaderinc"

varying vec2 at;

void vertex() {
	at = (UV * 1.5 - 0.25) * size;
}

float fbm(vec2 p) {
	return texture(noise, p).r * 0.6 + texture(noise, p * 2.7 + 0.3).r * 0.28 + texture(noise, p * 7.1 + 0.7).r * 0.12;
}

float star(vec2 p) {
	vec2 cell = floor(p / 9.0);
	vec3 random = fract(sin(vec3(dot(cell, vec2(12.9, 78.2)), dot(cell, vec2(39.3, 11.1)), dot(cell, vec2(73.1, 52.2)))) * 43758.5);
	float bright = step(0.955, random.z) * (0.4 + 0.6 * sin(TIME * (1.0 + 2.0 * random.x) + random.y * 40.0) * 0.5 + 0.3);
	return bright * smoothstep(1.3, 0.2, length(p - (cell + 0.2 + 0.6 * random.xy) * 9.0));
}

void fragment() {
	float y = at.y / size.y;
	vec3 color = mix(top, middle, smoothstep(0.0, 0.5, y));
	color = mix(color, low, smoothstep(0.35, 0.85, y));
	color += vec3(0.8, 0.9, 1.2) * star(at) * stars * smoothstep(0.75, 0.2, y);
	color += aurora_at(at / size);
	float far = length((at - sun) * vec2(1.0, 1.25));
	color += sun_color * (0.55 * exp(-far / 210.0) + 0.9 * exp(-far / 60.0)) * sun_glow;
	color = mix(color, sun_color * 5.0, smoothstep(sun_size + 1.5, sun_size - 1.5, length(at - sun)));

	// Two layers of clouds, the nearer one larger and faster, each lit where it is thinner a step towards the sun
	for (int i = 0; i < 2; i++) {
		float near = float(i);
		vec2 cloud_at = vec2(at.x / (1900.0 - 800.0 * near) - TIME * wind * (0.00002 + 0.00002 * near) + near * 0.43, y * (1.2 + y) * (1.0 - 0.3 * near));
		float thick = fbm(cloud_at) + (clouds - 1.0) * 0.55 - near * 0.05;
		float cover = smoothstep(0.42, 0.72, thick) * smoothstep(0.02 - near * 0.2, 0.2, y) * smoothstep(0.86 - near * 0.3, 0.55 - near * 0.3, y);
		float nearer = fbm(cloud_at + normalize(sun - at) * vec2(0.012, 0.03)) + (clouds - 1.0) * 0.55 - near * 0.05;
		float edge = clamp((thick - nearer) * 7.0 + 0.35, 0.0, 1.0);
		vec3 cloud = mix(middle * 0.45 + top * 0.25, sun_color * 1.25 + low * 0.3, edge * (0.35 + 0.65 * exp(-far / 520.0)));
		color = mix(color, cloud, cover * 0.88);
	}
	color = with_shower(color, at, size, noise);
	color += vec3(1.0, 0.75, 0.5) * flash * 0.35;
	ALBEDO = color;
}

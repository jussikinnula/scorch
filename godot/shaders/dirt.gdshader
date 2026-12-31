shader_type canvas_item;
// The dirt: layered rock, lit from its surface. The light of the sun and of the explosions goes a little way into it,
// so that every edge that faces a light is bright and what is behind a hill stays dark.

#include "field.gdshaderinc"
#include "soil.gdshaderinc"

uniform sampler2D marks : filter_nearest;
uniform sampler2D cells : filter_linear_mipmap, repeat_enable;
uniform vec3 light : source_color;
uniform vec3 dark : source_color;
uniform vec3 sun_color : source_color;
uniform vec3 ambient : source_color;
uniform vec2 sun = vec2(600.0, 520.0);
// Shows only where there is dirt, in white, for depth/plane_test.gd
uniform bool mask = false;

varying vec2 at;

void vertex() {
	at = VERTEX;
}

// The top of the first dirt of a column
float ground_top(float x) {
	return texelFetch(runs, ivec2(clamp(int(x), 0, textureSize(runs, 0).x - 1), 0), 0).r;
}

// The relief of the rock: wavy layers, broken by cracks
float relief(vec2 p) {
	float warp = texture(noise, p / vec2(1500.0, 1900.0)).r;
	float y = p.y + warp * 90.0;
	float layers = texture(noise, vec2(p.x / 2600.0, y / 170.0)).r;
	float crack = texture(cells, vec2(p.x / 620.0, y / 330.0)).r;
	float grain = texture(noise, p / 130.0).r;
	return layers * 1.1 + smoothstep(0.0, 0.35, crack) * 0.55 + grain * 0.3;
}

void fragment() {
	vec3 edge = edge_at(at);
	// How much of the pixel of the window is dirt
	float cover = clamp(0.5 - edge.x / sqrt(1.0 + edge.z * edge.z) / fwidth(at.y), 0.0, 1.0);
	if (mask) cover = step(0.5, cover);
	if (cover <= 0.0) discard;
	float depth = max(edge.y, 0.0);
	float h = relief(at);
	vec2 slope = vec2(relief(at + vec2(1.5, 0.0)) - h, relief(at + vec2(0.0, 1.5)) - h);
	vec3 normal = normalize(vec3(-slope * 7.0, 1.0));
	float jitter = dither(FRAGCOORD.xy);

	float layer = texture(noise, vec2(at.x / 3000.0, (at.y + texture(noise, at / vec2(1500.0, 1900.0)).r * 90.0) / 420.0)).r;
	vec3 rock = mix(dark, light, smoothstep(0.25, 0.75, layer)) * (0.55 + 0.45 * h);
	// Grass where nobody has dug, mud and rain, and new snow where somebody has
	vec4 told = soil_at(at.x);
	float fine = texture(noise, at / 21.0).r;
	float patchy = texture(noise, vec2(at.x / 260.0, 0.37)).r;
	bool ground = at.y - depth > told.w - 1.5 || told.r < 1e5;
	float grass = turfed * (1.0 - smoothstep(1.6, 3.4, depth + (fine - 0.5) * 3.0)) * (1.0 - smoothstep(1.0, 3.0, abs(at.y - depth - told.w)));
	rock = mix(rock, turf * (0.7 + 0.8 * fine), grass);
	if (depth_in(marks, at) >= 0.0) rock *= 0.12;
	float mud = at.y < told.b ? mud_in(told) * mix(1.0, 0.5, smoothstep(10.0, 24.0, depth)) : 0.0;
	rock *= mix(vec3(1.0), MUD_WET * 1.3, mud);
	float damp = wet * exp(-depth / 16.0) * (0.55 + 0.45 * smoothstep(0.35, 0.6, patchy)) * float(ground);
	rock *= mix(1.0, 0.5, damp);
	float steep = abs(ground_top(at.x + 3.0) - ground_top(at.x - 3.0)) / 6.0;
	float white = 0.0;
	if (ground) {
		float thick = 6.5 * snow_in(told, patchy) * (0.65 + 0.7 * fine) / (1.0 + 0.5 * steep * steep);
		white = 1.0 - smoothstep(thick * 0.55, thick + 0.01, depth);
	}
	rock = mix(rock, NEW_SNOW, white * 0.92);

	// The sun is low behind the field: it comes over the edges from its side
	vec3 to_sun = normalize(vec3(clamp((sun.x - at.x) / 260.0, -1.0, 1.0), -0.85, 0.5));
	float buried = dirt_between(at, at + normalize(to_sun.xy) * 130.0, 14, jitter);
	float sunny = exp(-buried / 16.0);
	vec3 lit = ambient * 1.7 * (0.62 + 0.38 * exp(-depth / 110.0)) * (0.7 + 0.3 * dot(normal, normalize(vec3(0.0, -1.0, 1.0))));
	lit += sun_color * (sunny * 2.0 + 0.3) * max(0.0, dot(normal, to_sun));
	lit += sun_color * 0.9 * exp(-depth / 2.0) * sunny;

	for (int i = 0; i < light_count; i++) {
		vec2 way = lights[i].xy - at;
		float far = length(way);
		if (far > lights[i].z) continue;
		float fade = pow(1.0 - far / lights[i].z, 2.0);
		float through = exp(-dirt_between(at, lights[i].xy, 16, jitter) / 42.0);
		vec3 to_light = normalize(vec3(way, 60.0));
		lit += light_colors[i] * lights[i].w * fade * through * (0.25 + max(0.0, dot(normal, to_light)));
	}
	// The sky is mirrored on what is wet
	lit += ambient * (2.4 * mud + 1.6 * damp) * exp(-depth / 1.3) * (0.4 + fine) / max(rock, vec3(0.08));
	COLOR = vec4(mask ? vec3(1.0) : rock * lit, cover);
}

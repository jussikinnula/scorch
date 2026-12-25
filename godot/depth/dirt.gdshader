shader_type spatial;
render_mode cull_disabled, shadows_disabled;
// The dirt as a body: a pane in the plane of play, through which the eye goes in. Where there is dirt in the plane of play it
// stops there, by the same rule as the flat field, so that what is told is what is seen, to the pixel. Where there is
// none it goes on from slice to slice until it meets dirt: the ground behind, or the wall of a crater.

#include "dirt.gdshaderinc"

uniform sampler2D noise : filter_linear_mipmap, repeat_enable;
uniform sampler2D cells : filter_linear_mipmap, repeat_enable;
uniform sampler2D marks : filter_nearest;
uniform vec3 light : source_color;
uniform vec3 dark : source_color;
uniform vec3 sun_color : source_color;
uniform vec2 sun = vec2(600.0, 520.0);
// A crater that is still hot: where it is, how large, and how hot
uniform vec4 heat = vec4(0.0);
// Shows only what is dirt in the plane of play, for plane_test.gd
uniform bool mask = false;

const float FAR = 40.0;

varying vec3 pane;

void vertex() {
	pane = to_field((MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz);
}

// How deep under the top of its run a point of the plane of play is, or -1 when it is in none
float depth_in(vec2 p) {
	p.y = min(p.y, size.y - 0.5);
	int column = column_at(p.x);
	for (int i = 0; i < textureSize(front, 0).y; i++) {
		vec4 run = run_at(0, column, i);
		if (run.y <= run.x) break;
		if (p.y >= run.x && p.y < run.y) return p.y - run.x;
	}
	return -1.0;
}

bool burnt(vec2 p) {
	int column = column_at(p.x);
	for (int i = 0; i < textureSize(marks, 0).y; i++) {
		vec2 run = texelFetch(marks, ivec2(column, i), 0).rg;
		if (run.y <= run.x) break;
		if (p.y >= run.x - 1.5 && p.y < run.y + 1.0) return true;
	}
	return false;
}

// How far up or down it is to the nearest edge of dirt in a column: less than nothing inside
float edge_in(int slice, int column, float y) {
	float nearest = FAR;
	int rows = rows_of(slice);
	for (int i = 0; i < rows; i++) {
		vec4 run = run_at(slice, column, i);
		if (run.y <= run.x) break;
		if (y >= run.x && y < run.y) return max(-FAR, run.y >= size.y ? run.x - y : max(run.x - y, y - run.y));
		nearest = min(nearest, y < run.x ? run.x - y : y - run.y);
	}
	return nearest;
}

// Between columns that are a little apart, which rounds off the steps of single pixels
float edge_at(int slice, vec2 p) {
	p.y = min(p.y, size.y - 0.5);
	float x = p.x / 3.0 - 0.5;
	float left = (floor(x) + 0.5) * 3.0;
	return mix(edge_in(slice, column_at(left), p.y), edge_in(slice, column_at(left + 3.0), p.y), fract(x));
}

// The same anywhere in the body
float edge(vec3 p) {
	float deep = clamp(-p.z / apart, 0.0, float(slices));
	int slice = min(int(deep), slices - 1);
	return mix(edge_at(slice, p.xy), edge_at(slice + 1, p.xy), deep - float(slice));
}

float height_at_start(vec3 p) {
	int column = column_at(p.x);
	float deep = clamp(-p.z / apart, 0.0, float(slices));
	int slice = min(int(deep), slices - 1);
	return mix(run_at(slice, column, 0).w, run_at(slice + 1, column, 0).w, deep - float(slice));
}

// The relief of the rock, as in the flat field: wavy layers, broken by cracks. They lean as they go in.
float relief(vec2 p) {
	float warp = texture(noise, p / vec2(1500.0, 1900.0)).r;
	float y = p.y + warp * 90.0;
	float layers = texture(noise, vec2(p.x / 2600.0, y / 170.0)).r;
	float crack = texture(cells, vec2(p.x / 620.0, y / 330.0)).r;
	float grain = texture(noise, p / 130.0).r;
	return layers * 1.1 + smoothstep(0.0, 0.35, crack) * 0.55 + grain * 0.3;
}

void fragment() {
	vec3 at = pane;
	float depth = depth_in(pane.xy);
	bool cut = depth >= 0.0;
	vec3 normal = vec3(0.0, 0.0, 1.0);
	if (mask && !cut) discard;
	if (!cut) {
		vec3 eye = to_field(CAMERA_POSITION_WORLD);
		vec3 step_in = (pane - eye) / (eye.z - pane.z) * apart;
		float before = max(0.5, edge_at(0, pane.xy));
		bool met = false;
		for (int i = 1; i <= slices; i++) {
			vec3 next = pane + step_in * float(i);
			float now = edge_at(i, next.xy);
			if (now < 0.0) {
				at = next - step_in * (now / (now - before));
				met = true;
				break;
			}
			before = now;
		}
		if (!met) discard;
		vec2 e = vec2(3.0, 0.0);
		normal = vec3(edge(at + e.xyy) - edge(at - e.xyy), edge(at + e.yxy) - edge(at - e.yxy),
			(edge(at + vec3(0.0, 0.0, 8.0)) - edge(at - vec3(0.0, 0.0, 8.0))) * 0.375);
		normal = normalize(normal + vec3(0.0, 0.0, 0.05));
	}

	// The layers run through the whole body: what is seen of the ground from above has them by its depth
	float upward = clamp(-normal.y, 0.0, 1.0);
	float old = height_at_start(at);
	float under = at.y - old;
	vec2 painted = vec2(at.x + at.z * 0.55, at.y + at.z * mix(0.25, 0.9, upward));
	float h = relief(painted);
	vec2 slope = vec2(relief(painted + vec2(1.5, 0.0)) - h, relief(painted + vec2(0.0, 1.5)) - h);
	float layer = texture(noise, vec2(painted.x / 3000.0, (painted.y + texture(noise, painted / vec2(1500.0, 1900.0)).r * 90.0) / 420.0)).r;
	vec3 rock = mix(dark, light, smoothstep(0.25, 0.75, layer)) * (0.55 + 0.45 * h);
	// The old ground is paler and smoother than what has been dug
	float soil = cut ? 0.0 : smoothstep(7.0, 1.0, abs(under)) * smoothstep(0.35, 0.8, upward);
	float patchy = texture(noise, at.xz / 210.0).r;
	rock = mix(rock, light * (0.62 + 0.6 * patchy), soil * 0.75);
	if (burnt(at.xy)) rock *= 0.12;
	// What was dug behind the plane of play is much darker than the cut in it, so that a crater is seen as open as it is
	float dug = cut ? 0.0 : smoothstep(5.0, 16.0, under);
	rock *= mix(1.0, 0.36, dug);
	if (!cut) rock *= mix(0.75, 1.0, upward);

	vec3 bumpy = normal;
	bumpy.xy -= slope * mix(6.0, 2.0, soil);
	bumpy = normalize(bumpy);
	ALBEDO = rock;
	ROUGHNESS = 0.94;
	SPECULAR = 0.25;
	// Deep in the cut it is darker, and so is what is dug behind it: the edge of the plane of play stays plain
	AO = cut ? 0.55 + 0.45 * exp(-depth / 110.0) : mix(0.5, 1.0, max(soil, upward * 0.8));
	AO_LIGHT_AFFECT = 0.35;
	NORMAL = normalize((VIEW_MATRIX * vec4(bumpy.x, -bumpy.y, bumpy.z, 0.0)).xyz);

	// The low sun shines through the lip of the ground, which draws the line that is aimed by
	float near_sun = exp(-abs(sun.x - at.x) / 700.0);
	if (cut) {
		float lip = exp(-depth / 1.8);
		vec2 e = vec2(1.6, 0.0);
		if (depth_in(at.xy + e.xy) < 0.0 || depth_in(at.xy - e.xy) < 0.0) lip = max(lip, 0.75);
		EMISSION += light * sun_color * (0.34 * near_sun + 0.16) * lip;
	}
	if (heat.w > 0.0) {
		float shell = length(vec3(at.xy - heat.xy, at.z)) - heat.z;
		float ember = exp(-abs(shell) / 9.0) * smoothstep(0.35, 0.8, texture(noise, painted / 240.0 + TIME * 0.004).r + heat.w * 0.25);
		EMISSION += vec3(3.4, 0.62, 0.06) * ember * heat.w * heat.w;
	}
	if (mask) {
		ALBEDO = vec3(0.0);
		EMISSION = vec3(1.0);
	}

	vec4 seen = VIEW_MATRIX * vec4(to_world(at), 1.0);
	vec4 placed = PROJECTION_MATRIX * seen;
	DEPTH = floor(placed.z / placed.w * 131072.0) / 131072.0;
	LIGHT_VERTEX = seen.xyz;
}

shader_type spatial;
render_mode cull_disabled;
// The dirt as a body: a pane in the plane of play, through which the eye goes in, from slice to slice, until it meets dirt.
// The plane of play decides what is seen of what is in front of it, by the same rule as in the flat field. Where it has
// dirt, that is seen: the cut of the land at the front, or the ground between the cut and the plane. Where it has none, the
// land in front is left out and the eye goes on to what is behind. So nothing hides the plane of play, to the pixel.

#include "dirt.gdshaderinc"
#include "haze.gdshaderinc"
#include "res://shaders/soil.gdshaderinc"

uniform sampler2D noise : filter_linear_mipmap, repeat_enable;
uniform sampler2D cells : filter_linear_mipmap, repeat_enable;
uniform sampler2D marks : filter_nearest;
uniform vec3 light : source_color;
uniform vec3 dark : source_color;
uniform vec3 sun_color : source_color;
uniform vec3 top : source_color;
uniform vec3 low : source_color;
uniform vec3 middle : source_color;
uniform float flash = 0.0;
uniform vec2 sun = vec2(600.0, 520.0);
// A crater that is still hot: where it is, how large, and how hot
uniform vec4 heat = vec4(0.0);
// Shows only what is dirt in the plane of play, for plane_test.gd
uniform bool mask = false;

// What flies and smokes over the ground: where it is and how large, and how dark its shadow is (depth_field.gd)
const int SHADES = 32;
uniform vec4 shades[SHADES];
uniform float shade_dark[SHADES];
uniform int shade_count = 0;
// How far to the side the light comes from, for each step up
uniform float slant = 0.3;

const float FAR = 60.0;

varying vec3 pane;

void vertex() {
	pane = to_field((MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz);
}

// How much light is left at a place under the shots and the clouds of smoke. The light is taken to fall within the plane of
// play, so that the shadow lies on the ground under what casts it. The higher that is, the wider and fainter is its shadow.
float light_left(vec3 p) {
	vec3 up = normalize(vec3(slant, -1.0, 0.0));
	float left = 1.0;
	for (int i = 0; i < shade_count; i++) {
		vec3 there = shades[i].xyz - p;
		float along = dot(there, up);
		float r = shades[i].w;
		if (along < -r) continue;
		float wide = 1.5 + r * 0.45 + max(along, 0.0) * 0.022;
		float cover = 1.0 - smoothstep(max(0.0, r - wide), r + wide, length(there - up * along));
		left *= 1.0 - shade_dark[i] * cover * clamp(r * 1.6 / (r + wide), 0.0, 1.0) * smoothstep(-r, 0.0, along);
	}
	return left;
}

bool burnt(vec2 p) {
	int column = column_at(plane, p.x);
	for (int i = 0; i < textureSize(marks, 0).y; i++) {
		vec2 run = texelFetch(marks, ivec2(column, i), 0).rg;
		if (run.y <= run.x) break;
		if (p.y >= run.x - 1.5 && p.y < run.y + 1.0) return true;
	}
	return false;
}

// The same for what is beside the plane of play. Level ground is higher or lower there, and a cliff stands a little to the
// side of where it is in the plane: the further away it is the more, by half of that at most (body.gd).
bool burnt_beside(vec3 at, float over, float upward) {
	if (at.z > 0.0) {
		// In front the ground is as low as the lowest near it in the plane (body.gd): it is that which has burnt, or not
		for (int i = -5; i <= 5; i++) {
			float there = at.x + float(i) / 5.0 * (2.0 + at.z * 0.6);
			float ground = run_at(plane, column_at(plane, there), 0).x;
			if (abs(at.y - ground) < 5.0 + at.z * 0.4 && burnt(vec2(there, ground))) return true;
		}
		return burnt(at.xy);
	}
	// On a wall, or where it is more than what a slope makes, it is the edge of a cliff
	if (upward > 0.3 && abs(over) < 4.0 + abs(at.z) * 1.2 && burnt(vec2(at.x, at.y - over))) return true;
	if (burnt(at.xy)) return true;
	if (upward > 0.5) return false;
	for (int i = 1; i <= 3; i++) {
		float aside = float(i) / 3.0 * (2.0 + abs(at.z) * 0.5);
		if (burnt(vec2(at.x - aside, at.y)) || burnt(vec2(at.x + aside, at.y))) return true;
	}
	return false;
}

// How far Napalm has run down from each column, in a row of pixels
uniform sampler2D come : filter_nearest;

// Napalm runs down the slopes in front in streams, by the same numbers as its flames (streams.gd)
bool burnt_in_stream(vec3 at) {
	float x = at.x + (texture(noise, at.xz / 90.0).r - 0.5) * 22.0;
	float far = 0.5 + 0.3 * sin(x * 0.19) + 0.2 * sin(x * 0.083 + 1.3);
	if (at.z < 14.0 || at.z > 26.0 + 120.0 * far * far) return false;
	int column = column_at(plane, x);
	return at.z <= texelFetch(come, ivec2(column, 0), 0).r && burnt(vec2(x, run_at(plane, column, 0).x));
}

// How bright it is around the fires on the slopes in front: a coarse map of them from above, by x and z (slope_fires.gd)
uniform sampler2D glow_map : filter_linear, repeat_disable;
uniform vec2 glow_from;
uniform float glow_cell = 32.0;
uniform bool glow_shown = false;

// Between the cells it goes smoothly: a cubic curve over 4 by 4 of them, in 4 looks
float glow_at(vec2 p) {
	vec2 cell = (p - glow_from) / glow_cell - 0.5;
	vec2 f = fract(cell);
	cell -= f;
	vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
	vec2 w1 = 2.0 / 3.0 - f * f * (1.0 - f * 0.5);
	vec2 w3 = f * f * f / 6.0;
	vec2 w2 = 1.0 - w0 - w1 - w3;
	vec2 low_share = w0 + w1;
	vec2 many = vec2(textureSize(glow_map, 0));
	vec2 a = (cell - 0.5 + w1 / low_share) / many;
	vec2 b = (cell + 1.5 + w3 / (w2 + w3)) / many;
	return mix(mix(texture(glow_map, b).r, texture(glow_map, vec2(a.x, b.y)).r, low_share.x),
		mix(texture(glow_map, vec2(b.x, a.y)).r, texture(glow_map, a).r, low_share.x), low_share.y);
}

// Their light on the ground, which comes from where it is brighter, and from a little over the ground
vec3 glow_light(vec3 at, vec3 facing) {
	float here = glow_at(at.xz);
	vec2 rises = vec2(glow_at(at.xz + vec2(12.0, 0.0)), glow_at(at.xz + vec2(0.0, 12.0))) - here;
	vec3 from = normalize(vec3(rises.x, -0.35 * here - 1e-4, rises.y));
	return vec3(1.0, 0.25, 0.045) * here * (0.35 + 0.65 * max(dot(facing, from), 0.0)) * smoothstep(0.0, 16.0, at.z);
}

// How wet the mud is beside the plane of play. It thins out to its ends, where there is little of it.
float mud_beside(float x) {
	float wet_mud = 0.0;
	for (int i = -3; i <= 3; i++) {
		float there = x + float(i) * 4.0;
		vec4 told = soil_at(there);
		float thick = told.b - run_at(plane, column_at(plane, there), 0).x;
		wet_mud += mud_in(told) * smoothstep(0.0, 5.0, thick);
	}
	return wet_mud / 7.0;
}

// How far up or down it is to the nearest edge of dirt in a column: less than nothing inside
float edge_in(int layer, int column, float y) {
	float nearest = 1e4;
	int rows = rows_of(layer);
	for (int i = 0; i < rows; i++) {
		vec4 run = run_at(layer, column, i);
		if (run.y <= run.x) break;
		// The ceiling of a cavern goes on over the field
		if (run.x <= 0.0 && y < run.y) return y - run.y;
		if (y >= run.x && y < run.y) return run.y >= size.y ? run.x - y : max(run.x - y, y - run.y);
		nearest = min(nearest, y < run.x ? run.x - y : y - run.y);
	}
	return nearest;
}

// Whether there is dirt in the plane of play. The edge goes straight from the middle of a column to that of the next: so it
// has no steps, and in the middle of each pixel of the field it is exactly where the game has it (plane_test.gd).
bool dirt_at(vec2 p) {
	p.y = clamp(p.y, 0.5, size.y - 0.5);
	float x = p.x - 0.5;
	float left = floor(x) + 0.5;
	// The last digits of a place are not sure, and beside a deep hole a little of the next column is much
	float share = smoothstep(0.02, 0.98, fract(x));
	float here = edge_in(plane, column_at(plane, left), p.y);
	if (share > 0.0) here = mix(here, edge_in(plane, column_at(plane, left + 1.0), p.y), share);
	return here < 0.0;
}

// Between columns that are a little apart, which rounds off the steps of single pixels
float edge_at(int layer, vec2 p) {
	p.y = clamp(p.y, 0.5, size.y - 0.5);
	float x = p.x / 3.0 - 0.5;
	float left = (floor(x) + 0.5) * 3.0;
	return mix(edge_in(layer, column_at(layer, left), p.y), edge_in(layer, column_at(layer, left + 3.0), p.y), fract(x));
}

// The layer in front of a depth, and how far it is from there to the next
int layer_at(float z, out float share) {
	int layer = 0;
	while (layer < LAYERS - 2 && z < deep[layer + 1]) layer++;
	share = clamp((deep[layer] - z) / (deep[layer] - deep[layer + 1]), 0.0, 1.0);
	return layer;
}

// The same anywhere in the body
float edge(vec3 p) {
	float share;
	int layer = layer_at(p.z, share);
	return mix(edge_at(layer, p.xy), edge_at(layer + 1, p.xy), share);
}

// Between the same columns as the edge, or steep slopes would seem to be dug
float start_at(int layer, float at) {
	float x = at / 3.0 - 0.5;
	float left = (floor(x) + 0.5) * 3.0;
	return mix(run_at(layer, column_at(layer, left), 0).w, run_at(layer, column_at(layer, left + 3.0), 0).w, fract(x));
}

float height_at_start(vec3 p) {
	float share;
	int layer = layer_at(p.z, share);
	return mix(start_at(layer, p.x), start_at(layer + 1, p.x), share);
}

// The engine works a picture out twice, for the depth and for the colours, and the last digits of the two may differ. Where
// one finds dirt that the other just misses, a pixel stays black: so what is looked up is rounded.
vec3 rounded(vec3 p) {
	return floor(p * 128.0 + 0.5) / 128.0;
}

// Where between two places the edge is: outside at the first, inside at the second
vec3 between(vec3 outside, vec3 inside, float out_there, float in_there) {
	for (int i = 0; i < 3; i++) {
		vec3 half_way = rounded(mix(outside, inside, clamp(out_there / (out_there - in_there), 0.1, 0.9)));
		float here = edge(half_way);
		if (here < 0.0) {
			inside = half_way;
			in_there = here;
		} else {
			outside = half_way;
			out_there = here;
		}
	}
	return rounded(mix(outside, inside, out_there / max(out_there - in_there, 1e-4)));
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
	bool played = dirt_at(pane.xy);
	if (mask && !played) discard;
	vec3 eye = to_field(CAMERA_POSITION_WORLD);
	vec3 way = (pane - eye) / (eye.z - pane.z);
	vec3 at = pane;
	// Whether the eye meets the cut at the front, and how deep under the ground that is
	bool cut = false;
	float depth = 0.0;
	bool met = false;
	int from = played ? 0 : plane;
	int to = played ? plane : LAYERS - 1;
	vec3 last = rounded(pane + way * -deep[from]);
	float before = edge_at(from, last.xy);
	if (played && before < 0.0) {
		at = last;
		cut = true;
		met = true;
		depth = -before;
	}
	before = max(before, 0.3);
	for (int i = from + 1; i <= to && !met; i++) {
		vec3 next = rounded(pane + way * -deep[i]);
		float now = edge_at(i, next.xy);
		if (now < 0.0) {
			at = between(last, next, before, now);
			met = true;
		}
		before = now;
		last = next;
	}
	if (!met && !played) discard;
	vec3 normal = vec3(0.0, 0.0, 1.0);
	if (!cut) {
		vec2 e = vec2(4.0, 0.0);
		float far_in = max(8.0, abs(at.z) * 0.12);
		normal = vec3(edge(at + e.xyy) - edge(at - e.xyy), edge(at + e.yxy) - edge(at - e.yxy),
			(edge(at + vec3(0.0, 0.0, far_in)) - edge(at - vec3(0.0, 0.0, far_in))) * 4.0 / far_in);
		normal = normalize(clamp(normal, vec3(-FAR), vec3(FAR)) + vec3(0.0, 0.0, 0.05));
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
	// On the slopes that come down to the viewer the rock shows here and there, most of all where they are steep
	float ahead = cut ? 0.0 : smoothstep(4.0, 40.0, at.z);
	float bare = ahead * smoothstep(0.52, 0.64, texture(noise, vec2(at.x, at.z * 1.4 + at.y * 0.5) / 760.0 + 0.37).r + 0.35 * smoothstep(0.75, 0.35, upward));
	float grit = texture(noise, vec2(at.x + at.y * 0.4, at.z * 1.2 + at.y * 0.6) / 41.0).r;
	// Bare slopes have the layers more faintly than the cut
	if (!cut) rock = mix(rock, mix(dark, light, 0.55) * (0.6 + 0.6 * patchy), 0.55 * (1.0 - smoothstep(5.0, 16.0, under)) * (1.0 - 0.9 * bare));
	rock = mix(rock, light * (0.62 + 0.6 * patchy), soil * 0.75 * (1.0 - 0.8 * bare));
	rock *= mix(1.0, 0.72 + 0.56 * grit, ahead);
	// Grass on the old ground, and down over the lip of the cut
	vec4 told = soil_at(at.x);
	// What lies behind the plane of play has a ragged edge, not that of the columns
	float ragged = texture(noise, vec2(at.x * 0.4 + 31.0, at.z) / 57.0).r - 0.5;
	vec4 lies_on = cut ? told : soil_at(at.x + ragged * 26.0);
	float fine = texture(noise, vec2(at.x + at.z * 0.7, at.y + at.z * 1.1) / 23.0).r;
	float grass = turfed * (cut ? (1.0 - smoothstep(1.4, 3.4, depth + (fine - 0.5) * 3.0)) * (1.0 - smoothstep(1.0, 3.0, abs(under - depth)))
		: smoothstep(6.0, 2.0, abs(under)) * smoothstep(0.2, 0.6, upward));
	grass *= 1.0 - 0.85 * bare;
	rock = mix(rock, turf * (0.5 + 0.5 * patchy + 0.7 * fine), grass);
	// What is burnt is told for the plane of play, and reaches a little to both sides of it
	float share;
	int near = layer_at(at.z, share);
	float over = mix(run_at(near, column_at(near, at.x), 0).x, run_at(near + 1, column_at(near + 1, at.x), 0).x, share) - run_at(plane, column_at(plane, at.x), 0).x;
	bool black = abs(at.z) < 26.0 + 12.0 * patchy && burnt_beside(at, over, upward) || !cut && burnt_in_stream(at);
	if (black) rock *= 0.12;
	// What was dug behind the plane of play is much darker than the cut in it, so that a crater is seen as open as it is
	float dug = cut ? 0.0 : smoothstep(5.0, 16.0, under) * smoothstep(20.0, -10.0, at.z);
	float mud = 0.0;
	if (soil_time - poured < MUD_DRY + 2.0) {
		if (!cut) mud = mud_beside(at.x + ragged * 8.0) * (at.z > 0.0 ? smoothstep(170.0, 20.0, at.z + (patchy - 0.5) * 160.0) : smoothstep(200.0, 60.0, -at.z)) * smoothstep(0.1, 0.5, upward);
		else if (at.y < told.b) mud = mud_in(told) * mix(1.0, 0.4, smoothstep(4.0, 24.0, depth));
	}
	rock *= mix(1.0, 0.5, dug * (1.0 - mud));
	if (!cut) rock *= mix(0.75, 1.0, upward);

	// Mud on what has been poured, rain on what faces up, and new snow where the ground was dug
	float near_play = smoothstep(70.0, 20.0, abs(at.z));
	float on_top = cut ? 1.0 : upward;
	rock *= mix(vec3(1.0), MUD_WET, mud);
	float damp = wet * (cut ? exp(-depth / 14.0) : smoothstep(0.1, 0.7, upward)) * (0.45 + 0.55 * smoothstep(0.35, 0.6, patchy));
	rock *= mix(1.0, 0.52, damp);
	float lies = snow_in(lies_on, texture(noise, vec2(at.x / 260.0, at.z / 260.0)).r) * near_play;
	float white = cut ? 1.0 - smoothstep(3.5 * lies, 6.5 * lies + 0.01, depth) : smoothstep(0.85 - lies * 0.6, 1.05 - lies * 0.6, upward + (fine - 0.5) * 0.3) * step(3.0, under) * smoothstep(0.0, 0.3, lies);
	rock = mix(rock, NEW_SNOW, white);
	vec3 bumpy = normal;
	// Liquid is smooth
	bumpy.xy -= slope * (cut ? 6.0 : mix(mix(2.2, 1.4, soil), 5.0, bare) * (1.0 - 0.8 * mud));
	bumpy = normalize(bumpy);
	ALBEDO = rock;
	ROUGHNESS = mix(0.94, 0.4, max(mud * 0.9, damp * smoothstep(0.3, 0.6, fine) * 0.8) * on_top);
	SPECULAR = mix(0.25, 0.5, max(damp, mud));
	// Deep in the cut it is darker, and so is what is dug behind it: the edge of the plane of play stays plain
	AO = cut ? 0.55 + 0.45 * exp(-depth / 110.0) : mix(0.5, 1.0, max(soil, upward * 0.8));
	AO_LIGHT_AFFECT = 0.35;
	NORMAL = normalize((VIEW_MATRIX * vec4(bumpy.x, -bumpy.y, bumpy.z, 0.0)).xyz);

	// The low sun shines through the lip of the ground, which draws the line that is aimed by
	float near_sun = exp(-abs(sun.x - at.x) / 700.0);
	if (cut) {
		float lip = exp(-depth / 1.8);
		EMISSION += light * sun_color * (0.34 * near_sun + 0.16) * lip;
	}
	// So does the edge of the ground that slopes down to the viewer from there
	else if (at.z >= 0.0 && !black) EMISSION += light * sun_color * (0.34 * near_sun + 0.16) * exp(-at.z / 3.0) * smoothstep(0.2, 0.6, upward);
	if (heat.w > 0.0) {
		float shell = length(vec3(at.xy - heat.xy, min(at.z, 0.0))) - heat.z;
		float ember = exp(-abs(shell) / 9.0) * smoothstep(0.35, 0.8, texture(noise, painted / 240.0 + TIME * 0.004).r + heat.w * 0.25);
		EMISSION += vec3(3.4, 0.62, 0.06) * ember * heat.w * heat.w;
	}
	// The land goes on into the haze of the hills (hills.gdshader)
	float mist = mist_at(-at.z, at.y - (at.y - eye.y) * -at.z / (eye.z - at.z), size.y);
	ALBEDO = faded(rock, mist, top, low);
	EMISSION += haze_at(eye.xy + (at.xy - eye.xy) * eye.z / (eye.z - at.z), sun, low, middle, sun_color, flash) * mist;
	if (glow_shown && at.z > 0.0) EMISSION += ALBEDO * glow_light(at, bumpy);
	// Into the cut it fades
	float shadow = mix(1.0, light_left(at), cut ? exp(-depth / 30.0) : 1.0);
	ALBEDO *= shadow;
	if (mask) {
		ALBEDO = vec3(0.0);
		EMISSION = vec3(1.0);
	}

	vec4 seen = VIEW_MATRIX * vec4(to_world(at), 1.0);
	vec4 placed = PROJECTION_MATRIX * seen;
	DEPTH = floor(placed.z / placed.w * 131072.0) / 131072.0;
	LIGHT_VERTEX = seen.xyz;
}

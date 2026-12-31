// What the shaders of the field share: where the dirt is, and how light comes through it.
// The dirt is given as the pairs of y of each column, one pair in a pixel of a texture as wide as the field: so a
// change of the dirt uploads a few kilobytes instead of a picture of the field, and its edges are sharp at every size.

uniform sampler2D runs : filter_nearest;
uniform sampler2D noise : filter_linear_mipmap, repeat_enable;
uniform vec2 size = vec2(1280.0, 720.0);
// Each light: where it is, how far it reaches (in pixels of the field) and how strong it is
uniform vec4 lights[8];
uniform int light_count = 0;
uniform vec3 light_colors[8];

// How deep under the top of its run a point is, or -1 when it is in none
float depth_in(sampler2D pairs, vec2 p) {
	ivec2 cells = textureSize(pairs, 0);
	// Past its edges the field goes on as it is there: the picture shakes, and a window can show more than the field
	p.y = clamp(p.y, 0.5, size.y - 0.5);
	int column = clamp(int(p.x), 0, cells.x - 1);
	for (int i = 0; i < cells.y; i++) {
		vec2 run = texelFetch(pairs, ivec2(column, i), 0).rg;
		if (run.y <= run.x) break;
		if (p.y >= run.x && p.y < run.y) return p.y - run.x;
	}
	return -1.0;
}

// In a column: how far up or down it is to the nearest edge of dirt, which is less than nothing inside, and how deep under
// the top of its run a point is, or the same as the first when it is in none
vec2 edge_in(int column, float y) {
	ivec2 cells = textureSize(runs, 0);
	float nearest = 1e4;
	for (int i = 0; i < cells.y; i++) {
		vec2 run = texelFetch(runs, ivec2(clamp(column, 0, cells.x - 1), i), 0).rg;
		if (run.y <= run.x) break;
		// The ground goes on under the field, and the ceiling of a cavern over it
		if (y >= run.x && y < run.y) return vec2(max(run.x <= 0.0 ? -1e4 : run.x - y, run.y >= size.y ? -1e4 : y - run.y), y - run.x);
		nearest = min(nearest, y < run.x ? run.x - y : y - run.y);
	}
	return vec2(nearest, -nearest);
}

// The same between the middles of the columns, from which the edge goes straight to the next: so it has no steps, and in the
// middle of each pixel of the field it is exactly where the game has it (depth/plane_test.gd). The last is how much
// the edge rises to the side: when none is between the two columns, no more than a steep slope does.
vec3 edge_at(vec2 p) {
	p.y = clamp(p.y, 0.5, size.y - 0.5);
	float x = p.x - 0.5;
	// The last digits of a place are not sure, and beside a deep hole a little of the next column is much
	float share = smoothstep(0.02, 0.98, fract(x));
	vec2 left = edge_in(int(floor(x)), p.y);
	vec2 right = edge_in(int(floor(x)) + 1, p.y);
	float rises = right.x - left.x;
	if (left.x * right.x > 0.0) rises = clamp(rises, -4.0, 4.0);
	return vec3(mix(left, right, share), rises);
}

// A different number for each pixel, which hides the steps of a march
float dither(vec2 pixel) {
	return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715))));
}

// How many pixels of dirt there are on the way from a point to another
float dirt_between(vec2 from, vec2 to, int steps, float jitter) {
	vec2 way = (to - from) / float(steps);
	float inside = 0.0;
	for (int i = 0; i < steps; i++)
		if (depth_in(runs, from + way * (float(i) + jitter)) >= 0.0) inside += 1.0;
	return inside * length(way);
}

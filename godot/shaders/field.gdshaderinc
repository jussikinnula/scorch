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

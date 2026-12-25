shader_type canvas_item;
// Draws the dirt from the pairs of y of each column, one pair in a pixel of a texture as wide as the field: so a change
// of the dirt uploads a few kilobytes instead of a picture of the field, and the edges are sharp at every size.

uniform sampler2D runs : filter_nearest;
uniform sampler2D marks : filter_nearest;
uniform vec3 light : source_color = vec3(0.62, 0.42, 0.22);
uniform vec3 dark : source_color = vec3(0.16, 0.09, 0.05);

// Where a pixel is on the field
varying vec2 at;

void vertex() {
	at = VERTEX;
}

float hash(vec2 p) {
	return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

// How deep under the top of its run a point is, or -1 when it is in none
float depth_in(sampler2D pairs, int column, float y) {
	int rows = textureSize(pairs, 0).y;
	for (int i = 0; i < rows; i++) {
		vec2 run = texelFetch(pairs, ivec2(column, i), 0).rg;
		if (run.y <= run.x) break;
		if (y >= run.x && y < run.y) return y - run.x;
	}
	return -1.0;
}

void fragment() {
	int column = clamp(int(at.x), 0, textureSize(runs, 0).x - 1);
	float depth = depth_in(runs, column, at.y);
	if (depth < 0.0) discard;
	vec3 color = mix(light, dark, clamp(depth / 260.0, 0.0, 1.0));
	color *= 0.88 + 0.24 * hash(floor(at / 2.0));
	color *= 1.0 + 0.7 * exp(-depth / 3.0);
	if (depth_in(marks, column, at.y) >= 0.0) color *= 0.25;
	COLOR = vec4(color, 1.0);
}

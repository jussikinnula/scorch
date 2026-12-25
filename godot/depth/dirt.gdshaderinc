// Where the dirt is, in the plane of play, in front of it and behind it. The dirt is cut into slices that stand behind each
// other (body.gd), and each is told as a flat field is: the runs of dirt of each column, one in a pixel. Of a run: its top,
// its bottom, how far it is about to fall, and (in the first row) how high the column was when the round began.

const int LAYERS = 19;
uniform sampler2D front : filter_nearest;
// The slices without the plane of play
uniform sampler2DArray back : filter_nearest;
uniform vec2 size = vec2(1280.0, 720.0);
// Where each layer is, from the viewer inwards, and which of them is the plane of play
uniform float deep[LAYERS];
uniform int plane = 4;
// How many columns more the slices have at each side
uniform float beside = 0.0;
// How far the dirt has fallen that is falling
uniform float down = 1e6;

// Pixels of the field: y goes down, and z towards the viewer
vec3 to_field(vec3 world) {
	return vec3(world.x * 100.0, size.y - world.y * 100.0, world.z * 100.0);
}

vec3 to_world(vec3 at) {
	return vec3(at.x, size.y - at.y, at.z) / 100.0;
}

vec4 run_at(int layer, int column, int row) {
	vec4 run = layer == plane ? texelFetch(front, ivec2(column, row), 0)
		: texelFetch(back, ivec3(column, row, layer < plane ? layer : layer - 1), 0);
	run.xy += min(run.z, down);
	return run;
}

int rows_of(int layer) {
	return layer == plane ? textureSize(front, 0).y : textureSize(back, 0).y;
}

int column_at(int layer, float x) {
	return layer == plane ? clamp(int(floor(x)), 0, int(size.x) - 1) : clamp(int(floor(x + beside)), 0, int(size.x + 2.0 * beside) - 1);
}

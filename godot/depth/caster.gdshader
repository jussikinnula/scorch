shader_type spatial;
render_mode cull_disabled;
// What casts the shadow of the dirt: a cloth over the slices, a little inside the body so that it does not shade its own
// surface. It is never seen itself. What hangs in the air until it falls is a wall down to the ground here.

#include "dirt.gdshaderinc"

const float INSIDE = 3.0;

void vertex() {
	// UV: the column, and the row: the foot in front, the top of each slice, the foot behind
	int row = int(UV.y);
	int layer = clamp(row - 1, 0, LAYERS - 1);
	float x = UV.x;
	vec4 run = run_at(layer, column_at(layer, x), 0);
	float top = run.y > run.x ? run.x + INSIDE : size.y;
	if (row == 0 || row > LAYERS) top = size.y + 60.0;
	VERTEX = to_world(vec3(x, top, deep[layer] - (layer == 0 ? INSIDE : 0.0)));
}

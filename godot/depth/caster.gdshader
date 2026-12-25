shader_type spatial;
render_mode cull_disabled;
// What casts the shadow of the dirt: a cloth over the slices, a little inside the body so that it does not shade its own
// surface. It is never seen itself. What hangs in the air until it falls is a wall down to the ground here.

#include "dirt.gdshaderinc"

const float INSIDE = 3.0;

void vertex() {
	// UV: the column, and the row: the foot in front, the top of each slice, the foot behind
	int row = int(UV.y);
	int slice = clamp(row - 1, 0, slices);
	float x = UV.x;
	vec4 run = run_at(slice, column_at(x), 0);
	float top = run.y > run.x ? run.x + INSIDE : size.y;
	if (row == 0 || row > slices + 1) top = size.y + 60.0;
	if (x < 1.0) x = -400.0;
	if (x > size.x - 1.0) x = size.x + 400.0;
	VERTEX = to_world(vec3(x, top, -float(slice) * apart - (slice == 0 ? INSIDE : 0.0)));
}

shader_type spatial;
render_mode unshaded, blend_mix, cull_disabled, shadows_disabled, fog_disabled, depth_draw_never;
// The smoke of the fires on the slopes in front (slope_fires.gd). It would rise before the tanks and the sky, so it thins out
// towards the edges of the ground of the plane of play, as that is seen behind it, and is nowhere before anything else.

#include "dirt.gdshaderinc"
#include "res://shaders/dust.gdshaderinc"

// How far under the edge there is none of it, and from how far all of it is seen
const float CLEAR = 3.0;
const float WHOLE = 26.0;

varying flat vec4 tint;
varying flat vec2 own;
varying vec3 at;

void vertex() {
	tint = COLOR;
	own = INSTANCE_CUSTOM.xy;
	at = to_field((MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz);
}

// How deep inside the dirt of the plane of play a place is, up or down to where it ends, or 0
float deep_in(vec2 p) {
	int column = column_at(plane, p.x);
	int rows = rows_of(plane);
	for (int i = 0; i < rows; i++) {
		vec4 run = run_at(plane, column, i);
		if (run.y <= run.x) break;
		if (p.y >= run.x && (p.y < run.y || run.y >= size.y)) return run.y >= size.y ? p.y - run.x : min(p.y - run.x, run.y - p.y);
	}
	return 0.0;
}

void fragment() {
	vec3 eye = to_field(CAMERA_POSITION_WORLD);
	vec2 seen = eye.xy + (at.xy - eye.xy) * eye.z / (eye.z - at.z);
	float deep_here = min(deep_in(seen), min(deep_in(seen - vec2(5.0, 0.0)), deep_in(seen + vec2(5.0, 0.0))));
	float left = smoothstep(CLEAR, WHOLE, deep_here);
	if (left <= 0.0) discard;
	vec4 puff = puff_at(UV * 2.0 - 1.0, own.x, own.y, tint);
	ALBEDO = puff.rgb;
	ALPHA = puff.a * left;
}

shader_type spatial;
// The rows of the mesh go away from the viewer, and so its sides are the other way round than the engine takes them to be:
// with those left out that it takes to be behind, only the far slopes were seen, and the sky through the hills.
render_mode fog_disabled, cull_front;
// The land behind the dirt that can be dug. It goes on from the last slice of it, as body.gd tells, and becomes ranges of
// hills that go down into the haze. Those are told by where they are seen, so that they stand under the same sky as the
// hills of the flat field, though the eye is higher.

#include "haze.gdshaderinc"

uniform sampler2D noise : filter_linear_mipmap, repeat_enable;
uniform vec2 size = vec2(1280.0, 720.0);
uniform vec3 eye = vec3(640.0, 60.0, 1700.0);
uniform vec2 sun = vec2(600.0, 520.0);
uniform vec3 top : source_color;
uniform vec3 middle : source_color;
uniform vec3 low : source_color;
uniform vec3 sun_color : source_color;
uniform float flash = 0.0;
uniform vec3 light : source_color;
uniform vec3 dark : source_color;
// How high the land is, from the last slice to so far behind
uniform sampler2D beyond : filter_linear, repeat_disable;
uniform float nearest = 250.0;
uniform float furthest = 1500.0;
uniform float beside = 200.0;
// The grass of the land (soil.gd)
uniform vec3 turf : source_color = vec3(0.0);
uniform float turfed = 0.0;

varying vec3 at;
varying vec2 seen;

float ridge(vec2 p) {
	float n = textureLod(noise, p, 2.0).r;
	float m = 1.0 - abs(textureLod(noise, p * 2.3 + 0.4, 2.0).r * 2.0 - 1.0);
	return smoothstep(0.25, 0.8, n) * 0.75 + m * 0.2 + textureLod(noise, p * 7.0, 1.0).r * 0.1;
}

// Pixels of the field: y goes down here, and z away from the viewer
vec3 place(vec2 uv) {
	// The first row is the foot of the second: where the slices have been dug away there is a wall and no gap
	float v = max(0.0, uv.y - 0.012) / 0.988;
	float behind = nearest + (2900.0 - nearest) * v * v;
	float larger = (eye.z + behind) / eye.z;
	float x = eye.x + ((uv.x - 0.5) * 2.1 * size.x + size.x * 0.5 - eye.x) * larger;
	float high = ridge(vec2(x / 6000.0, behind / 5200.0 + 0.13));
	float far_v = sqrt(clamp((behind - 330.0) / 2400.0, 0.0, 1.0));
	float y = size.y * mix(1.08, 0.88, sqrt(far_v)) - high * size.y * mix(0.14, 0.24, far_v);
	y = eye.y + (y - eye.y) * larger;
	float row = pow(clamp((behind - nearest) / (furthest - nearest), 0.0, 1.0), 1.0 / 1.6);
	vec2 told = vec2(textureSize(beyond, 0));
	vec2 there = vec2((x + beside) / (size.x + 2.0 * beside), row);
	float near_y = textureLod(beyond, (there * (told - 1.0) + 0.5) / told, 0.0).r;
	y = mix(near_y, y, smoothstep(nearest + 250.0, furthest, behind));
	return vec3(x, uv.y < 0.006 ? size.y + 200.0 : y, behind);
}

vec3 to_world(vec3 p) {
	return vec3(p.x, size.y - p.y, -p.z) / 100.0;
}

void vertex() {
	at = place(UV);
	VERTEX = to_world(at);
	vec2 here = vec2(UV.x, max(UV.y, 0.026));
	vec3 along = to_world(place(here + vec2(0.003, 0.0))) - to_world(place(here - vec2(0.003, 0.0)));
	vec3 back = to_world(place(here + vec2(0.0, 0.012))) - to_world(place(here - vec2(0.0, 0.012)));
	NORMAL = normalize(cross(along, back));
	if (NORMAL.y < 0.0) NORMAL = -NORMAL;
	seen = eye.xy + (at.xy - eye.xy) * eye.z / (eye.z + at.z);
}

void fragment() {
	// The land sinks out of sight behind the last slice: what is seen of it again is far away
	float mist = max(mist_at(at.z, seen.y, size.y), 0.93 * smoothstep(nearest, nearest + 60.0, at.z));
	float patchy = texture(noise, vec2(at.x, -at.z) / 210.0).r;
	float layer = texture(noise, vec2(at.x / 3000.0, at.y / 420.0)).r;
	vec3 ground = mix(mix(dark, light, layer) * 0.8, light * (0.62 + 0.6 * patchy), 0.75);
	ground = mix(ground, turf * (0.55 + 0.7 * patchy), turfed * 0.85);
	// Gullies and stones, which the corners of the mesh are too few for
	vec2 on = vec2(at.x, -at.z) / 420.0;
	vec2 slope = vec2(texture(noise, on + vec2(0.012, 0.0)).r - texture(noise, on - vec2(0.012, 0.0)).r,
		texture(noise, on + vec2(0.0, 0.012)).r - texture(noise, on - vec2(0.0, 0.012)).r);
	NORMAL = normalize(NORMAL - (VIEW_MATRIX * vec4(slope.x, 0.0, slope.y, 0.0)).xyz * 2.4);
	ALBEDO = faded(ground, mist, top, low);
	ROUGHNESS = 0.94;
	SPECULAR = 0.0;
	EMISSION = haze_at(seen, sun, low, middle, sun_color, flash) * mist;
}

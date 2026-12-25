shader_type spatial;
render_mode fog_disabled;
// The land behind the field: ranges of hills that go down into the haze. Each place is told by where it is seen, so
// that they stand under the same sky as the hills of the flat field, though the eye is higher.

uniform sampler2D noise : filter_linear_mipmap, repeat_enable;
uniform vec2 size = vec2(1280.0, 720.0);
uniform vec3 eye = vec3(640.0, 60.0, 1700.0);
uniform vec2 sun = vec2(600.0, 520.0);
uniform vec3 top : source_color;
uniform vec3 middle : source_color;
uniform vec3 low : source_color;
uniform vec3 sun_color : source_color;
uniform float flash = 0.0;

varying float away;
varying vec2 seen;

float ridge(vec2 p) {
	float n = textureLod(noise, p, 2.0).r;
	float m = 1.0 - abs(textureLod(noise, p * 2.3 + 0.4, 2.0).r * 2.0 - 1.0);
	return smoothstep(0.25, 0.8, n) * 0.75 + m * 0.2 + textureLod(noise, p * 7.0, 1.0).r * 0.1;
}

vec3 place(vec2 uv) {
	float v = uv.y;
	float behind = mix(330.0, 2700.0, v * v);
	float larger = (eye.z + behind) / eye.z;
	vec2 on = vec2((uv.x - 0.5) * 1.35 * size.x + size.x * 0.5, 0.0);
	float high = ridge(vec2(on.x * larger / 6000.0, behind / 5200.0 + 0.13));
	on.y = size.y * mix(1.08, 0.88, sqrt(v)) - high * size.y * mix(0.14, 0.24, v);
	vec2 at = eye.xy + (on - eye.xy) * larger;
	return vec3(at.x, size.y - at.y, -behind) / 100.0;
}

void vertex() {
	VERTEX = place(UV);
	vec3 along = place(UV + vec2(0.003, 0.0)) - place(UV - vec2(0.003, 0.0));
	vec3 back = place(UV + vec2(0.0, 0.012)) - place(UV - vec2(0.0, 0.012));
	NORMAL = normalize(cross(along, -back)) * -1.0;
	if (NORMAL.y < 0.0) NORMAL = -NORMAL;
	away = UV.y;
	float larger = (eye.z - VERTEX.z * 100.0) / eye.z;
	seen = eye.xy + (vec2(VERTEX.x * 100.0, size.y - VERTEX.y * 100.0) - eye.xy) / larger;
}

void fragment() {
	float far = length((seen - sun) * vec2(1.0, 1.25));
	float mist = clamp(mix(0.25, 0.93, sqrt(away)) + 0.35 * smoothstep(0.80, 1.02, seen.y / size.y), 0.0, 0.97);
	vec3 haze = low * 0.62 + middle * 0.12 + sun_color * 0.5 * exp(-far / 240.0);
	haze += vec3(1.0, 0.75, 0.5) * flash * 0.3;
	ALBEDO = (top * 0.5 + low * 0.25) * (1.0 - mist);
	ROUGHNESS = 1.0;
	SPECULAR = 0.0;
	EMISSION = haze * mist * 0.8;
}

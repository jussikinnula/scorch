shader_type canvas_item;
// Rain or snow in front of the field, in three layers of depth. Nothing is kept from a frame to the next.

uniform float rain = 0.0;
uniform float snow = 0.0;
uniform float wind = 0.0;
uniform float flash = 0.0;
uniform vec3 tint : source_color = vec3(0.7, 0.78, 0.9);

varying vec2 at;

void vertex() {
	at = VERTEX;
}

vec3 random(vec2 cell) {
	return fract(sin(vec3(dot(cell, vec2(12.9, 78.2)), dot(cell, vec2(39.3, 11.1)), dot(cell, vec2(73.1, 52.2)))) * 43758.5);
}

void fragment() {
	float seen = 0.0;
	float gusts = clamp(wind / 100.0, -1.5, 1.5);
	for (int i = 0; i < 3; i++) {
		float near = 1.0 + float(i) * 0.55;
		if (rain > 0.0) {
			// Leaning with the wind: the columns are cut along the way of the drops
			vec2 p = vec2(at.x - at.y * gusts * 0.45, at.y - TIME * 620.0 * near) + float(i) * 91.0;
			vec2 room = vec2(17.0, 150.0) * near;
			vec2 cell = floor(p / room);
			vec3 r = random(cell);
			vec2 q = p - (cell + vec2(0.15 + 0.7 * r.x, 0.2 + 0.5 * r.y)) * room;
			float drop = smoothstep(0.85, 0.0, abs(q.x)) * smoothstep(-11.0 * near, 8.0 * near, q.y) * step(q.y, 8.0 * near);
			seen += drop * step(r.z, 0.7) * rain * (0.26 + 0.07 * float(i));
		}
		if (snow > 0.0) {
			vec2 p = vec2(at.x - TIME * gusts * 160.0 * near, at.y - TIME * 38.0 * near) + float(i) * 57.0;
			vec2 room = vec2(34.0, 34.0) * near;
			vec2 cell = floor(p / room);
			vec3 r = random(cell);
			vec2 swing = vec2(sin(TIME * (0.8 + r.x) + r.y * 20.0) * 5.0, 0.0);
			float far = length(p - (cell + 0.25 + 0.5 * r.xy) * room - swing);
			seen += smoothstep(1.3 + 0.9 * near, 0.3, far) * step(r.z, 0.8) * snow * (0.75 + 0.12 * float(i));
		}
	}
	COLOR = vec4(mix(tint, vec3(1.25), snow) * (1.0 + flash * 2.0), min(seen, 0.9));
}

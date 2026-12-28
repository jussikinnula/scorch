// The small rain cloud on a day sky with its veil of rain and its rainbow (rain.gd), for both skies: the flat one and the
// one behind the field with depth. The sizes are in rows of the original, of which there are 440 on the field.

// How much there is of the cloud, of the rain and of the bow
uniform vec3 shower = vec3(0.0);
// Where the middle of the cloud is across the field, its shape, and how much the rain leans for each row down
uniform float shower_x = 0.0;
uniform float shower_shape = 0.0;
uniform float shower_lean = 0.0;
uniform vec3 shower_lit : source_color = vec3(0.8);
uniform vec3 shower_shade : source_color = vec3(0.4);
uniform vec3 shower_veil : source_color = vec3(0.55);
// The light of the bows from 30 to 60 degrees, and where they stand: their middle and the pixels of a degree
uniform sampler2D bow_strip : filter_linear, repeat_disable;
uniform vec3 bow_place = vec3(640.0, 800.0, 12.0);

const float BASE = 104.0;

float shower_random(float n) {
	return fract(sin(n * 12.9898 + shower_shape * 0.37) * 43758.5453);
}

// The heap of round billows on a flat base: how deep in it a point is
float heap(vec2 p) {
	float inside = -1.0;
	for (int i = 0; i < 9; i++) {
		float n = float(i);
		float x = (n / 8.0 * 2.0 - 1.0) * 27.0 + (shower_random(n) - 0.5) * 7.0;
		float r = mix(15.0, 6.5, pow(abs(x) / 31.0, 1.4)) * (0.85 + 0.35 * shower_random(n + 20.0));
		vec2 to = (p - vec2(x, -r * 0.55)) / r;
		inside = max(inside, 1.0 - length(to));
	}
	return inside;
}

vec3 with_shower(vec3 color, vec2 at, vec2 field, sampler2D lumps) {
	if (shower.x <= 0.0) return color;
	float row = field.y / 440.0;
	// The clouds wrap round the sides
	float wide = field.x;
	float x = mod(at.x - shower_x + wide * 0.5, wide) - wide * 0.5;
	vec2 p = vec2(x, at.y) / row - vec2(0.0, BASE);
	float down = p.y;
	float across = p.x - shower_lean * max(0.0, down);
	float shift = (texture(lumps, vec2(shower_shape * 0.013, down / 420.0)).r - 0.5) * 16.0;
	float veil = 0.0;
	if (down > -8.0) {
		float half_wide = 23.0 + (texture(lumps, vec2(shower_shape * 0.017 + 0.4, down / 240.0)).r - 0.5) * 18.0;
		float streaks = 0.62 + 0.75 * texture(lumps, vec2(across / 34.0 + shower_shape * 0.1, down / 900.0 - TIME * 0.11)).r;
		veil = smoothstep(-8.0, 6.0, down) * (1.0 - 0.3 * smoothstep(80.0, 336.0, down))
			* (1.0 - smoothstep(half_wide * 0.35, half_wide + 2.0, abs(across - shift))) * streaks;
	}

	// The bows, which add light to the sky: strongest where it rains, and faint further away
	if (shower.z > 0.0) {
		float angle = distance(at, bow_place.xy) / bow_place.z;
		if (angle > 30.0 && angle < 60.0) {
			vec4 light = textureLod(bow_strip, vec2((angle - 30.0) / 30.0, 0.5), 0.0);
			float seen = shower.z * shower.y * mix(0.35, 1.0, (1.0 - smoothstep(17.0, 29.0, abs(across))) * smoothstep(0.0, 12.0, down));
			color = color * (1.0 - light.a * seen) + light.rgb * seen;
		}
	}
	color = mix(color, shower_veil, clamp(veil * 0.55, 0.0, 0.8) * shower.y * shower.x);

	if (abs(p.x) < 60.0 && p.y > -50.0 && p.y < 12.0) {
		vec2 grain = p / 190.0 + shower_shape * 0.031;
		float rough = texture(lumps, grain).r * 0.6 + texture(lumps, grain * 3.1).r * 0.4 - 0.5;
		// Its base is flat and a little ragged
		float under = smoothstep(4.0 + rough * 14.0, -2.0 + rough * 8.0, p.y);
		float deep = heap(p) + rough * 0.55;
		float cover = smoothstep(0.0, 0.16, deep) * under;
		// Bright billows at the top and grey under
		float above = heap(p + vec2(-2.5, -5.0)) + (texture(lumps, grain + vec2(-0.013, -0.026)).r - 0.5) * 0.6;
		float lit = clamp(0.5 + (deep - above) * 1.7, 0.0, 1.0) * smoothstep(4.0, -26.0, p.y);
		color = mix(color, mix(shower_shade, shower_lit, lit), cover * shower.x * 0.97);
	}
	return color;
}

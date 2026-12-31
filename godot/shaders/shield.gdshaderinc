// A shield, as the web game draws it (client/components/shieldBubble.ts): a bubble with a bright rim, bands of light that
// drift down over it and a net of cells on the thick ones, or the two bars of a Mag Deflector with the lines of a magnet
// between them. What happens to it comes from shields.gd.

uniform vec3 color : source_color = vec3(0.35, 0.75, 1.0);
uniform bool bars = false;
uniform bool cells = false;
uniform bool magnet = false;
// Half the width of the tank, in pixels of the field
uniform float half = 14.0;
uniform float left = 1.0;
uniform float key = 0.0;
uniform float now = 0.0;
uniform float grow = 1.0;
uniform float fall = 0.0;
// From which angle it was struck, how much of that is over, or less than nothing, and what is random in it
uniform vec3 hit = vec3(0.0, -1.0, 0.0);
// From which angle a projectile came that it throws back, and how long ago in seconds
uniform vec2 bounce = vec2(0.0, -1.0);

const float ROOM = 2.4;
const float RADIUS = 30.0;

float some(float a, float b) {
	return fract(sin(a * 12.9898 + b * 78.233 + key * 3.17) * 43758.5453);
}

float turned(float a, float b) {
	return atan(sin(a - b), cos(a - b));
}

// How bright a line is at a distance from it, with an edge as sharp as the picture has room for
float line(float far, float wide, float pixel) {
	return clamp((wide - abs(far)) / pixel + 0.5, 0.0, 1.0) * min(1.0, wide * 2.0 / pixel);
}

// Its radius at an angle: a dent where a projectile is thrown back, and then the wobble of jelly
float edge_at(float angle) {
	if (bounce.y < 0.0) return 1.0;
	float off = turned(angle, bounce.x);
	float after = max(0.0, bounce.y - 0.2);
	float deep = 0.42 * (bounce.y < 0.2 ? sin(bounce.y / 0.2 * PI / 2.0) : exp(-after / 0.52) * cos(after * 24.0));
	float pressed = bounce.y < 0.2 ? bounce.y / 0.2 : max(0.0, 1.0 - after / 0.3);
	float r = 1.0 - deep * exp(-off * off / 0.36);
	r += 0.06 * pressed * (sin(off) * sin(off) - cos(off) * cos(off) * 0.6);
	return r + exp(-after / 0.52) * (0.09 * cos(2.0 * off) * sin(after * 19.0) + 0.05 * cos(3.0 * off) * sin(after * 31.0));
}

// The edges of six-sided cells
float net(vec2 at, float pixel) {
	const vec2 STEP = vec2(1.7320508, 3.0);
	vec2 a = mod(at, STEP) - STEP * 0.5;
	vec2 b = mod(at - STEP * 0.5, STEP) - STEP * 0.5;
	vec2 to = abs(dot(a, a) < dot(b, b) ? a : b);
	float inside = 0.8660254 - max(to.x, to.x * 0.5 + to.y * 0.8660254);
	return line(inside, 0.06, pixel);
}

// Sparks round the rim from where it was struck, and a few into it. They jump some 25 times a second.
float sparks(vec2 p, float r, float angle, float pixel) {
	float jump = floor(hit.y * 16.0) + hit.z;
	float reach = 0.4 + (1.0 - pow(1.0 - min(1.0, hit.y * 1.6), 3.0)) * 2.4;
	float off = turned(angle, hit.x);
	float light = 0.0;
	for (float n = 0.0; n < 2.0; n++) {
		float at = abs(off) / reach * 8.0;
		float which = n * 31.0 + sign(off) * 7.0;
		float way = mix(some(floor(at) + which, jump), some(floor(at) + 1.0 + which, jump), fract(at)) - 0.5;
		float far = r - (1.0 + (n > 0.5 ? -0.06 : 0.04) + way * 0.18);
		light += (line(far, 0.02, pixel) + 0.35 * exp(-far * far * 220.0)) * step(at, 8.0);
	}
	vec2 from = vec2(cos(hit.x), sin(hit.x));
	for (float n = 0.0; n < 3.0; n++) {
		float a = hit.x + PI + (some(n, hit.z + 11.0) - 0.5) * 1.4;
		vec2 along = vec2(cos(a), sin(a));
		float at = dot(p - from, along) / (0.35 + 0.4 * some(n, hit.z + 12.0)) * 4.0;
		float way = mix(some(floor(at) + n * 9.0, jump + 5.0), some(floor(at) + 1.0 + n * 9.0, jump + 5.0), fract(at)) - 0.5;
		float far = dot(p - from, vec2(-along.y, along.x)) - way * 0.14;
		light += (0.8 * line(far, 0.017, pixel) + 0.2 * exp(-far * far * 400.0)) * step(0.0, at) * step(at, 4.0);
	}
	return light * (1.0 - hit.y);
}

// The pieces of one that bursts, and drops that fall
float pieces(vec2 p, float r, float angle, float pixel) {
	float light = 0.0;
	for (float n = 0.0; n < 14.0; n++) {
		float a = n / 14.0 * TAU + some(n, 31.0) * 0.4;
		float out_at = 1.12 * (1.0 + fall * (0.4 + some(n, 32.0) * 0.6));
		light += line(r - out_at, 0.03, pixel) * step(abs(turned(angle, a)), 0.12);
		light += line(length(p - vec2(cos(a), sin(a)) * out_at - vec2(0.0, fall * fall)), 0.035, pixel);
	}
	return light * (1.0 - fall);
}

// The bars, the lines of a magnet and the dark edge of both, over the tank, in pixels of the field from the middle of its foot
vec3 poles(vec2 at, float pixel) {
	float light = 0.0;
	float dark = 0.0;
	float wide = half - 1.0;
	for (float n = 0.0; n < 2.0; n++) {
		// The ends of each are a little lower
		float y = -19.0 - n * 6.0 + 2.0 * clamp((abs(at.x) - wide + 2.0) / 2.0, 0.0, 1.0);
		light = max(light, line(at.y - y, 1.0, pixel) * step(abs(at.x), wide));
		dark = max(dark, line(at.y - y, 2.0, pixel) * step(abs(at.x), wide + 1.0));
	}
	float lines = 0.0;
	vec2 from = at - vec2(0.0, -17.0);
	for (float n = 1.0; n <= 4.0; n++) {
		vec2 reach = vec2(half + 2.0 + n * 1.25, 4.0 + n * 2.75);
		vec2 to = from / reach;
		float far = (length(to) - 1.0) * length(to) / max(0.001, length(to / reach));
		float dash = smoothstep(-0.2, 0.2, sin(atan(to.y, to.x) * reach.x * 1.25 - now * 14.0 - n * 1.3));
		float shown = dash * (0.95 - n * 0.11) * step(from.y, 0.0);
		lines = max(lines, line(far, 0.6, pixel) * shown);
		dark = max(dark, line(far, 1.3, pixel) * shown * 0.7);
	}
	return vec3(light, lines, dark);
}

// Its light, and how much it covers of what is behind it, at a place: from its middle, in its radius, down is more.
vec4 shield(vec2 p) {
	float pixel = max(fwidth(p.x), fwidth(p.y));
	// The tones of the land make bright colours pale
	vec3 rich = pow(color, vec3(2.2));
	// It is fainter the less of it is left, and flickers when it is weak
	float strong = (50.0 + 205.0 * left) / 255.0;
	if (left < 0.35) {
		float moment = floor(now * 18.0);
		strong *= some(moment, 1.0) < 0.35 * (1.0 - left / 0.35) + 0.1 ? 0.15 : 0.7 + 0.3 * some(moment, 2.0);
	}
	if (bars) {
		vec3 drawn = poles(p * RADIUS, pixel * RADIUS) * strong * grow * (1.0 - fall);
		float seen = max(drawn.x, drawn.y);
		// With a dark edge, as yellow is hardly seen against a bright cloud
		return vec4(rich * seen, max(seen, drawn.z * 0.5));
	}
	// It grows out of the tank, a little past its size and back, and swells as it bursts
	float g = grow - 1.0;
	float scale = max(0.001, 1.0 + 2.7 * g * g * g + 1.7 * g * g) * (1.0 + 0.12 * fall);
	float angle = atan(p.y, p.x);
	float r = length(p) / scale;
	pixel /= scale;
	vec3 light = vec3(0.0);
	float cover = 0.0;
	float edge = edge_at(angle);
	if (r < edge + 0.1) {
		// As a ball that is seen through: denser to its edge
		vec2 on = p / scale / edge;
		float out_at = min(1.0, r / edge);
		float inside = clamp((edge - r) / pixel + 0.5, 0.0, 1.0);
		float body = mix(0.03, 0.42, pow(out_at, 5.0));
		float glow = 0.0;
		float bent = asin(min(0.999, out_at)) / max(0.001, out_at);
		if (cells) glow += net(on * bent * 4.6, 4.6 * pixel * bent * 1.6) * mix(0.42, 0.2, out_at);
		for (float n = 0.0; n < 2.0; n++) {
			float band = (fract(now * 0.35 + n * 0.5) * 2.0 - 1.0) * 1.25;
			// Faint, so that the tank keeps the colour of its player
			glow += 0.09 * max(0.0, 1.0 - abs(on.y - band) / 0.25);
		}
		if (magnet) {
			for (float n = 1.0; n <= 3.0; n++) {
				float wide = (0.25 + n * 0.22) * (0.85 + 0.15 * sin(now / 1.4 + n));
				float across = sqrt(max(0.0, 1.0 - on.y * on.y)) * wide;
				glow += 0.45 * line(abs(on.x) - across, 0.018, pixel);
			}
		}
		// The glint of the sky, and the light that comes through on the inside of its far side
		vec2 to = mat2(vec2(0.7071, 0.7071), vec2(0.7071, -0.7071)) * (on - vec2(-0.4, -0.42));
		glow += 0.6 * pow(max(0.0, 1.0 - length(to * vec2(2.0, 1.0)) / 0.34), 2.0);
		glow += 0.22 * line(out_at - 0.8, 0.03, pixel) * smoothstep(0.55, 0.3, abs(angle - 0.785));
		// The body of it is darker than its light, so that it is seen against a bright cloud too
		light = (rich * body * 0.75 + mix(rich, vec3(1.0), 0.2) * glow) * inside;
		cover = clamp(body + glow, 0.0, 1.0) * inside;
		float rim = line(r - edge + 0.03, cells ? 0.034 : 0.024, pixel);
		light = mix(light, mix(rich, vec3(1.0), 0.08) * 1.15, rim * 0.95);
		cover = mix(cover, 1.0, rim * 0.95);
	}
	float up = strong * min(1.0, grow * 2.0) * (1.0 - sqrt(fall));
	vec4 all = vec4(light, cover) * up;
	if (fall > 0.0) {
		float bits = min(1.0, pieces(p, length(p), angle, pixel * scale));
		all = vec4(mix(all.rgb, rich * 1.2, bits), max(all.a, bits));
	}
	if (hit.y >= 0.0) {
		float struck = length(p / scale - vec2(cos(hit.x), sin(hit.x)));
		float flash = max(0.0, 1.0 - hit.y * 4.0) * exp(-struck * struck * 14.0);
		all += vec4(mix(rich, vec3(1.0), 0.45) * (sparks(p / scale, r / edge, angle, pixel) * 1.6 + flash * 2.5), 0.0);
	}
	if (bounce.y >= 0.0 && bounce.y < 0.6) {
		float struck = length(p / scale - vec2(cos(bounce.x), sin(bounce.x)) * edge_at(bounce.x));
		all.rgb += mix(color, vec3(1.0), 0.4) * (1.0 - bounce.y / 0.6) * 1.8 * exp(-struck * struck * 9.0);
	}
	return all;
}

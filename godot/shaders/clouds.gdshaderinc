// The clouds, for both skies: the flat one and the one behind the field with depth. They are in three layers over the land,
// seen in perspective, so that each gets smaller, closer and paler towards the horizon: thin streaks very high, fields of
// small tufts under them, and heaps with a flat base and a round top nearest. A cloud is lit by how much of it the light has
// to come through, and not by the slope of its surface, which looks like a relief.

// How many steps are taken through the heaps: more is smoother
uniform int cloud_steps = 14;

// Where the horizon is, in heights of the field from its top
const float HORIZON = 0.9;
const float BASE_OF_HEAPS = 1.0;
const float TOP_OF_HEAPS = 1.5;

float cloud_noise(vec2 p, float blur) {
	return textureLod(noise, p, blur).r;
}

float lumps(vec2 to, float blur) {
	return cloud_noise(to * 0.3 + 0.13, blur) * 0.5 + cloud_noise(to * 0.77, blur + 1.3) * 0.32 + cloud_noise(to * 1.9, blur + 2.6) * 0.18;
}

// How much is eaten out of the heaps in this direction. It goes by the direction and not by the place in the heap, for it is
// finer than the steps through them. The lumps are as round everywhere, and half as large when the heaps are twice as far:
// between two such distances one size gives way to the next.
float eaten(vec3 ray, float drift) {
	float twice = -log2(ray.y);
	float size_of = exp2(floor(twice));
	vec2 to = ray.xy * size_of + vec2(drift * 11.8, floor(twice) * 0.37);
	vec2 next = ray.xy * size_of * 2.0 + vec2(drift * 11.8, (floor(twice) + 1.0) * 0.37);
	return 1.0 - mix(lumps(to, 0.0), lumps(next, 0.0), smoothstep(0.2, 0.8, fract(twice)));
}

// How dense a heap is at a place: a wide shape, which is narrower the higher it is, without what is eaten out of it. What is
// eaten is more at the top, so that the base is flat.
float heaps(vec3 p, float drift, float cover, float bites, float steep, float blur) {
	float up = (p.y - BASE_OF_HEAPS) / (TOP_OF_HEAPS - BASE_OF_HEAPS);
	vec2 at_land = p.xz * 0.085 + vec2(drift, 0.0);
	float wide = cloud_noise(at_land, blur) * 0.76 + cloud_noise(at_land * 2.3 + 0.31, blur + 1.2) * 0.24;
	float full = wide - (1.0 - cover) - up * up * 0.16 - bites * (0.2 + 0.25 * up);
	return clamp((full + 0.13) * steep, 0.0, 1.0) * smoothstep(-0.02, 0.12, up) * smoothstep(1.0, 0.75, up);
}

// A layer with no thickness of its own: how much of it there is
float sheet(vec2 p, vec2 stretch, float cover, float blur) {
	vec2 at_land = p * stretch;
	float wide = cloud_noise(at_land * 0.23 + 0.17, blur);
	float fine = cloud_noise(at_land, blur) * 0.6 + cloud_noise(at_land * 2.9 + 0.4, blur + 1.0) * 0.4;
	return smoothstep(1.0 - cover, 1.32 - cover, fine * 0.6 + wide * 0.5);
}

// The grain, from 0 to 1, differs from pixel to pixel: it hides the steps.
vec3 with_clouds(vec3 color, vec2 at, vec2 field, float grain) {
	if (clouds <= 0.0) return color;
	float rise = HORIZON - at.y / field.y;
	if (rise <= 0.02) return color;
	vec3 ray = vec3((at.x - field.x * 0.5) / field.y, rise, 1.0);
	vec3 to_sun = normalize(vec3((sun.x - field.x * 0.5) / field.y, max(0.06, HORIZON - sun.y / field.y), 1.0));
	// Light goes on nearly straight through thin clouds, so their edges shine around the sun
	float facing = max(0.0, dot(normalize(ray), to_sun));
	float through = 0.25 + 0.5 * pow(facing, 6.0) + 1.6 * pow(facing, 60.0);
	// What is over the land comes from where the wind blows from, so the clouds go with it
	float blow = -TIME * wind * 0.00001;
	// The sun is in a place of its own in each round, and so other clouds come over the land
	vec2 place = vec2(sun.x * 0.047, sun.x * 0.031);
	vec3 air = mix(middle, low, 0.7);
	// Little light comes through a sky that is covered
	float gloom = smoothstep(0.85, 1.05, clouds);
	vec3 lit = mix(sun_color, air, 0.2) * mix(1.0, 0.42, gloom);
	vec3 shade = (middle * 0.34 + top * 0.2 + low * 0.04) * mix(1.0, 0.7, gloom);

	// Streaks, stretched by the wind up there
	float away = 3.6 / rise;
	float seen = sheet(ray.xz * away + place, vec2(0.022, 0.07), clouds * 0.62, log2(away) * 0.6 - 1.0);
	seen *= exp(-away * 0.055);
	color = mix(color, mix(lit, air, 0.35) * (0.6 + 0.5 * through), seen * 0.4);

	// Tufts
	away = 2.1 / rise;
	vec2 tufts = ray.xz * away + vec2(blow * 14.0, 3.0) + place;
	float thick = sheet(tufts, vec2(0.11, 0.14), 0.23 + clouds * 0.27, log2(away) - 0.5);
	float haze = 1.0 - exp(-away * 0.07);
	vec3 tuft = mix(lit * (0.55 + through), shade * 1.35, smoothstep(0.2, 1.0, thick) * 0.6);
	color = mix(color, mix(tuft, air, haze), smoothstep(0.0, 0.6, thick) * 0.62 * exp(-away * 0.05));

	// Heaps: through the layer from its base to its top, the nearest part first
	float first = BASE_OF_HEAPS / rise;
	float step_long = (TOP_OF_HEAPS - BASE_OF_HEAPS) / rise / float(cloud_steps);
	float blur = log2(first * 0.35) + 0.5;
	float left = 1.0;
	vec3 heap_color = vec3(0.0);
	float cover = 0.2 + clouds * 0.36;
	float bites = eaten(ray, blow);
	// The steps get longer with the distance, and a sharp edge would show them as stripes
	float steep = 6.0 / (1.0 + step_long * 6.0);
	for (int i = 0; i < cloud_steps; i++) {
		vec3 p = ray * (first + (float(i) + grain) * step_long) + vec3(place.x, 0.0, place.y);
		float dense = heaps(p, blow, cover, bites, steep, blur);
		if (dense > 0.01) {
			// How much cloud is over it, and between it and the sun
			float over = heaps(p + vec3(0.0, 0.14, 0.0), blow, cover, bites, steep, blur) + heaps(p + to_sun * vec3(0.3, 0.3, 0.3) + vec3(0.0, 0.1, 0.0), blow, cover, bites, steep, blur);
			float light = exp(-over * 2.1) * (0.62 + through) + 0.03;
			float up = (p.y - BASE_OF_HEAPS) / (TOP_OF_HEAPS - BASE_OF_HEAPS);
			vec3 here = mix(shade * (0.75 + 0.5 * up), lit, clamp(light, 0.0, 1.3));
			float taken = 1.0 - exp(-dense * 16.0 / float(cloud_steps) * 1.4);
			heap_color += left * taken * here;
			left *= 1.0 - taken;
			if (left < 0.02) break;
		}
	}
	float solid = 1.0 - left;
	if (solid > 0.0) {
		float far_off = 1.0 - exp(-first * 0.09);
		vec3 heap_here = mix(heap_color / solid, air, far_off);
		// No star is seen through the thick of it
		color = mix(color, heap_here, smoothstep(0.0, 0.9, solid) * exp(-max(0.0, first - 5.0) * 0.16));
	}
	return color;
}

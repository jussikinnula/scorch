shader_type canvas_item;
render_mode blend_add;
// The halo of the one who won, as client/components/Halo.tsx makes it: uneven rays in two rings that turn against each other.

float hash(float n) { return fract(sin(n * 91.7) * 4375.5); }

float rays(float angle, float r, float count, float own) {
	float at = angle / TAU * count;
	float light = 0.0;
	for (float i = -1.0; i <= 1.0; i++) {
		float ray = floor(at) + i;
		float id = mod(ray, count) + own;
		float off = (at - ray - 0.5 - (hash(id) - 0.5) * 0.7) / count * TAU;
		light += (0.55 + 0.45 * hash(id + 3.0)) * exp(-off * off / pow(0.05 + 0.07 * hash(id + 5.0), 2.0)) * max(0.0, 1.0 - r / (0.62 + 0.38 * hash(id + 7.0)));
	}
	return light;
}

void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	float r = length(p);
	float angle = atan(p.y, p.x) + PI;
	float light = 0.55 * exp(-pow(r / 0.34, 2.0));
	light += 0.6 * rays(mod(angle + TIME * 0.05, TAU), r, 13.0, 0.0) + 0.6 * rays(mod(angle - TIME * 0.035 + TAU * 100.0, TAU), r, 9.0, 40.0);
	COLOR = vec4(mix(vec3(1.0, 0.9, 0.6), vec3(1.0, 0.5, 0.06), smoothstep(0.1, 0.8, r)) * light * 0.5 * smoothstep(1.0, 0.75, r), 1.0);
}

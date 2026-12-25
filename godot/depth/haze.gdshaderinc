// The haze that the land goes into behind the plane of play: the same for the dirt and for the hills behind it.

// The ground right behind the plane of play is clear, and it is soon lost in the haze: so a pit in that plane is seen as
// open, and not as more of the same ground.
float mist_at(float behind, float seen_y, float high) {
	float mist = 1.0 - exp(-max(0.0, behind - 20.0) / 200.0);
	return clamp(mist + 0.25 * smoothstep(0.80, 1.02, seen_y / high) * smoothstep(300.0, 1200.0, behind), 0.0, 0.96);
}

// The rock itself takes the colour of the sky before it is lost in the haze
vec3 faded(vec3 rock, float mist, vec3 top, vec3 low) {
	return mix(rock, top * 0.5 + low * 0.25, smoothstep(0.05, 0.5, mist)) * (1.0 - mist);
}

// By where in the picture it is seen
vec3 haze_at(vec2 seen, vec2 sun, vec3 low, vec3 middle, vec3 sun_color, float flash) {
	float far = length((seen - sun) * vec2(1.0, 1.25));
	return (low * 0.62 + middle * 0.12 + sun_color * 0.5 * exp(-far / 240.0) + vec3(1.0, 0.75, 0.5) * flash * 0.3) * 0.62;
}

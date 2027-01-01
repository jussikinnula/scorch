// How far its dark edge goes, in the world: as that of the tanks in the flat field
const float EDGE = 0.011;

// The nearest thing is at 1 and the furthest at 0, and nothing of the field is nearer than a half
vec4 in_front(vec4 placed, float nearer) {
	placed.z = placed.z * 0.5 + placed.w * (0.5 + nearer);
	return placed;
}

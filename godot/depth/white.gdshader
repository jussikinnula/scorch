shader_type spatial;
// New snow on what of a wreck faces up.

uniform float lies = 0.0;

varying float up;

void vertex() {
	up = normalize(mat3(MODEL_MATRIX) * NORMAL).y;
}

void fragment() {
	ALBEDO = vec3(0.6, 0.65, 0.74);
	ROUGHNESS = 0.9;
	ALPHA = smoothstep(1.0 - lies * 0.75, 1.15 - lies * 0.75, up) * min(1.0, lies * 1.6);
}

// A tongue of fire, for what burns after an explosion: wide at its foot, torn at its top. p goes from -1 to 1 across it and
// from 0 at its foot to 1 at its top. The colour has its cover in it already.

vec4 flame_at(sampler3D volume, vec2 p, float number, float t) {
	float up = clamp(p.y, 0.0, 1.0);
	vec3 way = vec3(p.x * 0.16 + number * 0.37, p.y * 0.3 - t * 0.55, number * 0.21 + t * 0.09);
	float bend = texture(volume, way * 0.7).r - 0.6;
	float rag = texture(volume, way * 1.9 + 0.31).r;
	float x = p.x + bend * 1.6 * up;
	float half = 0.72 * pow(1.0 - up, 0.62) * smoothstep(-0.02, 0.16, p.y) + 0.02;
	float inside = 1.0 - abs(x) / half - (rag - 0.35) * (0.5 + 1.3 * up);
	float heat = clamp(inside * 1.25 + 0.16, 0.0, 1.0) * (1.0 - 0.55 * up);
	float cover = smoothstep(0.0, 0.3, inside) * smoothstep(1.0, 0.8, abs(p.x)) * smoothstep(1.0, 0.86, p.y);
	vec3 color = mix(vec3(1.1, 0.09, 0.01), vec3(3.2, 0.85, 0.08), smoothstep(0.05, 0.4, heat));
	color = mix(color, vec3(4.4, 2.5, 0.7), smoothstep(0.4, 0.85, heat));
	return vec4(color * cover, cover * 0.75);
}

// The beams of the web game: a Laser, lightning, and the blue one that a destroyed tank goes up in. Inputs: P (world), T,
// Line (from and to, in pixels of the field), State (0 laser / 1 lightning / 2 death beam, age, how much is left, a number)
struct Beam
{
	float hash(float a, float b) { return frac(sin(dot(float2(a, b), float2(12.9898, 78.233))) * 43758.5453); }
	/** How far lightning strays from its way, broken in the middle again and again. */
	float stray(float along, float key)
	{
		float sum = 0.0, much = 0.12, parts = 3.0;
		for (int i = 0; i < 5; i++)
		{
			float at = along * parts, n = floor(at);
			sum += (lerp(hash(key + n, i + 1.0), hash(key + n + 1.0, i + 1.0), at - n) - 0.5) * much;
			much *= 0.55;
			parts *= 2.1;
		}
		return sum * saturate(along * 9.0) * saturate((1.0 - along) * 9.0);
	}
	float line_(float far, float wide) { return smoothstep(wide * 0.5 + 0.7, max(0.0, wide * 0.5 - 0.7), abs(far)); }
	float glow(float far, float wide) { return exp(-far * far / (wide * wide)); }
} b;
float4 Place = float4(0.0, 0.0, 1.0, 0.0);
//PLACE
float2 from = Line.xy, way = Line.zw - Line.xy;
float whole = max(length(way), 1.0);
way /= whole;
float2 d = p - from;
float along = dot(d, way), far = dot(d, float2(-way.y, way.x)), age = State.y, left = State.z;
float3 light = 0.0;
if (State.x < 0.5)
{
	float end = whole * saturate(age / 0.07), on_it = smoothstep(-1.0, 1.0, along) * smoothstep(end + 1.0, end - 1.0, along);
	float ripple = 0.85 + 0.15 * sin(along * 0.16 - T * 90.0);
	light = on_it * left * (float3(1.5, 0.05, 0.08) * b.glow(far, 11.0) * ripple + float3(6.0, 0.4, 0.4) * b.glow(far, 3.2 * left) + float3(14.0, 9.0, 9.0) * b.line_(far, 2.0 * left));
	light += float3(9.0, 1.8, 1.4) * left * pow(saturate(1.0 - length(d) / 15.0), 2.0);
	light += float3(12.0, 3.2, 1.8) * left * step(whole - 1.0, end) * pow(saturate(1.0 - length(p - Line.zw) / 18.0), 2.0);
}
else if (State.x < 1.5)
{
	float t = saturate(along / whole), on_it = step(0.0, along) * step(along, whole);
	float off = far - b.stray(t, State.w) * whole;
	light = on_it * (float3(0.7, 0.9, 2.6) * b.glow(off, 9.0) + float3(3.0, 3.6, 8.0) * b.glow(off, 2.6) + float3(12.0, 13.0, 17.0) * b.line_(off, 1.8));
	for (int i = 0; i < 5; i++)
	{
		// The branches leave the main one, and run out to the side
		float start = 0.12 + 0.16 * i + 0.08 * b.hash(State.w, i + 40.0), deep = (1.0 - start) * (0.3 + 0.35 * b.hash(State.w, i + 50.0));
		float u = (t - start) / deep, lean = (b.hash(State.w, i + 60.0) - 0.5) * 1.6;
		if (u < 0.0 || u > 1.0) continue;
		float side = far - (b.stray(start, State.w) + lean * (t - start) + b.stray(u, State.w + i * 7.0 + 3.0) * deep * 1.3) * whole;
		side /= sqrt(1.0 + lean * lean);
		light += (1.0 - u) * (float3(0.4, 0.5, 1.5) * b.glow(side, 5.0) + float3(5.0, 6.0, 10.0) * b.line_(side, 1.0));
	}
	light *= left;
	light += float3(4.0, 5.0, 9.0) * left * pow(saturate(1.0 - length(p - Line.zw) / 46.0), 3.0);
}
else
{
	float end = whole * saturate(age / 0.12), on_it = smoothstep(end + 2.0, end - 2.0, along), beat = 0.9 + 0.1 * sin(age * 60.0);
	float ripple = 0.8 + 0.2 * sin(along * 0.07 - T * 26.0) * sin(along * 0.031 - T * 17.0);
	light = on_it * (float3(0.02, 0.12, 1.0) * b.glow(far, 20.0 * left + 0.1) * ripple + float3(0.05, 0.4, 3.4) * b.line_(far, 16.0 * left) * (0.55 + 0.45 * pow(saturate(abs(far) / (8.0 * left + 0.1)), 2.0)) * beat);
	light += on_it * (float3(3.0, 4.6, 9.0) * b.glow(far, 2.6 * left + 0.05) + float3(9.0, 11.0, 14.0) * b.line_(far, 2.6 * left)) * beat;
	for (int i = 0; i < 2; i++)
	{
		// Two strands that wind around it, the one behind it fainter
		float turn = along / 108.0 * 6.28318 + age * 6.28318 + i * 3.14159;
		light += on_it * float3(0.8, 2.8, 8.0) * b.line_(far - sin(turn) * 13.5 * left, 1.6) * (0.6 + 0.4 * cos(turn));
	}
	light *= saturate(left * 1.5);
}
return light;

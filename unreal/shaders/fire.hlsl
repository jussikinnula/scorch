// The ball of fire of godot/shaders/fireball.gdshader, line for line: a solid of billows from the same block of noise
// that turns to smoke. Inputs: P (world), Place, Clock (age, life, seed, side of the sun), SkyLight, SunColor, Volume, and the
// way to burn: Burn (hot, soot, soot at the end, how fine), More (when it comes apart, darkness, how much of the smoke and of
// the fire has the hue), Hue (and how much it is dust), Ground (the colour of the dust)
struct Fire
{
	Texture3D block; SamplerState taker; float seed; float fine; float3 hue;
	float take(float3 q) { return block.SampleLevel(taker, q, 0).r; }
	float rise(float v, float a, float b) { return smoothstep(a, b, v); }
	float3 surface(float3 q, float t, float ball)
	{
		float3 flow = q * 0.62 + float3(seed, seed * 0.37 + 0.10 * t, seed * 0.71 - 0.06 * t);
		float large = take(flow), small = take(flow * 2.3 * (0.6 + 0.4 * fine) + 0.31);
		return float3((length(q) - ball * (0.95 + (large - 0.66) * 0.62 + (small - 0.62) * 0.09)) * 0.6, large, small);
	}
	float3 burning(float heat)
	{
		heat = clamp(heat, 0.0, 1.25);
		float3 c = lerp(float3(0.003, 0.001, 0.001), float3(0.22, 0.011, 0.002), rise(heat, 0.0, 0.30));
		c = lerp(c, float3(0.84, 0.13, 0.006), rise(heat, 0.22, 0.58));
		c = lerp(c, float3(1.25, 0.52, 0.07), rise(heat, 0.50, 0.82));
		return lerp(c, float3(2.7, 1.75, 0.62), rise(heat, 0.76, 1.2));
	}
	float3 tinted(float3 c, float much)
	{
		float3 grey = float3(0.3, 0.59, 0.11);
		return lerp(c, hue * dot(c, grey) / max(dot(hue, grey), 0.12), much);
	}
} f;
f.block = Volume; f.taker = VolumeSampler; f.seed = Clock.z; f.fine = Burn.w; f.hue = Hue.rgb;
float dust = Hue.w;
//PLACE
float age = Clock.x, life = Clock.y;
float t = saturate(age / life);
float ball = 1.0 - exp(-age * 9.0 / max(1.0, life * 0.5));
float part = f.rise(t, More.x, 1.0);
p.y += part * 0.22;
p /= 1.0 + part * 0.14;
ball *= 0.985 + 0.05 * t;
float reach = ball * 1.22;
float across = reach * reach - dot(p, p);
float4 seen = 0.0;
if (across > 0.0 && t < 1.0)
{
	float z = -sqrt(across), closest = 1.0;
	float3 at = 0.0;
	bool met = false;
	for (int i = 0; i < 44; i++)
	{
		at = float3(p, z);
		float far = f.surface(at, t, ball).x;
		closest = min(closest, far);
		if (far < 0.004) { met = true; break; }
		z += max(far, 0.006);
		if (z > 0.35) break;
	}
	float alpha = met ? 1.0 : 1.0 - smoothstep(0.0, 0.012 + 0.09 * t * t, closest);
	if (alpha > 0.0)
	{
		float3 told = f.surface(at, t, ball);
		float2 e = float2(0.022, -0.022);
		float3 normal = normalize(e.xyy * f.surface(at + e.xyy, t, ball).x + e.yyx * f.surface(at + e.yyx, t, ball).x
			+ e.yxy * f.surface(at + e.yxy, t, ball).x + e.xxx * f.surface(at + e.xxx, t, ball).x + float3(0, 0, -1e-5));
		float3 flow = at * 0.62 * Burn.w + float3(f.seed, f.seed * 0.37 + 0.10 * t, f.seed * 0.71 - 0.06 * t);
		float grain = f.take(flow * 4.1 + 0.17);
		float rough = told.y * 0.66 + told.z * 0.22 + grain * 0.12;
		float uneven = f.take(at * 0.23 + f.seed * 1.7) - 0.62;
		float thick = saturate(-at.z / max(ball, 0.05));
		float heat = Burn.x - 0.42 * pow(t, 0.8) + uneven * 0.9 + (0.62 - rough) * 1.8 + (thick - 0.6) * 0.3 + 0.45 * exp(-age * 8.0);
		float sooty = lerp(Burn.y, Burn.z, t * t * (3.0 - 2.0 * t)) + 0.5 * part - 0.35 * exp(-age * 6.0);
		float covered = f.rise((rough - 0.52) * 1.9 - uneven + sooty + (0.6 - thick) * 0.2, 0.3, 0.68);
		float hollow = smoothstep(0.32, 0.72, rough);
		float above = max(0.0, dot(normal, normalize(float3(Clock.w * 0.45, -0.85, -0.45))));
		float3 light = (SkyLight * 0.75 + 0.12) * (0.45 + 0.55 * max(0.0, -normal.y)) + (SunColor * 0.7 + 0.3) * above * 1.15;
		light *= 0.25 + 0.75 * hollow;
		float3 smoke = lerp(float3(0.20, 0.165, 0.15) * lerp(More.y, 1.0, t * t), Hue.rgb * 0.42, More.z * 0.94) * light;
		float3 behind = f.tinted(f.burning(heat * 0.68), max(More.z * 0.9, More.w)) * saturate(heat - 0.12) * 0.75 * (1.0 - f.rise(t, 0.7, 1.0));
		float3 color = lerp(f.tinted(f.burning(heat), More.w) * (0.75 + 0.25 * light.g) * 2.2, smoke + behind, covered);
		color = lerp(color, Ground.rgb * light * (0.75 + 0.5 * rough), dust);
		float going = max(part, dust * f.rise(t, 0.35, 1.0));
		float left = going <= 0.0 ? 1.0 : f.rise(rough * 0.8 + thick * 0.35, going * 1.12 - 0.35, going * 1.12 + 0.06);
		alpha *= left * (1.0 - going * 0.35);
		seen = float4(color * alpha, alpha);
	}
}
float haze = exp(-max(0.0, length(p) - ball) * 7.0) * exp(-t * 6.0) * (1.0 - dust) * smoothstep(1.7, 1.0, length(p));
seen.rgb += f.tinted(float3(0.55, 0.14, 0.03), max(More.z, More.w)) * haze * (1.0 - seen.a);
Alpha = seen.a;
return seen.rgb;

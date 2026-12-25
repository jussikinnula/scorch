// The fire of the engine of a weapon in flight, and what shines around it. Inputs: P (world), T (time), Place (its point in
// the plane of play), Turn (cos, sin), Flame (where it leaves, its width and length, a number of its own), Halo (where, its
// reach and strength), Color (of the halo)
//PLACE
float2 q = float2(dot(p, Turn.xy), dot(p, float2(-Turn.y, Turn.x)));
float3 light = Color.rgb * Halo.z * 2.2 * pow(saturate(1.0 - length(q - float2(Halo.x, 0.0)) / max(Halo.y, 0.01)), 2.2);
if (Flame.z > 0.0)
{
	float beat = 0.95 + 0.14 * sin(T * 61.0 + Flame.w * 9.0) + 0.09 * sin(T * 97.0 + Flame.w * 5.0);
	float back = (Flame.x - q.x) / (Flame.z * 1.35 * beat);
	float side = q.y + Flame.y * 0.35 * back * sin(back * 9.0 - T * 55.0 + Flame.w);
	float wide = Flame.y * (0.55 + 0.75 * sqrt(saturate(back))) * saturate(1.0 - back);
	float in_it = back > 0.0 && back < 1.0 ? smoothstep(wide, wide * 0.25, abs(side)) : 0.0;
	float hot = smoothstep(wide * 0.62, 0.0, abs(side)) * saturate(1.0 - back * 1.7) * in_it;
	light += in_it * (1.0 - back) * float3(7.0, 1.7, 0.22) + hot * float3(12.0, 8.0, 3.5);
	light += float3(0.7, 0.24, 0.05) * pow(saturate(1.0 - length(q - float2(Flame.x - Flame.y, 0.0)) / (Flame.y * 4.5)), 2.0);
}
return light;

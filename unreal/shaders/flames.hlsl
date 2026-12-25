// A tongue of burning Napalm that stands on the ground, one of many beside each other. Inputs: P (world), T (time),
// Base (the world place of the pane, whose middle is at half of its height), State (age, how long it burns, size in pixels)
float4 Place = float4(0.0, 0.0, 1.0, 0.0);
//PLACE
float2 base = float2(640.0, 40.0) + (float2(Base.y / 10.0 + 640.0, 720.0 - Base.z / 10.0) - float2(640.0, 40.0)) * 1500.0 / (1500.0 + Base.x / 10.0);
float size = State.z, key = frac(base.x * 0.137) * 40.0;
float2 q = (p - base) / size;
float up = 0.5 - q.y;
float left = saturate(1.0 - State.x / State.y), tall = (0.55 + 0.45 * sin(key * 3.1 + T * 7.0) * sin(key + T * 11.0)) * sqrt(left);
float sway = 0.10 * sin(up * 7.0 - T * 13.0 + key) * up + 0.05 * sin(up * 15.0 - T * 21.0 + key * 2.0) * up;
float h = up / max(tall, 0.05), wide = 0.34 * sqrt(saturate(h * 6.0 + 0.5)) * pow(saturate(1.0 - h), 0.7);
float far = abs(q.x + sway);
float in_it = smoothstep(wide, wide * 0.35, far) * step(0.0, up) * step(h, 1.0);
float hot = smoothstep(wide * 0.6, 0.0, far) * saturate(1.0 - h * 1.5);
float3 light = in_it * lerp(float3(4.6, 1.3, 0.14), float3(2.4, 0.32, 0.03), saturate(h)) + hot * float3(5.0, 3.2, 1.0);
light += float3(0.55, 0.16, 0.03) * exp(-dot(q - float2(0.0, 0.3), q - float2(0.0, 0.3)) * 14.0) * smoothstep(0.5, 0.3, length(q));
return light * smoothstep(0.0, 0.35, left);

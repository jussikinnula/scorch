// A weapon in flight, from the shapes of the web game (godot/shapes.mjs): its colours, the way its surface faces with its
// gleam, and how it shines by itself, in three pictures above each other. The sun, the fires and the sky of the engine
// light it. Inputs: P (world), Place (its point in the plane of play), Turn (cos, sin, how large a pixel of the picture is),
// Rect (where it is in the picture), Point (its point there), Sheet
//PLACE
float2 q = float2(dot(p, Turn.xy), dot(p, float2(-Turn.y, Turn.x))) / Turn.z + Point.xy;
// The engine may have made the picture higher, to a power of two
uint wide, high;
Sheet.GetDimensions(wide, high);
float2 sheet = float2(1024.0, 1024.0 * float(high) / float(wide)), uv = (q + Rect.xy) / sheet;
float2 ddx_ = ddx(uv), ddy_ = ddy(uv);
float inside = all(q > 0.5) && all(q < Rect.zw - 0.5) ? 1.0 : 0.0;
float4 paint = Sheet.SampleGrad(SheetSampler, uv, ddx_, ddy_);
float4 faces = Sheet.SampleGrad(SheetSampler, uv + float2(0.0, 1078.0 / sheet.y), ddx_, ddy_);
float shines = Sheet.SampleGrad(SheetSampler, uv + float2(0.0, 2156.0 / sheet.y), ddx_, ddy_).r;
float3 color = pow(saturate(paint.rgb / max(paint.a, 0.05)), 2.2);
float2 n = faces.rg / max(faces.a, 0.05) * 2.0 - 1.0;
n = Turn.xy * n.x + float2(-Turn.y, Turn.x) * n.y;
float ahead = sqrt(max(0.05, 1.0 - dot(n, n)));
float gleam = saturate(faces.b / max(faces.a, 0.05)) * 1.5;
Normal = normalize(float3(-ahead, n.x, -n.y));
Mask = paint.a * inside;
Metal = saturate(gleam * 0.35);
Rough = lerp(0.72, 0.28, saturate(gleam));
// As in the web game some of the light comes from above and from the side of the eye, or it would be dark against the sky
float3 above = normalize(float3(-0.25, -0.8, 0.55));
float toward = max(0.0, dot(float3(n, ahead), above)), mirror = max(0.0, 2.0 * toward * ahead - above.z);
Emissive = color * (0.10 + 0.75 * toward) * float3(1.0, 0.86, 0.76) + gleam * pow(mirror, 14.0) * 1.1 + color * shines * 3.2;
return color;

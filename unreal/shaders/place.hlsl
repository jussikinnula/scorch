float2 on = float2(640.0, 40.0) + (float2(P.y / 10.0 + 640.0, 720.0 - P.z / 10.0) - float2(640.0, 40.0)) * 1500.0 / (1500.0 + P.x / 10.0);
float2 p = (on - Place.xy) / Place.z;

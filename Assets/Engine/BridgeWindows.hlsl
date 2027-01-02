// The room behind litWindows.ts, traced from the active stereo eye.
#ifdef BRIDGE_WINDOWS
float SeedOf(float seed, float n) { return frac(sin(seed * 12.9 + n * 78.2) * 437.5); }
half4 DrawWindow(Varyings i) {
  float2 part = i.spot / i.pane.xy;
  bool caravan = i.look.z > 0.5;
  float3 cloth = lerp(float3(0.95, 0.62, 0.30), float3(0.98, 0.78, 0.48), SeedOf(i.look.y, 1.0));
  if (SeedOf(i.look.y, 2.0) > 0.72) cloth = float3(0.86, 0.34, 0.20);
  // Folds of the curtain, and the lamp behind it that makes its middle brighter.
  float folds = 0.80 + 0.12 * sin(i.spot.x * 62.0 + 2.2 * sin(i.spot.y * 2.0 + i.look.y)) + 0.08 * sin(i.spot.x * 131.0);
  float edge = 1.0 - (i.look.x > 1.5 && i.look.x < 2.5 ? 0.985 : 0.34 + 0.10 * SeedOf(i.look.y, 3.0)) - 0.05 * part.y * part.y;
  float drawn = smoothstep(edge - 0.02, edge + 0.02, abs(part.x));
  float2 lamp = (i.spot - float2(0.2 * SeedOf(i.look.y, 5.0) - 0.1, 0.18)) / 0.7;
  float3 curtain = cloth * folds * (0.42 + 0.85 * exp(-dot(lamp, lamp)));

  if (i.look.x > 3.5) {
    float pleat = 0.70 + 0.16 * cos(i.spot.x * 58.0) + 0.055 * cos(i.spot.x * 116.0);
    float2 rim = smoothstep(float2(0.90, 0.86), 1.0, abs(part));
    float3 closed = float3(0.19, 0.085, 0.058) * pleat;
    closed += float3(0.86, 0.40, 0.12) * max(rim.x, rim.y) * pleat;
    return float4(closed * lerp(0.25, 1.0, smoothstep(0.010, 0.021, abs(i.spot.x))), 1.0);
  }
  float3 room = 0.0;
  if (drawn < 1.0) {
    float deep = caravan ? 1.7 : 2.6;
    float3 low = float3(-1.35 + 0.5 * SeedOf(i.look.y, 4.0), -1.15, 0.0);
    float3 high = float3(1.05 + 0.5 * SeedOf(i.look.y, 4.0), 0.78, deep);
    float3 from = float3(i.spot, 0.0);
    float3 ray = normalize(i.ray);
    float3 direction = step(0.0, ray);
    float3 to = abs((lerp(low, high, direction) - from) / ((2 * direction - 1) * max(abs(ray), 0.0001)));
    float far = min(to.z, min(to.x, to.y));
    float3 hit = from + ray * far;
    float3 facing; float3 tone;
    float3 wall = lerp(float3(0.80, 0.62, 0.40), float3(0.62, 0.70, 0.52), step(0.5, SeedOf(i.look.y, 6.0)));
    if (caravan) wall = float3(0.70, 0.47, 0.27);
    if (far == to.z) {
      facing = float3(0.0, 0.0, -1.0);
      tone = wall * (0.93 + 0.07 * step(0.5, frac(hit.x * 7.0)));
      // A picture in its frame, and a cupboard.
      float2 framed = abs(hit.xy - float2(-0.28 + 0.4 * SeedOf(i.look.y, 7.0), 0.18)) - float2(0.22, 0.16);
      float hung = max(framed.x, framed.y);
      tone = lerp(tone, float3(0.22, 0.12, 0.06), step(hung, 0.03));
      tone = lerp(tone, lerp(float3(0.25, 0.42, 0.40), float3(0.75, 0.66, 0.42), smoothstep(0.1, 0.24, hit.y)), step(hung, 0.0));
      tone = lerp(tone, float3(0.38, 0.22, 0.11) * (0.85 + 0.15 * step(0.03, abs(frac(hit.x * 2.2) - 0.5))), step(hit.y, -0.32));
    } else if (far == to.y) {
      facing = float3(0.0, -sign(ray.y), 0.0);
      tone = ray.y > 0.0 ? float3(0.86, 0.80, 0.68) : float3(0.36, 0.22, 0.12);
    } else {
      facing = float3(-sign(ray.x), 0.0, 0.0);
      tone = wall * 0.9;
    }
    // A lamp with a shade stands in the room or hangs from its ceiling.
    float3 bulb = float3(0.32 - 0.5 * SeedOf(i.look.y, 8.0), caravan ? 0.42 : 0.36, deep * 0.62);
    float3 toLamp = bulb - hit;
    float away = length(toLamp);
    room = tone * float3(1.0, 0.80, 0.52) * (0.16 + 1.15 * max(0.0, dot(facing, toLamp / away) * 0.75 + 0.25) / (0.45 + away * away));
    float3 onRay = from + ray * dot(bulb - from, ray);
    float3 off = onRay - bulb;
    float shade = step(abs(off.y), 0.085) * step(abs(off.x), 0.115 - off.y * 0.5);
    room = lerp(room, float3(1.35, 1.02, 0.60), shade);
    room += float3(1.0, 0.66, 0.30) * exp(-dot(off, off) * 14.0) * 0.4;
    if (i.look.x > 2.5 && i.look.x < 3.5) {
      // Somebody walks up and down, or sways to the music.
      float pace = sin(_Time.y * 0.23 + i.look.y * 9.0);
      float stands = 1.05;
      float2 there = (from + ray * (stands / max(ray.z, 0.0001))).xy;
      float2 me = there - float2(0.42 * smoothstep(-0.7, 0.7, pace) - 0.24 + 0.022 * sin(_Time.y * 2.1), 0.012 * abs(sin(_Time.y * 2.1)));
      float head = length((me - float2(0.0, 0.27)) * float2(1.0, 0.82)) - 0.098;
      // Shoulders that slope, arms that hang down beside the body.
      float2 trunk = abs(me - float2(0.0, -0.52)) - float2(0.075, 0.42);
      float body = length(max(trunk, 0.0)) + min(max(trunk.x, trunk.y), 0.0) - 0.095;
      float2 arm = float2(abs(me.x) - 0.165 - 0.05 * (1 - smoothstep(-0.5, -0.05, me.y)), me.y + 0.34);
      body = min(body, length(float2(arm.x, max(abs(arm.y) - 0.27, 0.0))) - 0.042);
      float neck = max(abs(me.x) - 0.045 - 0.09 * (1 - smoothstep(0.0, 0.12, me.y)), abs(me.y - 0.1) - 0.1);
      float person = min(head, min(body, neck));
      float rim = smoothstep(-0.05, 0.0, person);
      float3 dressed = me.y > 0.15 ? float3(0.20, 0.10, 0.05) : float3(0.17, 0.10, 0.11);
      room = lerp(dressed * (0.3 + 1.3 * rim * rim), room, smoothstep(-0.006, 0.006, person));
    }
    // Glass shows a little of the night.
    room = room * 0.94 + float3(0.004, 0.006, 0.010);
  }
  float3 seen = lerp(room, curtain, drawn);
  // The bars between the panes, dark against the light.
  float bar = caravan ? abs(i.spot.x) - 0.016 : abs(i.spot.y + 0.012) - 0.022;
  seen = lerp(caravan ? float3(0.030, 0.029, 0.028) : float3(0.16, 0.135, 0.10), seen, smoothstep(0.0, 0.004, bar));
  return float4(seen, 1.0);
}
#endif

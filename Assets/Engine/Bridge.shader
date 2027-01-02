Shader "Crater Lake/Surface"
{
    Properties
    {
        _BaseMap("Picture", 2D) = "white" {}
        _EffectMap("Effect picture", 2D) = "white" {}
        _EffectValues("Effect values", Vector) = (0,0,0,0)
        _MirrorRight("Mirror right and width", Vector) = (1,0,0,1)
        _MirrorUp("Mirror up and height", Vector) = (0,1,0,1)
        _MirrorAway("Mirror view direction", Vector) = (0,0,1,0)
        _Effect("Effect", Float) = 0
        _BaseColor("Colour", Color) = (1,1,1,1)
        [HDR] _EmissionColor("Emission", Color) = (0,0,0,0)
        _Uv("Texture scale and offset", Vector) = (1,1,0,0)
        _UvTurn("Texture rotation and centre", Vector) = (1,0,0,0)
        _InstanceTint("Instance tint", Vector) = (1,1,1,1)
        _Vertex("Vertex colours", Float) = 0
        _Lit("Lighting", Float) = 0
        _UseFog("Fog", Float) = 0
        _Cutoff("Cutoff", Float) = 0
        _Night("Night", Float) = 0
        _Cull("Cull", Float) = 2
        _Src("Source blend", Float) = 1
        _Dst("Destination blend", Float) = 0
        _Depth("Depth write", Float) = 1
        _Test("Depth test", Float) = 4
    }
    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" }
        Pass
        {
            Tags { "LightMode"="UniversalForward" }
            Cull [_Cull]
            Blend [_Src] [_Dst]
            ZWrite [_Depth]
            ZTest [_Test]
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile_fog
            #pragma multi_compile_instancing
            #pragma multi_compile_local _ BRIDGE_EFFECT BRIDGE_NIGHT BRIDGE_WINDOWS BRIDGE_WINDOW_SPILL BRIDGE_HALO
            #pragma multi_compile_local _ BRIDGE_TREE_NEAR BRIDGE_TREE_MIDDLE BRIDGE_TREE_FAR
            #pragma instancing_options forcemaxcount:128
            #pragma multi_compile _ _ADDITIONAL_LIGHTS
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            TEXTURE2D(_BaseMap); SAMPLER(sampler_BaseMap);
            TEXTURE2D(_EffectMap); SAMPLER(sampler_EffectMap);
            CBUFFER_START(UnityPerMaterial)
                half4 _BaseColor, _EmissionColor;
                float4 _Uv, _UvTurn;
                float4 _EffectValues;
                float4 _MirrorRight, _MirrorUp, _MirrorAway;
                half _Vertex, _Lit, _Cutoff, _UseFog, _Effect, _Night;
            CBUFFER_END
            UNITY_INSTANCING_BUFFER_START(Tints)
                UNITY_DEFINE_INSTANCED_PROP(float4, _InstanceTint)
            UNITY_INSTANCING_BUFFER_END(Tints)

            #if defined(BRIDGE_TREE_MIDDLE) || defined(BRIDGE_TREE_FAR)
                #define BRIDGE_TREE_CARD
            #endif
            #if defined(BRIDGE_TREE_CARD) || defined(BRIDGE_TREE_NEAR)
                #define BRIDGE_TREE
            #endif

            struct Input
            {
                float3 position : POSITION;
                float3 normal : NORMAL;
                float2 uv : TEXCOORD0;
                half4 color : COLOR;
                float3 detail : TEXCOORD3;
                #if defined(BRIDGE_WINDOWS) || defined(BRIDGE_WINDOW_SPILL)
                    float3 pane : TEXCOORD4;
                #endif
                #ifdef BRIDGE_WINDOWS
                    float2 way : TEXCOORD5;
                    float3 look : TEXCOORD6;
                #endif
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };
            struct Varyings
            {
                float4 position : SV_POSITION;
                float3 world : TEXCOORD0;
                half3 normal : TEXCOORD1;
                float2 uv : TEXCOORD2;
                half4 color : COLOR;
                half fog : TEXCOORD3;
                #ifdef BRIDGE_EFFECT
                    float3 local : TEXCOORD4;
                    float4 smoke : TEXCOORD5;
                #endif
                #ifdef BRIDGE_NIGHT
                    half3 night : TEXCOORD4;
                #endif
                UNITY_VERTEX_INPUT_INSTANCE_ID
                #ifdef BRIDGE_TREE
                    float treeDistance : TEXCOORD6;
                #endif
                #if defined(BRIDGE_WINDOWS) || defined(BRIDGE_WINDOW_SPILL)
                    float2 spot : TEXCOORD7;
                    float3 pane : TEXCOORD8;
                #endif
                #ifdef BRIDGE_WINDOWS
                    float3 look : TEXCOORD9;
                    float3 ray : TEXCOORD10;
                #endif
                UNITY_VERTEX_OUTPUT_STEREO
            };

            #ifdef BRIDGE_NIGHT
            // All the light that falls on a place at night: NIGHT_LIGHT in web/src/areas/campground/night.ts, in the same
            // places as there. Z points the other way in Unity.
            float4 _NightValues[22];
            TEXTURE2D(_NightLamps); SAMPLER(sampler_NightLamps);
            TEXTURE2D(_NightSides); SAMPLER(sampler_NightSides);
            float _NightFlipped;

            half Headlights(float3 place)
            {
                float4 lamp = _NightValues[16];
                float3 aim = _NightValues[17].xyz;
                if (lamp.w <= 0) return 0;
                float3 off = place - lamp.xyz;
                float ahead = dot(off.xz, aim.xy);
                if (ahead < 0 || ahead > 82) return 0;
                float aside = dot(off.xz, float2(-aim.y, aim.x));
                float spread = .78 + ahead * .02;
                float2 angle = abs(float2(aside - spread, aside + spread)) / (ahead + .9);
                float2 shoulders = 1 - smoothstep(.06, .43, angle);
                float2 hotspots = 1 - smoothstep(.01, .17, angle);
                float up = (off.y - ahead * aim.z) / (ahead + 1);
                float cutoff = 1 - smoothstep(.004, .032, up - clamp(aside * .002, 0, .008));
                float reach = smoothstep(.5, 4, ahead) * (1 - smoothstep(48, 82, ahead)) / (1 + ahead * ahead * .0008);
                return lamp.w * cutoff * smoothstep(-.48, -.085, up) * reach * dot(shoulders * .29 + hotspots * .37, 1);
            }

            half3 NightLight(float3 world, float3 normal)
            {
                float4x4 camp = transpose(float4x4(_NightValues[18], _NightValues[19], _NightValues[20], _NightValues[21]));
                float3 place = mul(camp, float4(world.xy, -world.z, 1)).xyz;
                float3 eye = mul(camp, float4(_WorldSpaceCameraPos.xy, -_WorldSpaceCameraPos.z, 1)).xyz;
                float3 facing = normalize(mul((float3x3)camp, float3(normal.xy, -normal.z)));
                facing *= dot(facing, eye - place) < 0 ? -1 : 1;
                half3 light = _NightValues[0].rgb;
                float2 spot = (place.xz + facing.xz * .3 - _NightValues[1].xy) * _NightValues[1].zw;
                if (place.y < 8 && all(spot > 0) && all(spot < 1))
                {
                    if (_NightFlipped > .5) spot.y = 1 - spot.y;
                    half3 lamp = SAMPLE_TEXTURE2D_LOD(_NightLamps, sampler_NightLamps, spot, 0).rgb;
                    float2 side = SAMPLE_TEXTURE2D_LOD(_NightSides, sampler_NightSides, spot, 0).rg * 2 - 1;
                    float turned = lerp(.75, max(.06, dot(facing, normalize(float3(side.x, .55, side.y)))) * 1.5, min(1, length(side)));
                    light += lamp * lamp * 1.4 * turned * smoothstep(8, 2.6, place.y);
                }
                float4 beam = _NightValues[14];
                int lamps = beam.w > 0 ? 1 : 0;
                int count = (int)_NightValues[0].w;
                for (int i = 0; i < count && lamps < 2; i++)
                {
                    float4 glow = _NightValues[2 + i];
                    float3 to = glow.xyz - place;
                    float far = dot(to, to);
                    float fade = 1 - far * glow.w * glow.w;
                    float4 room = _NightValues[10 + i];
                    bool inside = room.x >= room.z || (place.x >= room.x && place.z >= room.y && place.x <= room.z && place.z <= room.w &&
                        place.y >= .116 && place.y <= 2.453);
                    if (fade <= 0 || !inside) continue;
                    light += _NightValues[6 + i].rgb * fade * fade / (.35 + far) *
                        max(0, dot(facing, to) * rsqrt(max(far, .001)) * .8 + .2);
                    lamps++;
                }
                if (beam.w > 0)
                {
                    float3 away = place - beam.xyz;
                    float far = max(length(away), .001);
                    float aimed = smoothstep(.905, .975, dot(away / far, _NightValues[15].xyz));
                    light += half3(1, .94, .8) * beam.w * aimed * smoothstep(19, 6, far) / (1 + far * far * .07) * max(.15, -dot(facing, away / far));
                }
                return light + half3(1, .78, .51) * Headlights(place);
            }
            #endif

            Varyings Vert(Input v)
            {
                Varyings o = (Varyings)0;
                UNITY_SETUP_INSTANCE_ID(v);
                UNITY_TRANSFER_INSTANCE_ID(v, o);
                UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(o);
                #ifdef BRIDGE_TREE
                    float3 foot = TransformObjectToWorld(float3(0, 0, 0));
                    float3 offset = GetCameraPositionWS() - foot;
                    o.treeDistance = length(offset.xz);
                #endif
                #ifdef BRIDGE_TREE_CARD
                    float2 toEye = float2(dot(offset, TransformObjectToWorldDir(float3(1, 0, 0))),
                                          dot(offset, TransformObjectToWorldDir(float3(0, 0, 1))));
                    toEye *= rsqrt(max(dot(toEye, toEye), 0.000001));
                    float cell = UNITY_ACCESS_INSTANCED_PROP(Tints, _InstanceTint).a;
                    float column = fmod(cell, 8);
                    #ifdef BRIDGE_TREE_MIDDLE
                        if (column >= 4)
                            toEye = float2(.34 * toEye.x + .94 * toEye.y, .34 * toEye.y - .94 * toEye.x) * .85;
                    #endif
                    v.position.xz = v.position.x * float2(-toEye.y, toEye.x);
                    v.uv = (float2(fmod(column, 4), floor(cell / 8)) + v.uv) / float2(4, 2);
                #endif
                #ifdef BRIDGE_TREE_NEAR
                    // Leaf tips carry their sway in gloss. Bark has zero weight.
                    float phase = (v.position.x + foot.x) * .35 - (v.position.z + foot.z) * .27;
                    float moved = v.detail.x * _EffectValues.x * .6;
                    float seconds = _Time.y;
                    v.position.x += moved * (sin(seconds * .9 + phase) * .6 + sin(seconds * 2.3 + phase * 3.1) * .25);
                    v.position.y += moved * sin(seconds * 1.6 + phase * 2.3) * .3;
                #endif
                o.world = TransformObjectToWorld(v.position);
                o.position = TransformWorldToHClip(o.world);
                o.normal = TransformObjectToWorldNormal(v.normal);
                o.fog = ComputeFogFactor(o.position.z);
                float2 p = v.uv - _UvTurn.zw;
                o.uv = float2(dot(p, float2(_UvTurn.x, _UvTurn.y)),
                              dot(p, float2(-_UvTurn.y, _UvTurn.x))) * _Uv.xy + _Uv.zw + _UvTurn.zw;
                o.color = lerp(1, v.color, _Vertex);
                #ifdef BRIDGE_TREE_NEAR
                    o.color.rgb *= .74 + .5 * max(0, dot(o.normal, float3(.421, .721, -.551)));
                #endif
                #if defined(BRIDGE_WINDOWS) || defined(BRIDGE_WINDOW_SPILL)
                    o.spot = v.detail.xy;
                    o.pane = v.pane;
                #endif
                #ifdef BRIDGE_WINDOWS
                    o.look = v.look;
                    float3 ray = o.world - GetCameraPositionWS();
                    o.ray = float3(dot(ray.xz, float2(v.way.x, -v.way.y)), ray.y,
                                   dot(ray.xz, float2(v.way.y, v.way.x)));
                #endif
                #ifdef BRIDGE_HALO
                    float3 seen = TransformWorldToView(o.world);
                    float wide = v.detail.z;
                    float maxWide = 256 * abs(seen.z) / (_ScaledScreenParams.y * UNITY_MATRIX_P[1][1]);
                    o.position = mul(UNITY_MATRIX_P, float4(seen.xy + v.detail.xy * min(wide, maxWide), seen.z, 1));
                    float4 front = mul(UNITY_MATRIX_P, float4(seen.xy, seen.z + min(.35, wide * .6), 1));
                    o.position.z = front.z / max(front.w, .0001) * o.position.w;
                    o.uv = v.detail.xy;
                #endif
                #ifdef BRIDGE_NIGHT
                    // Leaves lie in many layers over each other. For them the light is worked out at their corners.
                    o.night = _Night < 0 ? NightLight(o.world, o.normal) : 0;
                #endif
                #ifdef BRIDGE_EFFECT
                    o.local = v.position;
                    float4 emitter = UNITY_ACCESS_INSTANCED_PROP(Tints, _InstanceTint);
                    if (_Effect == 3 || _Effect == 7) o.position = float4(v.position.xy, UNITY_NEAR_CLIP_VALUE, 1);
                    if (_Effect == 6)
                    {
                        float sn, cs;
                        sincos(_EffectValues.w, sn, cs);
                        float3 facing = float3(v.normal.x * cs - v.normal.z * sn, v.normal.y,
                            v.normal.z * cs + v.normal.x * sn);
                        float3 ray = reflect(normalize(o.world - GetCameraPositionWS()), TransformObjectToWorldNormal(facing));
                        float far = max(dot(ray, _MirrorAway.xyz), 0.05);
                        o.uv = 0.5 + 0.5 * float2(dot(ray, _MirrorRight.xyz) / far * 0.4 + _EffectValues.z,
                            dot(ray, _MirrorUp.xyz) / far) / float2(_MirrorRight.w, _MirrorUp.w);
                    }
                    if (_Effect == 4)
                    {
                        float2 direction = GetCameraPositionWS().xz - o.world.xz;
                        o.world.xz += direction * rsqrt(max(dot(direction, direction), 0.0001)) * emitter.w;
                        o.position = TransformWorldToHClip(o.world);
                    }
                    if (_Effect == 5)
                    {
                        float size = emitter.y;
                        float turn = emitter.x * 0.19 + v.uv.x;
                        float age = frac(turn);
                        float seed = v.uv.x * 40 + floor(turn) * 7.3;
                        float3 center = TransformObjectToWorld(float3(0,0,0));
                        center += float3(0.09 * sin(seed), 0, -0.09 * cos(seed * 1.7)) * size;
                        center.y += (0.15 + 2.9 * age - 0.5 * age * age) * (0.6 + 0.5 * size);
                        center.x += emitter.w * age * age * 2.6 + 0.13 * sin(seed * 2 + age * 5) * age;
                        center.z -= 0.16 * cos(seed * 3 + age * 4) * age;
                        float wide = (0.13 + 0.62 * age) * (0.55 + 0.6 * size);
                        float sn, cs;
                        sincos(seed + age * 0.9, sn, cs);
                        float3 seen = TransformWorldToView(center);
                        seen.xy += wide * mul(float2x2(cs, -sn, sn, cs), v.position.xy);
                        o.position = mul(UNITY_MATRIX_P, float4(seen, 1));
                        o.smoke = float4(v.position.xy * 0.13 + seed * float2(0.37, 0.61), age,
                            emitter.z * smoothstep(0, 0.14, age) * pow(1 - age, 1.35));
                    }
                #endif
                return o;
            }
            #ifdef BRIDGE_EFFECT
            half4 DrawEffect(Varyings i)
            {
                float2 p = i.local.xy;
                if (_Effect == 1)
                {
                    float d = length(p);
                    float disc = 1 - smoothstep(5.48, 5.6, d);
                    half3 moon = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, 0.5 + p / 11.312).rgb;
                    moon = pow(moon, 1.15) * half3(3, 2.35, 1.35);
                    float edge = 1 - smoothstep(22.4, 64, d);
                    float away = max(0, d - 5.6);
                    float halo = (0.5 * exp(-away * 0.5) + 0.16 * exp(-away * 0.1)) * edge;
                    float t = _EffectValues.x;
                    float a = SAMPLE_TEXTURE2D(_EffectMap, sampler_EffectMap, p * float2(0.0062, -0.0105) + t * float2(-0.004, -0.0004)).r;
                    float b = SAMPLE_TEXTURE2D(_EffectMap, sampler_EffectMap, p * float2(0.0145, -0.023) + float2(-t * 0.0066, 0.63)).r;
                    float thick = smoothstep(0.44, 0.8, a * 0.68 + b * 0.32) * edge;
                    float through = (0.95 * exp(-d * 0.13) + 0.1) * (1 - 0.72 * thick);
                    half3 cloud = half3(0.012, 0.016, 0.03) + half3(0.62, 0.5, 0.32) * through * through
                        + half3(0.1, 0.1, 0.11) * through;
                    return half4(lerp(moon * disc + half3(1, 0.8, 0.46) * halo * (1 - disc), cloud, thick * 0.82),
                        lerp(disc, 1, thick * 0.82));
                }
                if (_Effect == 2)
                {
                    float3 ray = normalize(float3(i.local.xy, -i.local.z));
                    float a = atan2(-ray.x, ray.z);
                    float pitch = atan2(ray.y, length(ray.xz));
                    float side = abs(a);
                    float perspective = lerp(max(0.71, cos(a)), 1, smoothstep(0.62, 1.25, side));
                    float row = _EffectValues.z - 820 * tan(clamp(pitch, -1.15, 1.15)) / perspective;
                    bool lake = _EffectValues.w < 400;
                    float x = lake ? clamp(a, -0.686, 0.686) :
                        sign(a) * lerp(min(side, 0.678), clamp(0.71 - abs(side - 0.71), -0.66, 0.678), smoothstep(0.69, 0.84, side));
                    float y = 1 - clamp(row, 1, lake ? 390 : 444) / _EffectValues.w;
                    half3 front = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, float2(clamp(0.5 + 820 * tan(x) / 1344, 0.004, 0.996), y)).rgb;
                    if (!lake)
                    {
                        float back = 0.26 + 0.112 * sin(a * 3) + 0.05 * cos((3.141593 - side) * 2.2);
                        front = lerp(front, SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, float2(back, y)).rgb, smoothstep(1.17, 2.08, side));
                    }
                    half3 overhead = SAMPLE_TEXTURE2D(_EffectMap, sampler_EffectMap, float2(a / 6.283185 + 0.5, 1 - clamp(pitch / 1.570796, 0.002, 0.998))).rgb;
                    float join = lake ? max(smoothstep(0.60, 0.75, side), 1 - smoothstep(6, 68 + 22 * sin(a * 6.2) + 13 * cos(a * 12.1), row)) :
                        max(smoothstep(0.57, 0.94, side) * smoothstep(0.07, 0.44, pitch), 1 - smoothstep(4, 86 + 27 * cos(a * 2.3), row));
                    half3 sky = lerp(front, overhead, join);
                    return half4(lake ? lerp(sky, half3(0.008, 0.014, 0.025), _EffectValues.y * 0.73) :
                        lerp(sky, half3(0.82, 0.45, 0.2), _EffectValues.x * pow(saturate(dot(ray, normalize(float3(0, 0.1, 1)))), 4)), 1);
                }
                if (_Effect == 3) return half4(_EffectValues.yyy, _EffectValues.x);
                if (_Effect == 7)
                {
                    float gap = lerp(1.18, -0.16, _EffectValues.x) - 0.12 * i.local.x * i.local.x;
                    half covered = smoothstep(-0.04, 0.10, abs(i.local.y + 0.1 * _EffectValues.x) - gap);
                    return half4(0.045, 0.021, 0.013, covered);
                }
                if (_Effect == 6)
                {
                    half3 behind = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, clamp(i.uv, 0.002, 0.998)).rgb;
                    return half4(lerp(half3(0.36, 0.39, 0.41), behind, _EffectValues.x)
                        * half3(0.86, 0.89, 0.92) * _EffectValues.y, 1);
                }
                if (_Effect == 4)
                {
                    float4 fire = UNITY_ACCESS_INSTANCED_PROP(Tints, _InstanceTint);
                    float2 uv = i.uv;
                    float a = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, uv * float2(0.21, 0.13) - fire.x * float2(0.02, 0.21)).b;
                    float b = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, uv * float2(0.43, 0.22) + float2(0.31, -fire.x * 0.34)).g;
                    float edge = abs(uv.x - 0.5 + (a - 0.5) * 0.7 * uv.y) * 2;
                    float body = (1 - uv.y) * 1.25 - edge * 1.25 + (a + b - 1) * 1.5 * (0.35 + uv.y);
                    float heat = smoothstep(0.05, 0.75, body) * smoothstep(0, 0.07, uv.y) * fire.z;
                    return half4(half3(1, 0.16 + 0.46 * heat, 0.01 + 0.22 * heat * heat) * heat * 1.1, 1);
                }
                float soft = saturate(1 - dot(p, p));
                float cloud = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, i.smoke.xy).r;
                float thick = soft * smoothstep(0.18, 0.75, cloud * 0.75 + soft * 0.3) * i.smoke.w;
                half3 smoke = _EffectValues.x > 0.5 ?
                    lerp(half3(0.20, 0.085, 0.03), half3(0.03, 0.032, 0.042), smoothstep(0.02, 0.42, i.smoke.z)) :
                    lerp(half3(0.30, 0.28, 0.26), half3(0.52, 0.54, 0.56), i.smoke.z);
                return half4(smoke, thick * 0.7);
            }
            #endif
            #include "BridgeWindows.hlsl"

            half4 Frag(Varyings i, FRONT_FACE_TYPE face : FRONT_FACE_SEMANTIC) : SV_Target
            {
                UNITY_SETUP_INSTANCE_ID(i);
                UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(i);
                #ifdef BRIDGE_EFFECT
                    return DrawEffect(i);
                #endif
                #ifdef BRIDGE_WINDOWS
                    return DrawWindow(i);
                #endif
                #ifdef BRIDGE_WINDOW_SPILL
                    float away = length(max(abs(i.spot) - i.pane.xy, 0)) / .55;
                    float edge = saturate(1 - away);
                    return half4(half3(1, .62, .28) * (away > 0 ? .26 : .05) *
                                 i.pane.z * edge * edge * edge * (i.spot.y < 0 ? 1 : .8), 1);
                #endif
                #ifdef BRIDGE_HALO
                    float radius = length(i.uv);
                    clip(1 - radius);
                    float edge = saturate(1 - radius);
                    float bright = step(0, _EffectValues.w);
                    float glow = edge * edge * edge * (1 - .3 * bright) + bright * (1 - smoothstep(.06, .2, radius));
                    return half4(_EffectValues.rgb * glow * abs(_EffectValues.w), 1);
                #endif
                #ifdef BRIDGE_TREE
                    float threshold = frac(dot(floor(i.position.xy), float2(.7548777, .5698403)));
                    #ifdef BRIDGE_TREE_NEAR
                        if (threshold < smoothstep(16, 18, i.treeDistance)) discard;
                    #elif defined(BRIDGE_TREE_MIDDLE)
                        if (threshold >= smoothstep(16, 18, i.treeDistance) ||
                            threshold < smoothstep(58, 60, i.treeDistance)) discard;
                    #else
                        if (threshold >= smoothstep(58, 60, i.treeDistance)) discard;
                    #endif
                #endif
                half4 c = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, i.uv) * _BaseColor * i.color;
                #ifdef UNITY_INSTANCING_ENABLED
                    #ifdef BRIDGE_TREE_CARD
                        c.rgb *= UNITY_ACCESS_INSTANCED_PROP(Tints, _InstanceTint).rgb;
                    #else
                        c *= UNITY_ACCESS_INSTANCED_PROP(Tints, _InstanceTint);
                    #endif
                #endif
                clip(c.a - _Cutoff);
                if (_Lit > 0)
                {
                    half3 n = normalize(i.normal) * IS_FRONT_VFACE(face, 1.0, -1.0);
                    Light sun = GetMainLight();
                    half3 light = max(0, SampleSH(n)) + sun.color * saturate(dot(n, sun.direction));
                    #ifdef _ADDITIONAL_LIGHTS
                        for (uint index = 0; index < GetAdditionalLightsCount(); index++)
                        {
                            Light lamp = GetAdditionalLight(index, i.world);
                            light += lamp.color * lamp.distanceAttenuation * saturate(dot(n, lamp.direction));
                        }
                    #endif
                    c.rgb *= light;
                }
                #ifdef BRIDGE_NIGHT
                    c.rgb *= (_Night < 0 ? i.night : NightLight(i.world, i.normal)) + abs(_Night) - 1;
                #endif
                c.rgb += _EmissionColor.rgb;
                if (_UseFog > 0) c.rgb = MixFog(c.rgb, i.fog);
                return c;
            }
            ENDHLSL
        }
    }
}

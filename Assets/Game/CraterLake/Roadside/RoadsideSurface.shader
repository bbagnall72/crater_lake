Shader "Crater Lake/Roadside"
{
    Properties
    {
        _BaseMap("Albedo", 2D) = "white" {}
        _BaseColor("Tint", Color) = (1,1,1,1)
        _Uv("UV transform", Vector) = (1,1,0,0)
        _UvTurn("UV rotation", Vector) = (1,0,0,0)
        _InstanceTint("Instance tint", Vector) = (1,1,1,1)
        _Vertex("Vertex tint", Float) = 0
        _Cutoff("Cutout", Float) = 0
        _Mode("Finish", Float) = 0
        _GroundDetail("Ground stones and straw", 2D) = "gray" {}
        _Foundation("Foundation shading", Float) = 0
        _Detail("Normal XY, roughness", 2D) = "gray" {}
        _Tin("Tin", 2D) = "white" {}
        _TinDetail("Tin normal XY, roughness", 2D) = "gray" {}
        _Fallback("Blender indirect", 2D) = "white" {}
        _Reflection("Roadside reflections", Cube) = "" {}
        _Cull("Cull", Float) = 2
        _Test("Depth test", Float) = 4
        _Depth("Write depth", Float) = 1
        _Src("Source blend", Float) = 1
        _Dst("Destination blend", Float) = 0
        _AlphaToMask("Smooth cutout edges", Float) = 0
    }

    SubShader
    {
        Tags { "RenderPipeline"="UniversalPipeline" "RenderType"="Opaque" }
        Cull [_Cull]

        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

        CBUFFER_START(UnityPerMaterial)
        float4 _BaseColor, _Uv, _UvTurn;
        float _Vertex, _Cutoff, _Mode, _Cull, _Depth, _Src, _Dst, _Foundation, _RoadsideIsHeld, _AlphaToMask;
        CBUFFER_END

        // The large surfaces get separate forward programs. The common passes still read _Mode.
        #if defined(_ROADSIDE_ROAD)
            #define ROADSIDE_MODE 2
        #elif defined(_ROADSIDE_PLANTS)
            #define ROADSIDE_MODE 3
        #elif defined(_ROADSIDE_TRUCK)
            #define ROADSIDE_MODE 4
        #elif defined(_ROADSIDE_SKY)
            #define ROADSIDE_MODE 7
        #elif defined(_ROADSIDE_SHELL)
            #define ROADSIDE_MODE 9
        #elif defined(_ROADSIDE_ROOM)
            #define ROADSIDE_MODE 10
        #else
            #define ROADSIDE_MODE _Mode
        #endif

        TEXTURE2D(_BaseMap); SAMPLER(sampler_BaseMap);
        TEXTURE2D(_GroundDetail); SAMPLER(sampler_GroundDetail);
        TEXTURE2D(_Detail); SAMPLER(sampler_Detail);
        TEXTURE2D(_Tin); SAMPLER(sampler_Tin);
        TEXTURE2D(_TinDetail); SAMPLER(sampler_TinDetail);
        TEXTURE2D(_Fallback); SAMPLER(sampler_Fallback);
        TEXTURECUBE(_Reflection); SAMPLER(sampler_Reflection);

        float4 _RoadsideBeamPosition, _RoadsideBeamDirection;
        float4 _RoadsideSun;
        float _RoadsideWind, _RoadsideBeamRange, _RoadsideGeneratorOn;
        float _RoadsideNoWind, _RoadsideNoReflections, _RoadsideHeldNormals, _RoadsideBakedShadows, _RoadsideShadowedBeam;

        half Beam(float3 ray, float distanceToLamp)
        {
            // The partition at x = 13.04 has a single opening into the workshop.
            float fromPartition = _RoadsideBeamPosition.x - 13.04;
            if (fromPartition * (fromPartition + ray.x) < 0)
            {
                float2 crossing = _RoadsideBeamPosition.yz - fromPartition / ray.x * ray.yz;
                if (crossing.x < .30 || crossing.x > 2.35 || crossing.y < 8.20 || crossing.y > 9.20)
                    return 0;
            }
            float aim = dot(ray / max(distanceToLamp, .001), _RoadsideBeamDirection.xyz);
            float core = lerp(_RoadsideBeamDirection.w, 1, .66);
            half cone = smoothstep(_RoadsideBeamDirection.w, core, aim);
            return cone * (1 - smoothstep(_RoadsideBeamRange * .65, _RoadsideBeamRange, distanceToLamp));
        }

        struct Vertex
        {
            float4 positionOS : POSITION;
            float3 normalOS : NORMAL;
            float2 uv : TEXCOORD0;
            float2 chart : TEXCOORD1;
            half4 tint : COLOR;
            UNITY_VERTEX_INPUT_INSTANCE_ID
        };

        float Tip(float2 uv) { return saturate(1 - frac(uv.y * 2)); }

        float3 MovePlant(float3 p, float2 uv)
        {
            if (ROADSIDE_MODE != 3 || _RoadsideNoWind > .5) return p;
            float tip = Tip(uv);
            float sway = sin(dot(p.xz, float2(.81, -.47)) + _Time.y * 2.1);
            float ripple = sin(dot(p.xz, float2(.22, 1.21)) + _Time.y * 3.3);
            p.xz += float2(.105, -.046) * tip * tip * (.46 + .54 * _RoadsideWind) * (sway + .32 * ripple);
            return p;
        }

        // Sunlight in the dusty air behind a window: a slanted box, q.x along it and q.yz across from -1 to 1.
        // _UvTurn is the middle of the opening and _Uv the way to the other end.
        half Ray(float3 q)
        {
            half2 side = 1 - smoothstep(.35, 1, abs(q.yz));
            return side.x * side.y * smoothstep(0, .07, q.x) * (1 - smoothstep(.45, 1, q.x));
        }

        float2 MapUV(float2 uv)
        {
            float2 p = uv - _UvTurn.zw;
            return float2(dot(p, float2(_UvTurn.x, _UvTurn.y)), dot(p, float2(-_UvTurn.y, _UvTurn.x)))
                * _Uv.xy + _Uv.zw + _UvTurn.zw;
        }

        half4 Albedo(float2 uv, half4 tint)
        {
            half4 base;
            if (ROADSIDE_MODE == 9 && uv.x > 9) base = SAMPLE_TEXTURE2D(_Tin, sampler_Tin, uv - float2(10, 0));
            else base = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, MapUV(uv)) * _BaseColor;
            #if defined(_ROADSIDE_CUTOUT)
            if (_AlphaToMask > .5)
            {
                // The edge covers a part of the samples of a pixel, so that it is as smooth as any other edge.
                base.a = saturate((base.a - _Cutoff) / max(fwidth(base.a), .0001) + .5);
                clip(base.a - .01);
            }
            else if (_Cutoff > 0) clip(base.a - _Cutoff);
            return base * half4(lerp(half3(1, 1, 1), tint.rgb, _Vertex), _AlphaToMask > .5 ? 1 : lerp(1, tint.a, _Vertex));
            #else
            return base * lerp(half4(1, 1, 1, 1), tint, _Vertex);
            #endif
        }

        half3 Perturb(half3 n, float3 world, float2 uv, half2 xy)
        {
            float3 dp = ddx(world), dq = ddy(world);
            float2 du = ddx(uv), dv = ddy(uv);
            float3 left = cross(dq, n), right = cross(n, dp);
            float3 tangent = left * du.x + right * dv.x;
            float3 bitangent = left * du.y + right * dv.y;
            float scale = rsqrt(max(1e-8, max(dot(tangent, tangent), dot(bitangent, bitangent))));
            return normalize(n + scale * (xy.x * tangent + xy.y * bitangent));
        }

        half3 Direct(Light light, half3 colour, half3 n, half3 v, half rough, half metal, half plant)
        {
            half nl = saturate(dot(n, light.direction));
            half back = saturate(-dot(n, light.direction)) * plant;
            half3 h = SafeNormalize(light.direction + v);
            half specular = pow(saturate(dot(n, h)), lerp(90, 5, rough));
            half3 f0 = lerp(half3(.031, .031, .031), colour, metal);
            return (colour * ((nl + back * .68) * (1 - .5 * metal)) + f0 * specular * nl)
                * light.color * (light.distanceAttenuation * light.shadowAttenuation);
        }

        half3 Film(half3 colour)
        {
            return saturate(colour / (1 + .28 * colour));
        }

        half3 Haze(half3 colour, float3 world)
        {
            half haze = 1 - exp2(-max(0, distance(world, _WorldSpaceCameraPos) - 21) * .009);
            return lerp(colour, half3(.61, .59, .50), haze * .65);
        }
        ENDHLSL

        Pass
        {
            Name "Roadside forward"
            Tags { "LightMode"="UniversalForward" }
            ZTest [_Test]
            ZWrite [_Depth]
            Blend [_Src] [_Dst]
            AlphaToMask [_AlphaToMask]

            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile_instancing
            #pragma multi_compile_local _ _ROADSIDE_ROAD _ROADSIDE_PLANTS _ROADSIDE_TRUCK _ROADSIDE_SKY _ROADSIDE_SHELL _ROADSIDE_ROOM
            #pragma multi_compile_local_fragment _ _ROADSIDE_CUTOUT
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile _ _ADDITIONAL_LIGHTS
            #pragma multi_compile_fragment _ _ADDITIONAL_LIGHT_SHADOWS
            #pragma multi_compile_fragment _ _LIGHT_COOKIES
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #pragma multi_compile _ LIGHTMAP_ON
            #pragma multi_compile _ LIGHTMAP_SHADOW_MIXING
            #pragma multi_compile _ SHADOWS_SHADOWMASK

            UNITY_INSTANCING_BUFFER_START(Tints)
                UNITY_DEFINE_INSTANCED_PROP(float4, _InstanceTint)
            UNITY_INSTANCING_BUFFER_END(Tints)

            struct Pixel
            {
                float4 clipPos : SV_POSITION;
                float3 world : TEXCOORD0;
                half3 normal : TEXCOORD1;
                float2 uv : TEXCOORD2;
                float4 lightUV : TEXCOORD3;
                half4 tint : COLOR;
                #if defined(_MAIN_LIGHT_SHADOWS) && !defined(_ROADSIDE_SKY)
                    float3 shadow : TEXCOORD4;
                #endif
                UNITY_VERTEX_INPUT_INSTANCE_ID
                UNITY_VERTEX_OUTPUT_STEREO
            };

            Pixel Vert(Vertex i)
            {
                Pixel o = (Pixel)0;
                UNITY_SETUP_INSTANCE_ID(i);
                UNITY_TRANSFER_INSTANCE_ID(i, o);
                UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(o);
                if (ROADSIDE_MODE == 20 || ROADSIDE_MODE == 24)
                {
                    // Specks of dust. Each floats on its own way through the room and is seen only where there is light.
                    float3 q = i.positionOS.xyz;
                    float seed = i.chart.x * 6.2832, time = _Time.y;
                    float3 drift = float3(sin(time * .21 + seed * 3), sin(time * .17 + seed * 5), sin(time * .13 + seed * 7));
                    half light;
                    if (ROADSIDE_MODE == 24)
                    {
                        q.x = frac(q.x + time * (.003 + .006 * i.chart.x));
                        q.yz += drift.yz * .16;
                        o.world = _UvTurn.xyz + q.x * _Uv.xyz + float3(0, q.yz * i.tint.rg);
                        light = Ray(q);
                    }
                    else
                    {
                        // A cloud that goes along with the flashlight while each speck stays where it is.
                        const float size = 3.2;
                        float3 middle = _RoadsideBeamPosition.xyz + _RoadsideBeamDirection.xyz * 1.6;
                        o.world = middle + (frac(q + drift * .02 - middle / size) - .5) * size;
                        float3 ray = o.world - _RoadsideBeamPosition.xyz;
                        light = saturate(_RoadsideBeamPosition.w) * Beam(ray, length(ray));
                    }
                    float far = distance(o.world, _WorldSpaceCameraPos);
                    float radius = max(i.chart.y, far * .0008); // never smaller than a pixel, or it would flicker
                    light *= (.45 + .55 * sin(time * (.5 + i.chart.x) + seed * 9)) * smoothstep(.15, .4, far) * i.chart.y / radius;
                    o.world += (UNITY_MATRIX_V[0].xyz * i.uv.x + UNITY_MATRIX_V[1].xyz * i.uv.y) * radius;
                    o.clipPos = TransformWorldToHClip(o.world);
                    o.normal = half3(saturate(light), 0, 0);
                    o.uv = i.uv;
                    return o;
                }
                o.world = MovePlant(TransformObjectToWorld(i.positionOS.xyz), i.uv);
                o.clipPos = TransformWorldToHClip(o.world);
                #if defined(_ROADSIDE_SKY)
                    // Let the filled opaque depth buffer reject the sky before its fragment runs.
                    o.clipPos.z = o.clipPos.w * UNITY_RAW_FAR_CLIP_VALUE;
                #elif defined(_MAIN_LIGHT_SHADOWS)
                    // The single directional cascade is an affine world-to-shadow transform.
                    if (ROADSIDE_MODE != 12) o.shadow = TransformWorldToShadowCoord(o.world).xyz;
                #endif
                o.normal = TransformObjectToWorldNormal(i.normalOS);
                o.uv = i.uv;
                o.lightUV = float4(i.chart * unity_LightmapST.xy + unity_LightmapST.zw, i.chart);
                o.tint = i.tint;
                return o;
            }

            half SunShadow(float4 coord, float3 world, half4 mask)
            {
                half4 parameters = GetMainLightShadowParams();
                half baked = 1, realtime = 1, fade = 1;
                #if defined(CALCULATE_BAKED_SHADOWS)
                    baked = BakedShadow(mask, _MainLightOcclusionProbes, parameters);
                #endif
                #if defined(MAIN_LIGHT_CALCULATE_SHADOWS)
                    fade = GetMainLightShadowFade(world);
                    UNITY_BRANCH if (fade < 1)
                        realtime = MainLightRealtimeShadow(coord, parameters, GetMainLightShadowSamplingData());
                #endif
                return MixRealtimeAndBakedShadows(realtime, baked, fade);
            }

            half4 Frag(Pixel i, FRONT_FACE_TYPE face : FRONT_FACE_SEMANTIC) : SV_Target
            {
                UNITY_SETUP_INSTANCE_ID(i);
                UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(i);
                if (ROADSIDE_MODE == 7)
                {
                    float3 direction = -normalize(GetWorldSpaceViewDir(i.world));
                    float2 skyUV = float2(atan2(direction.x, direction.z) * (.5 / PI) + .5,
                        1 - acos(clamp(direction.y, -1, 1)) / PI);
                    half3 sky = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, skyUV).rgb;
                    half sun = pow(saturate(dot(direction, _RoadsideSun.xyz)), 240);
                    return half4(saturate(sky + half3(.38, .29, .16) * sun), 1);
                }

                half4 base = Albedo(i.uv, i.tint);
                #ifdef UNITY_INSTANCING_ENABLED
                    base *= UNITY_ACCESS_INSTANCED_PROP(Tints, _InstanceTint);
                #endif
                if (ROADSIDE_MODE == 8) return half4(Haze(base.rgb, i.world), base.a);
                if (ROADSIDE_MODE == 11) return half4(base.rgb * half3(1, .96, .9), base.a * .66);
                if (ROADSIDE_MODE == 20 || ROADSIDE_MODE == 24)
                {
                    half disc = saturate(1 - dot(i.uv, i.uv));
                    return half4(1, .93, .78, disc * i.normal.x);
                }
                if (ROADSIDE_MODE == 12)
                {
                    float3 q = float3(i.uv, i.lightUV.z);
                    float3 away = i.world - _WorldSpaceCameraPos;
                    float far = length(away);
                    float3 d = away / max(far, .001);
                    float3 dq;
                    dq.x = d.x / _Uv.x;
                    dq.yz = (d.yz - dq.x * _Uv.yz) / i.tint.rg;
                    dq = abs(dq) < 1e-4 ? 1e-4 : dq;
                    // From here to where the line of sight leaves the box.
                    float3 ends = ((dq > 0 ? float3(1, 1, 1) : float3(0, -1, -1)) - q) / dq;
                    float through = max(0, min(ends.x, min(ends.y, ends.z)));
                    half sum = 0;
                    for (int k = 0; k < 6; k++)
                    {
                        float3 at = q + dq * (through * (k + .5) / 6);
                        half cloud = .78 + .22 * sin(at.x * 9 - _Time.y * .11 + 2.3 * sin(at.y * 2.1 + _Time.y * .07) + at.z * 1.7);
                        sum += Ray(at) * cloud;
                    }
                    // Dust shines most toward the sun. It fades for eyes that come into the light themselves.
                    half toward = pow(saturate(-dot(d, normalize(_Uv.xyz))), 3);
                    float3 eyeAt = abs((q - dq * far) * float3(2, 1, 1) - float3(1, 0, 0));
                    half outside = smoothstep(1, 1.6, max(eyeAt.x, max(eyeAt.y, eyeAt.z)));
                    half thick = 1 - exp(-sum / 6 * through * (1.0 + 1.3 * toward));
                    return half4(1, .87, .64, thick * outside * i.tint.b);
                }
                if (ROADSIDE_MODE == 14) return half4(Film(base.rgb * (1 + base.a)), base.a);

                half3 v = SafeNormalize(GetWorldSpaceViewDir(i.world));
                half3 n = SafeNormalize(i.normal) * IS_FRONT_VFACE(face, 1, -1);
                if (ROADSIDE_MODE == 22)
                {
                    if (_RoadsideNoReflections > .5) return half4(.06, .065, .068, 1);
                    return half4(SAMPLE_TEXTURECUBE_LOD(_Reflection, sampler_Reflection, reflect(-v, n), 0).rgb * half3(.86, .89, .92), 1);
                }
                bool detailNormals = _RoadsideHeldNormals < .5 || _RoadsideIsHeld > .5;
                half rough = .78, metal = 0;
                half plant = 0, paint = 0, chrome = 0;
                bool indoor = i.world.x > 8.58 && i.world.x < 15.82
                    && i.world.z > 4.61 && i.world.z < 10.23 && i.world.y < 2.83;
                half foundation = 1;
                if (ROADSIDE_MODE == 2)
                {
                    // The bridge reflects Z. Use the same planar coordinates and data as the browser.
                    float2 place = i.world.xz * float2(1, -1);
                    float2 fineUV = place * .52;
                    float2 gritUV = float2(place.y - place.x * .4, place.x + place.y * .4) * 1.37;
                    half3 fine = SAMPLE_TEXTURE2D(_GroundDetail, sampler_GroundDetail, fineUV).rgb;
                    half grit = SAMPLE_TEXTURE2D(_GroundDetail, sampler_GroundDetail, gritUV).r;
                    half3 broad = SAMPLE_TEXTURE2D(_GroundDetail, sampler_GroundDetail, place.yx * .147 + .37).rgb;
                    half most = max(base.r, max(base.g, base.b));
                    half least = min(base.r, min(base.g, base.b));
                    half strong = (most - least) / (most + .001);
                    half bare = 1 - smoothstep(.6, .72, strong);
                    half loose = 1 - smoothstep(.38, .52, strong);
                    half straw = (fine.g + broad.g - 1) * 1.1;
                    half stones = (grit - .5) * .75 + (fine.r - .5) * lerp(.45, 2.1, loose);
                    base.rgb *= 1 + lerp(straw, stones, bare) + (broad.b - .5) * .1;
                    if (detailNormals)
                    {
                        half3 textureNormal = SAMPLE_TEXTURE2D(_Detail, sampler_Detail, fineUV).rgb;
                        n = Perturb(n, i.world, fineUV, (textureNormal.rg * 2 - 1) * lerp(.24, 1.25, bare * loose));
                        rough = textureNormal.b;
                    }
                    UNITY_BRANCH if (_Foundation > 0)
                    {
                        float2 edge = max(abs(place - float2(12.2, -6.45)) - float2(3.6, 3.75), 0);
                        foundation = lerp(1, lerp(.26, 1, smoothstep(0, .58, dot(edge, edge))), _Foundation);
                    }
                }
                if (ROADSIDE_MODE == 1 || ROADSIDE_MODE == 9 || ROADSIDE_MODE == 10)
                {
                    bool tin = ROADSIDE_MODE == 9 && i.uv.x > 9;
                    float2 detailUV = tin ? i.uv - float2(10, 0) : MapUV(i.uv);
                    half3 detail = tin ? SAMPLE_TEXTURE2D(_TinDetail, sampler_TinDetail, detailUV).rgb
                        : SAMPLE_TEXTURE2D(_Detail, sampler_Detail, detailUV).rgb;
                    if (detailNormals) n = Perturb(n, i.world, detailUV, (detail.rg * 2 - 1) * .71);
                    rough = detail.b;
                    metal = tin ? saturate((.68 - rough) * 2.1) : 0;
                }
                if (ROADSIDE_MODE == 3)
                {
                    half tip = Tip(i.uv);
                    half3 blade = SafeNormalize(cross(ddx(i.world), ddy(i.world)));
                    blade *= dot(blade, v) < 0 ? -1 : 1;
                    n = SafeNormalize(blade + half3(0, .65, 0));
                    base.rgb *= lerp(half3(.64, .61, .53), half3(1.12, 1.06, .91), tip);
                    plant = .48 + tip * .52;
                }
                if (ROADSIDE_MODE == 4 || ROADSIDE_MODE == 23)
                {
                    half brightness = max(base.r, max(base.g, base.b));
                    paint = ROADSIDE_MODE == 4 ? smoothstep(.035, .16, base.r - max(base.g, base.b)) : 0;
                    chrome = ROADSIDE_MODE == 23 ? 1 : smoothstep(.075, .39, brightness) * (1 - paint);
                    rough = lerp(lerp(.86, .38, paint), .17, chrome);
                    metal = chrome;
                    base.rgb *= lerp(half3(1, 1, 1), half3(1.3, .91, 1.34), paint);
                }
                if (ROADSIDE_MODE == 5) { rough = .32; metal = .32; }
                if (ROADSIDE_MODE == 21)
                {
                    rough = .68;
                    half grit = frac(sin(dot(floor(i.uv * 123), float2(33.15, 89.01))) * 4795.3);
                    base.a *= .4 + grit * .6 + saturate(1 - i.uv.y) * .36;
                }
                if (ROADSIDE_MODE == 6) { rough = .52; plant = .16; }
                half4 mask = SAMPLE_SHADOWMASK(i.lightUV.xy);
                #ifdef LIGHTMAP_ON
                    bool bakedShadows = _RoadsideBakedShadows > .5;
                #else
                    bool bakedShadows = _RoadsideBakedShadows > .5 && (ROADSIDE_MODE == 9 || ROADSIDE_MODE == 10);
                #endif
                Light sun = GetMainLight();
                half3 sunlight = 0;
                UNITY_BRANCH if (sun.distanceAttenuation > 0 && (plant > 0 || dot(n, sun.direction) > 0))
                {
                    UNITY_BRANCH if (bakedShadows)
                    {
                        #if defined(LIGHTMAP_ON) && defined(SHADOWS_SHADOWMASK)
                            sun.shadowAttenuation = BakedShadow(mask, _MainLightOcclusionProbes);
                        #else
                            if (indoor) sun.shadowAttenuation = 0;
                        #endif
                    }
                    else
                    {
                        #if defined(_MAIN_LIGHT_SHADOWS) && !defined(_ROADSIDE_SKY)
                            float4 coord = float4(i.shadow, 0);
                        #else
                            float4 coord = TransformWorldToShadowCoord(i.world);
                        #endif
                        sun.shadowAttenuation = SunShadow(coord, i.world, mask);
                        #if defined(_LIGHT_COOKIES)
                            sun.color *= SampleMainLightCookie(i.world);
                        #endif
                    }
                    UNITY_BRANCH if (sun.shadowAttenuation > 0)
                        sunlight = Direct(sun, base.rgb, n, v, rough, metal, plant);
                }
                // The realtime sun reaches the room through modeled openings. Beyond its short
                // shadow distance the room still has a bounded indirect term.
                half3 ambient = lerp(half3(.23, .19, .14), half3(.45, .51, .57), saturate(n.y * .5 + .5));
                #ifdef LIGHTMAP_ON
                    ambient = SAMPLE_GI(i.lightUV.xy, half3(0,0,0), n);
                #else
                    if (ROADSIDE_MODE == 9)
                    {
                        half3 bake = SAMPLE_TEXTURE2D(_Fallback, sampler_Fallback, i.lightUV.zw).rgb;
                        ambient = bake * bake * .48 + .25;
                    }
                    else if (indoor)
                    {
                        half3 probe = max(0, SampleSH(n));
                        ambient = clamp(probe, half3(.10, .081, .062), half3(.31, .24, .17));
                    }
                    else if (ROADSIDE_MODE == 6 || ROADSIDE_MODE == 1 || ROADSIDE_MODE == 4)
                        ambient = lerp(ambient, min(1, max(0, SampleSH(n))), .38);
                #endif
                if (ROADSIDE_MODE == 10)
                {
                    // Keep portal bounce even where Unity's lightmap has an unlit texel.
                    half3 bake = SAMPLE_TEXTURE2D(_Fallback, sampler_Fallback, i.lightUV.zw).rgb;
                    half3 bounce = bake * bake * 1.55 + half3(.115, .105, .093);
                    #ifdef LIGHTMAP_ON
                        ambient = max(ambient, bounce);
                    #else
                        ambient = bounce;
                    #endif
                }
                half3 colour = base.rgb * ambient + sunlight;
                if (indoor) colour *= lerp(.3, 1, _RoadsideGeneratorOn);
                colour += base.rgb * paint * half3(.22, .18, .24);
                #ifdef _ADDITIONAL_LIGHTS
                uint lightCount = GetAdditionalLightsCount();
                LIGHT_LOOP_BEGIN(lightCount)
                    int index = GetPerObjectLightIndex(lightIndex);
                    Light light = GetAdditionalPerObjectLight(index, i.world);
                    // Large surfaces can overlap a lamp's bounds even for pixels outside its cone or range.
                    UNITY_BRANCH if (light.distanceAttenuation > 0 && (plant > 0 || dot(n, light.direction) > 0))
                    {
                        #if USE_STRUCTURED_BUFFER_FOR_LIGHT_DATA
                            half4 channels = _AdditionalLightsBuffer[index].occlusionProbeChannels;
                        #else
                            half4 channels = _AdditionalLightsOcclusionProbes[index];
                        #endif
                        light.shadowAttenuation = AdditionalLightShadow(index, i.world, light.direction, mask, channels);
                        #if defined(_LIGHT_COOKIES)
                            light.color *= SampleAdditionalLightCookie(index, i.world);
                        #endif
                        UNITY_BRANCH if (light.shadowAttenuation > 0)
                            colour += Direct(light, base.rgb, n, v, rough, metal, plant);
                    }
                LIGHT_LOOP_END
                #endif
                if (indoor && _RoadsideBeamPosition.w > 0 && _RoadsideShadowedBeam < .5)
                {
                    float3 ray = i.world - _RoadsideBeamPosition.xyz;
                    float range = length(ray);
                    half spot = Beam(ray, range) * _RoadsideBeamPosition.w / (1 + .38 * range * range);
                    half incidence = saturate(dot(n, -ray / max(.001, range)));
                    colour += base.rgb * half3(1, .77, .48) * spot * (2.4 + 6.8 * incidence);
                }
                if (_RoadsideNoReflections < .5 && (ROADSIDE_MODE == 4 || ROADSIDE_MODE == 23 || ROADSIDE_MODE == 5 || ROADSIDE_MODE == 21 || (ROADSIDE_MODE == 9 && metal > .1)))
                {
                    half3 reflected = SAMPLE_TEXTURECUBE_LOD(_Reflection, sampler_Reflection, reflect(-v, n), rough * 5).rgb;
                    half fresnel = .055 + .50 * pow(1 - saturate(dot(n, v)), 4);
                    fresnel += paint * .075;
                    colour = lerp(colour, colour * .25, chrome);
                    colour += reflected * (fresnel * (1 - rough) * .7 + chrome * .70);
                    if (ROADSIDE_MODE == 5) base.a = saturate(base.a + fresnel * .35);
                }
                return half4(Haze(Film(colour * foundation), i.world), base.a);
            }
            ENDHLSL
        }

        Pass
        {
            Name "Roadside shadow"
            Tags { "LightMode"="ShadowCaster" }
            ColorMask 0
            ZWrite On
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex ShadowVert
            #pragma fragment ShadowFrag
            #pragma multi_compile_instancing
            #pragma multi_compile_local_fragment _ _ROADSIDE_CUTOUT
            #pragma multi_compile_vertex _ _CASTING_PUNCTUAL_LIGHT_SHADOW
            float3 _LightDirection, _LightPosition;
            struct ShadowPixel
            {
                float4 clipPos : SV_POSITION;
                float2 uv : TEXCOORD0;
            };
            ShadowPixel ShadowVert(Vertex i)
            {
                UNITY_SETUP_INSTANCE_ID(i);
                float3 p = MovePlant(TransformObjectToWorld(i.positionOS.xyz), i.uv);
                float3 n = TransformObjectToWorldNormal(i.normalOS);
                #if _CASTING_PUNCTUAL_LIGHT_SHADOW
                    float3 light = normalize(_LightPosition - p);
                #else
                    float3 light = _LightDirection;
                #endif
                ShadowPixel o;
                o.clipPos = ApplyShadowClamping(TransformWorldToHClip(ApplyShadowBias(p, n, light)));
                o.uv = i.uv;
                return o;
            }
            half4 ShadowFrag(ShadowPixel i) : SV_Target
            {
                #if defined(_ROADSIDE_CUTOUT)
                    if (_Cutoff > 0) clip(SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, MapUV(i.uv)).a - _Cutoff);
                #endif
                return 0;
            }
            ENDHLSL
        }

        Pass
        {
            Name "Roadside lightmapper"
            Tags { "LightMode"="Meta" }
            Cull Off
            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex MetaVert
            #pragma fragment MetaFrag
            #pragma multi_compile_local_fragment _ _ROADSIDE_CUTOUT
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/MetaInput.hlsl"
            struct MetaPixel
            {
                float4 clipPos : SV_POSITION;
                float2 uv : TEXCOORD0;
                half4 tint : COLOR;
            };
            MetaPixel MetaVert(Vertex i)
            {
                MetaPixel o;
                o.clipPos = MetaVertexPosition(i.positionOS, i.chart, i.chart, unity_LightmapST, unity_DynamicLightmapST);
                o.uv = i.uv;
                o.tint = i.tint;
                return o;
            }
            half4 MetaFrag(MetaPixel i) : SV_Target
            {
                MetaInput meta = (MetaInput)0;
                meta.Albedo = Albedo(i.uv, i.tint).rgb * .88;
                return MetaFragment(meta);
            }
            ENDHLSL
        }
    }
}

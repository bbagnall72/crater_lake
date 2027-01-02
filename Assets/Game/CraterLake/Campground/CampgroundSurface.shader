Shader "Crater Lake/Campground"
{
    Properties
    {
        _BaseMap("Bridge picture", 2D) = "white" {}
        _Relief("Ground slopes", 2D) = "gray" {}
        _BaseColor("Tint", Color) = (1, 1, 1, 1)
        _Uv("Picture scale and offset", Vector) = (1, 1, 0, 0)
        _UvTurn("Picture rotation and centre", Vector) = (1, 0, 0, 0)
        _Vertex("Use vertex colour", Float) = 0
        _Cull("Cull", Float) = 2
        _Depth("Write depth", Float) = 1
        _Src("Source blend", Float) = 1
        _Dst("Destination blend", Float) = 0
    }

    SubShader
    {
        Tags { "RenderPipeline" = "UniversalPipeline" }
        Pass
        {
            Tags { "LightMode" = "UniversalForward" }
            Cull [_Cull]
            ZWrite [_Depth]
            Blend [_Src] [_Dst]

            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile_fog
            #pragma shader_feature_local _ _CAMPGROUND_LAKE
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            TEXTURE2D(_BaseMap); SAMPLER(sampler_BaseMap);
            TEXTURE2D(_Relief); SAMPLER(sampler_Relief);
            TEXTURE2D(_NightLamps); SAMPLER(sampler_NightLamps);
            TEXTURE2D(_NightSides); SAMPLER(sampler_NightSides);
            float4 _NightValues[22];
            float _NightFlipped;
            static const float3 Moon = float3(.421, .721, .551);

            CBUFFER_START(UnityPerMaterial)
                float4 _Uv, _UvTurn;
                half4 _BaseColor;
                half _Vertex;
            CBUFFER_END

            struct Input
            {
                float3 position : POSITION;
                float3 normal : NORMAL;
                float2 uv : TEXCOORD0;
                float detail : TEXCOORD3;
                half4 color : COLOR;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            struct Varyings
            {
                float4 position : SV_POSITION;
                float3 place : TEXCOORD0;
                float3 view : TEXCOORD1;
                #if defined(_CAMPGROUND_LAKE)
                    float shore : TEXCOORD2;
                #else
                    float3 normal : TEXCOORD2;
                    float2 uv : TEXCOORD3;
                    half fog : TEXCOORD4;
                    half3 color : COLOR;
                #endif
                UNITY_VERTEX_OUTPUT_STEREO
            };

            Varyings Vert(Input v)
            {
                Varyings o = (Varyings)0;
                UNITY_SETUP_INSTANCE_ID(v);
                UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(o);
                float3 world = TransformObjectToWorld(v.position);
                float3 eye = GetCameraPositionWS() - world;
                float4x4 camp = transpose(float4x4(_NightValues[18], _NightValues[19], _NightValues[20], _NightValues[21]));
                o.position = TransformWorldToHClip(world);
                o.place = mul(camp, float4(world.xy, -world.z, 1)).xyz;
                o.view = mul((float3x3)camp, float3(eye.xy, -eye.z));
                #if defined(_CAMPGROUND_LAKE)
                    o.shore = v.detail;
                #else
                    float3 normal = TransformObjectToWorldNormal(v.normal);
                    o.normal = mul((float3x3)camp, float3(normal.xy, -normal.z));
                    float2 uv = v.uv - _UvTurn.zw;
                    o.uv = float2(dot(uv, _UvTurn.xy), dot(uv, float2(-_UvTurn.y, _UvTurn.x))) * _Uv.xy + _Uv.zw + _UvTurn.zw;
                    o.color = lerp(1, v.color.rgb, _Vertex);
                    o.fog = ComputeFogFactor(o.position.z);
                #endif
                return o;
            }

            // The bridge supplies the same baked lamp map to the ground, water and nearby props.
            half3 Lamps(float3 place, float3 normal)
            {
                float2 uv = (place.xz + normal.xz * .3 - _NightValues[1].xy) * _NightValues[1].zw;
                if (place.y >= 8 || any(uv <= 0) || any(uv >= 1)) return 0;
                if (_NightFlipped > .5) uv.y = 1 - uv.y;
                half3 lamp = SAMPLE_TEXTURE2D_LOD(_NightLamps, sampler_NightLamps, uv, 0).rgb;
                float2 side = SAMPLE_TEXTURE2D_LOD(_NightSides, sampler_NightSides, uv, 0).rg * 2 - 1;
                float turned = lerp(.75, max(.06, dot(normal, normalize(float3(side.x, .55, side.y)))) * 1.5, saturate(length(side)));
                return lamp * lamp * 1.4 * turned * (1 - smoothstep(2.6, 8, place.y));
            }

            half Headlights(float3 place)
            {
                float4 lamp = _NightValues[16];
                if (lamp.w <= 0) return 0;
                float3 aim = _NightValues[17].xyz;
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
                return lamp.w * cutoff * smoothstep(-.48, -.085, up) * reach * dot(shoulders * .29 + hotspots * .37, float2(1, 1));
            }

            half3 MovingLights(float3 place, float3 normal)
            {
                half3 light = 0;
                float4 beam = _NightValues[14];
                int used = beam.w > 0 ? 1 : 0;
                int count = (int)_NightValues[0].w;
                [loop] for (int j = 0; j < count && used < 2; j++)
                {
                    float4 glow = _NightValues[2 + j];
                    float3 to = glow.xyz - place;
                    float distanceSquared = dot(to, to);
                    float fade = 1 - distanceSquared * glow.w * glow.w;
                    float4 room = _NightValues[10 + j];
                    bool inside = room.x >= room.z || (all(place.xz >= room.xy) && all(place.xz <= room.zw) &&
                        place.y >= .116 && place.y <= 2.453);
                    if (fade <= 0 || !inside) continue;
                    light += _NightValues[6 + j].rgb * fade * fade / (.35 + distanceSquared) *
                        max(0, dot(normal, to) * rsqrt(max(distanceSquared, .001)) * .8 + .2);
                    used++;
                }
                if (beam.w > 0)
                {
                    float3 away = place - beam.xyz;
                    float distanceToBeam = max(length(away), .001);
                    float3 direction = away / distanceToBeam;
                    float aimed = smoothstep(.905, .975, dot(direction, _NightValues[15].xyz));
                    light += half3(1, .94, .8) * beam.w * aimed * (1 - smoothstep(6, 19, distanceToBeam)) /
                        (1 + distanceToBeam * distanceToBeam * .07) * max(.15, -dot(normal, direction));
                }
                return light + half3(1, .78, .51) * Headlights(place);
            }

            half3 RollHighlights(half3 colour)
            {
                half peak = max(colour.r, max(colour.g, colour.b));
                return colour / (1 + max(0, peak - .65));
            }

            half4 Frag(Varyings i) : SV_Target
            {
                UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(i);
                float distanceToEye = max(length(i.view), .001);
                float3 view = i.view / distanceToEye;
                #if defined(_CAMPGROUND_LAKE)
                    float2 at = i.place.xz;
                    float time = _Time.y;
                    half3 a = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, at * float2(.14, .24) + time * float2(.017, .029)).rgb;
                    half3 b = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, at.yx * float2(.072, .043) + time * float2(-.011, .008)).rgb;
                    float chop = a.b * .58 + b.b * .42 - .5;
                    float3 normal = normalize(float3((a.r + b.g - 1) * .24, 1, (a.g + b.r - 1) * .24));
                    float fresnel = 1 - saturate(dot(normal, view));
                    float fresnel2 = fresnel * fresnel;
                    float reflected = .04 + .92 * fresnel2 * fresnel2 * fresnel;
                    half3 deep = lerp(half3(.033, .028, .021), half3(.003, .010, .025), smoothstep(.2, 7, i.shore));
                    half3 colour = lerp(deep, half3(.018, .035, .068), reflected) * (1 + chop * .65);

                    // Rough crests spread the moon reflection along its azimuth at grazing angles.
                    float specular = pow(saturate(dot(reflect(-view, normal), Moon)), 64);
                    float off = abs(dot(view.xz, float2(.795, -.607)) + (b.g - .5) * .15);
                    float path = (1 - smoothstep(.02, .17, off)) * step(0, -dot(view.xz, Moon.xz));
                    float crest = smoothstep(.52, .69, a.r * .65 + b.b * .35);
                    float reach = smoothstep(2, 10, distanceToEye) * (1 - smoothstep(85, 175, distanceToEye));
                    colour += half3(.31, .46, .69) * (specular * .48 + crest * path * path * reach * .7);
                    // Keep the far shore's four pier lights legible between the darker waves.
                    float2 eye = at + i.view.xz;
                    float4 east = float4(-96, -80, -64, -48) - eye.x;
                    float4 north = float4(164, 164, 165, 170) - eye.y;
                    float4 miss = abs(east * view.z - north * view.x + (b.r - .5) * 12);
                    float piers = dot(saturate(1 - miss * .42), float4(1, 1, 1, 1));
                    colour += half3(.46, .19, .042) * piers * crest * smoothstep(6, 29, distanceToEye) * step(view.z, 0);
                    if (i.shore < 8)
                        colour += (Lamps(i.place, normal) + MovingLights(i.place, normal)) * (.10 + crest * .09);

                    float swash = .23 + .23 * sin(time * 1.2 + dot(at, float2(.35, .22)));
                    float edge = i.shore + swash + (a.g - .5) * .45;
                    float foam = (1 - smoothstep(.035, .14, abs(edge - .12))) * smoothstep(.38, .64, b.r);
                    float next = abs(frac(i.shore * .42 - time * .13 + a.b * .33) - .5);
                    foam += (1 - smoothstep(.025, .10, next)) * step(.24, i.shore) * (1 - smoothstep(.8, 3.2, i.shore)) * .25;
                    colour = lerp(colour, half3(.11, .16, .23), saturate(foam));
                    half alpha = smoothstep(0, .10, edge) * saturate(.5 + i.shore * .17 + reflected * .55 + foam);
                    return half4(RollHighlights(colour), alpha);
                #else
                    half3 albedo = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, i.uv).rgb * _BaseColor.rgb * i.color;
                    float2 at = i.place.xz;
                    half4 fine = SAMPLE_TEXTURE2D(_Relief, sampler_Relief, at * 1.38);
                    half4 scatter = SAMPLE_TEXTURE2D(_Relief, sampler_Relief, float2(dot(at, float2(.64, -.77)), dot(at, float2(.77, .64))) * .57 + .37);
                    half brightest = max(albedo.r, max(albedo.g, albedo.b)) + .001;
                    half grass = smoothstep(0, .14, (albedo.g - albedo.r) / brightest);
                    half litter = max(grass, smoothstep(.34, .60, (albedo.r - albedo.b) / brightest));
                    float2 slopes = lerp(fine.rg, fine.ba, litter) - .5;
                    float2 second = lerp(scatter.rg, scatter.ba, litter) - .5;
                    slopes += float2(dot(second, float2(.64, .77)), dot(second, float2(-.77, .64))) * .65;
                    float3 normal = normalize(i.normal + float3(slopes.x, 0, slopes.y) *
                        (1 - smoothstep(9, 45, distanceToEye)) * 1.55);
                    half3 moon = _NightValues[0].rgb * (.71 + .40 * saturate(dot(normal, Moon)));
                    half3 colour = albedo * (moon + Lamps(i.place, normal) + MovingLights(i.place, normal));
                    return half4(MixFog(RollHighlights(colour), i.fog), 1);
                #endif
            }
            ENDHLSL
        }
    }
}

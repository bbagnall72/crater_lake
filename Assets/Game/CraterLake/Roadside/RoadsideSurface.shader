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
        float _Vertex, _Cutoff, _Mode, _Cull, _Depth, _Src, _Dst;
        CBUFFER_END
        TEXTURE2D(_BaseMap); SAMPLER(sampler_BaseMap);
        TEXTURE2D(_Detail); SAMPLER(sampler_Detail);
        TEXTURE2D(_Tin); SAMPLER(sampler_Tin);
        TEXTURE2D(_TinDetail); SAMPLER(sampler_TinDetail);
        TEXTURE2D(_Fallback); SAMPLER(sampler_Fallback);
        TEXTURECUBE(_Reflection); SAMPLER(sampler_Reflection);

        float4 _RoadsideBeamPosition, _RoadsideBeamDirection;
        float4 _RoadsideSun;
        float _RoadsideWind;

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
            if (_Mode != 3) return p;
            float tip = Tip(uv);
            float sway = sin(dot(p.xz, float2(.81, -.47)) + _Time.y * 2.1);
            float ripple = sin(dot(p.xz, float2(.22, 1.21)) + _Time.y * 3.3);
            p.xz += float2(.105, -.046) * tip * tip * (.46 + .54 * _RoadsideWind) * (sway + .32 * ripple);
            return p;
        }

        float2 MapUV(float2 uv)
        {
            float2 p = uv - _UvTurn.zw;
            return float2(dot(p, float2(_UvTurn.x, _UvTurn.y)), dot(p, float2(-_UvTurn.y, _UvTurn.x)))
                * _Uv.xy + _Uv.zw + _UvTurn.zw;
        }

        half4 Albedo(float2 uv, half4 tint)
        {
            half4 base = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, MapUV(uv)) * _BaseColor;
            if (_Mode == 9 && uv.x > 9) base = SAMPLE_TEXTURE2D(_Tin, sampler_Tin, uv - float2(10, 0));
            if (_Cutoff > 0) clip(base.a - _Cutoff);
            return base * lerp(1, tint, _Vertex);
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
            return lerp(colour, half3(.66, .65, .58), haze * .74);
        }
        ENDHLSL

        Pass
        {
            Name "Roadside forward"
            Tags { "LightMode"="UniversalForward" }
            ZTest [_Test]
            ZWrite [_Depth]
            Blend [_Src] [_Dst]

            HLSLPROGRAM
            #pragma target 3.5
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile_instancing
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
                UNITY_VERTEX_INPUT_INSTANCE_ID
                UNITY_VERTEX_OUTPUT_STEREO
            };

            Pixel Vert(Vertex i)
            {
                Pixel o = (Pixel)0;
                UNITY_SETUP_INSTANCE_ID(i);
                UNITY_TRANSFER_INSTANCE_ID(i, o);
                UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(o);
                o.world = MovePlant(TransformObjectToWorld(i.positionOS.xyz), i.uv);
                o.clipPos = TransformWorldToHClip(o.world);
                o.normal = TransformObjectToWorldNormal(i.normalOS);
                o.uv = i.uv;
                o.lightUV = float4(i.chart * unity_LightmapST.xy + unity_LightmapST.zw, i.chart);
                o.tint = i.tint;
                return o;
            }

            half4 Frag(Pixel i, FRONT_FACE_TYPE face : FRONT_FACE_SEMANTIC) : SV_Target
            {
                UNITY_SETUP_INSTANCE_ID(i);
                UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(i);
                half3 v = SafeNormalize(GetWorldSpaceViewDir(i.world));
                if (_Mode == 7)
                {
                    float3 direction = -v;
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
                if (_Mode == 8) return half4(Haze(base.rgb, i.world), base.a);
                if (_Mode == 11) return half4(base.rgb * half3(1, .96, .9), base.a * .66);
                if (_Mode == 12 || _Mode == 20)
                {
                    float2 uv = i.uv;
                    half edge = smoothstep(0, .27, uv.x) * (1 - smoothstep(.73, 1, uv.x));
                    half lengthFade = smoothstep(0, .12, uv.y) * (1 - smoothstep(.33, 1, uv.y));
                    float2 motes = uv * float2(8, 33) - float2(_Time.y * .22, _Time.y * .45);
                    half seed = frac(sin(dot(floor(motes), float2(13.27, 51.71))) * 4375.19);
                    half fleck = (1 - smoothstep(.04, .14, length(frac(motes) - float2(seed, .56))));
                    float3 ray = i.world - _RoadsideBeamPosition.xyz;
                    half torch = _RoadsideBeamPosition.w * smoothstep(.91, .993, dot(SafeNormalize(ray), _RoadsideBeamDirection.xyz));
                    torch *= 1 - smoothstep(2, 5, length(ray));
                    half nearFade = smoothstep(.25, .85, distance(i.world, _WorldSpaceCameraPos));
                    half floorFade = smoothstep(.3, .62, i.world.y);
                    return half4(lerp(half3(.84, .63, .38), half3(.99, .91, .72), torch),
                        base.a * edge * lengthFade * nearFade * floorFade * (_Mode == 20 ? torch * fleck * .32 : .11 + fleck * .27));
                }
                if (_Mode == 14) return half4(Film(base.rgb * (1 + base.a)), base.a);

                half3 n = SafeNormalize(i.normal) * IS_FRONT_VFACE(face, 1, -1);
                half rough = .78, metal = 0;
                half plant = 0;
                bool indoor = i.world.x > 8.70 && i.world.x < 15.73
                    && i.world.z > 4.73 && i.world.z < 10.08 && i.world.y < 2.75;
                if (_Mode == 1 || _Mode == 2 || _Mode == 9 || _Mode == 10)
                {
                    bool tin = _Mode == 9 && i.uv.x > 9;
                    float2 detailUV = _Mode == 2 ? i.world.xz * 1.82 : tin ? i.uv - float2(10, 0) : MapUV(i.uv);
                    half3 detail = tin ? SAMPLE_TEXTURE2D(_TinDetail, sampler_TinDetail, detailUV).rgb
                        : SAMPLE_TEXTURE2D(_Detail, sampler_Detail, detailUV).rgb;
                    half bump = _Mode == 2 ? .57 : .71;
                    n = Perturb(n, i.world, detailUV, (detail.rg * 2 - 1) * bump);
                    rough = detail.b;
                    metal = tin ? saturate((.68 - rough) * 2.1) : 0;
                    if (_Mode == 2)
                    {
                        float lane = i.world.x + 2.4 - .04 * sin(i.world.z * .19);
                        half road = (1 - smoothstep(2.85, 3.65, abs(lane))) * smoothstep(.62, .91, n.y);
                        n = SafeNormalize(n + half3(sin((lane + .13) * 4.15) * road * .12, 0, 0));
                    }
                }
                if (_Mode == 3)
                {
                    half tip = Tip(i.uv);
                    half3 blade = SafeNormalize(cross(ddx(i.world), ddy(i.world)));
                    blade *= dot(blade, v) < 0 ? -1 : 1;
                    n = SafeNormalize(blade + half3(0, .65, 0));
                    base.rgb *= lerp(half3(.64, .61, .53), half3(1.12, 1.06, .91), tip);
                    plant = .48 + tip * .52;
                }
                if (_Mode == 4)
                {
                    half brightness = max(base.r, max(base.g, base.b));
                    half red = smoothstep(.035, .16, base.r - max(base.g, base.b));
                    half chrome = smoothstep(.075, .39, brightness) * (1 - red);
                    rough = lerp(.86, .24, max(red, chrome));
                    metal = chrome * .82;
                    base.rgb *= lerp(1, .88, red);
                }
                if (_Mode == 5) { rough = .32; metal = .32; }
                if (_Mode == 21)
                {
                    rough = .68;
                    half grit = frac(sin(dot(floor(i.uv * 123), float2(33.15, 89.01))) * 4795.3);
                    base.a *= .4 + grit * .6 + saturate(1 - i.uv.y) * .36;
                }
                if (_Mode == 6) { rough = .52; plant = .16; }
                half4 mask = SAMPLE_SHADOWMASK(i.lightUV.xy);
                Light sun = GetMainLight(TransformWorldToShadowCoord(i.world), i.world, mask);
                // The realtime sun reaches the room through modeled openings. Beyond its short
                // shadow distance the room still has a bounded indirect term.
                half3 ambient = lerp(half3(.23, .19, .14), half3(.45, .51, .57), saturate(n.y * .5 + .5));
                #ifdef LIGHTMAP_ON
                    ambient = SAMPLE_GI(i.lightUV.xy, half3(0,0,0), n);
                #else
                    if (_Mode == 9 || _Mode == 10)
                    {
                        half3 bake = SAMPLE_TEXTURE2D(_Fallback, sampler_Fallback, i.lightUV.zw).rgb;
                        ambient = bake * bake * (_Mode == 10 ? 1.55 : .48) + (_Mode == 10 ? .075 : .25);
                    }
                    else if (indoor)
                    {
                        half3 probe = max(0, SampleSH(n));
                        ambient = clamp(probe, half3(.10, .081, .062), half3(.31, .24, .17));
                    }
                    else if (_Mode == 6 || _Mode == 1 || _Mode == 4)
                        ambient = lerp(ambient, min(1, max(0, SampleSH(n))), .38);
                #endif
                half3 colour = base.rgb * ambient;
                colour += Direct(sun, base.rgb, n, v, rough, metal, plant);
                #ifdef _ADDITIONAL_LIGHTS
                uint lightCount = GetAdditionalLightsCount();
                LIGHT_LOOP_BEGIN(lightCount)
                    Light light = GetAdditionalLight(lightIndex, i.world, mask);
                    colour += Direct(light, base.rgb, n, v, rough, metal, plant);
                LIGHT_LOOP_END
                #endif
                if (_Mode == 4 || _Mode == 5 || _Mode == 21 || (_Mode == 9 && metal > .1))
                {
                    half3 reflected = SAMPLE_TEXTURECUBE_LOD(_Reflection, sampler_Reflection, reflect(-v, n), rough * 5).rgb;
                    half fresnel = (_Mode == 4 ? .087 : .055) + .50 * pow(1 - saturate(dot(n, v)), 4);
                    colour += reflected * fresnel * (1 - rough) * lerp(.7, 1.35, metal);
                    if (_Mode == 5) base.a = saturate(base.a + fresnel * .35);
                }
                return half4(Haze(Film(colour), i.world), base.a);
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
                if (_Cutoff > 0) clip(SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, MapUV(i.uv)).a - _Cutoff);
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

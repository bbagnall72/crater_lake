Shader "Crater Lake/Surface"
{
    Properties
    {
        _BaseMap("Picture", 2D) = "white" {}
        _BaseColor("Colour", Color) = (1,1,1,1)
        [HDR] _EmissionColor("Emission", Color) = (0,0,0,0)
        _Uv("Texture scale and offset", Vector) = (1,1,0,0)
        _UvTurn("Texture rotation and centre", Vector) = (1,0,0,0)
        _InstanceTint("Instance tint", Vector) = (1,1,1,1)
        _Vertex("Vertex colours", Float) = 0
        _Lit("Lighting", Float) = 0
        _Cutoff("Cutoff", Float) = 0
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
            #pragma multi_compile_instancing
            #pragma instancing_options forcemaxcount:128
            #pragma multi_compile _ _ADDITIONAL_LIGHTS
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            TEXTURE2D(_BaseMap); SAMPLER(sampler_BaseMap);
            CBUFFER_START(UnityPerMaterial)
                half4 _BaseColor, _EmissionColor;
                float4 _Uv, _UvTurn;
                half _Vertex, _Lit, _Cutoff;
            CBUFFER_END
            UNITY_INSTANCING_BUFFER_START(Tints)
                UNITY_DEFINE_INSTANCED_PROP(float4, _InstanceTint)
            UNITY_INSTANCING_BUFFER_END(Tints)

            struct Input
            {
                float3 position : POSITION;
                float3 normal : NORMAL;
                float2 uv : TEXCOORD0;
                half4 color : COLOR;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };
            struct Varyings
            {
                float4 position : SV_POSITION;
                float3 world : TEXCOORD0;
                half3 normal : TEXCOORD1;
                float2 uv : TEXCOORD2;
                half4 color : COLOR;
                UNITY_VERTEX_INPUT_INSTANCE_ID
                UNITY_VERTEX_OUTPUT_STEREO
            };
            Varyings Vert(Input v)
            {
                Varyings o = (Varyings)0;
                UNITY_SETUP_INSTANCE_ID(v);
                UNITY_TRANSFER_INSTANCE_ID(v, o);
                UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(o);
                o.world = TransformObjectToWorld(v.position);
                o.position = TransformWorldToHClip(o.world);
                o.normal = TransformObjectToWorldNormal(v.normal);
                float2 p = v.uv - _UvTurn.zw;
                o.uv = float2(dot(p, float2(_UvTurn.x, _UvTurn.y)),
                              dot(p, float2(-_UvTurn.y, _UvTurn.x))) * _Uv.xy + _Uv.zw + _UvTurn.zw;
                o.color = lerp(1, v.color, _Vertex);
                return o;
            }
            half4 Frag(Varyings i, FRONT_FACE_TYPE face : FRONT_FACE_SEMANTIC) : SV_Target
            {
                UNITY_SETUP_INSTANCE_ID(i);
                UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(i);
                half4 c = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, i.uv) * _BaseColor * i.color;
                #ifdef UNITY_INSTANCING_ENABLED
                    c *= UNITY_ACCESS_INSTANCED_PROP(Tints, _InstanceTint);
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
                return half4(c.rgb + _EmissionColor.rgb, c.a);
            }
            ENDHLSL
        }
    }
}

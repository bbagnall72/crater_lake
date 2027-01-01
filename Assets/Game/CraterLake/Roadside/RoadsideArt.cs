using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace CraterLake
{
    public sealed class RoadsideArt : MonoBehaviour
    {
        internal enum Finish
        {
            Bridge, Wood, Road, Plants, Truck, Glass, Skin, Sky, Hills, Shell, Room,
            Steam, Shafts, Props, Bulb, TrimmedWood, Hide, BrowserLight, Flashlight, Lamp
        }

        // Bridge objects keep their geometry, transform and visibility unless their look is replaced here.
        private static readonly Dictionary<string, Finish> Looks = new()
        {
            ["shack_wood"] = Finish.TrimmedWood, // Blender exterior plus the original fittings, junk and poles
            ["shack_tin"] = Finish.Hide,       // Tin on the Blender exterior
            ["shack_inside"] = Finish.Hide,    // Blender room shell
            ["shack_sheet"] = Finish.Props,
            ["shack_door_wood"] = Finish.Wood,
            ["shack_pry_wood"] = Finish.Wood,
            ["shack_door_hardware"] = Finish.Props,
            ["shack_drawer_wood"] = Finish.Wood,
            ["shack_bench_wood"] = Finish.Props,
            ["shack_furniture"] = Finish.Wood,
            ["shack_furnishings"] = Finish.Props,
            ["shack_tools"] = Finish.Props,
            ["shack_workshop"] = Finish.Props,
            ["shack_meter_glass"] = Finish.Glass,
            ["roadside_ground_near"] = Finish.Road,
            ["roadside_ground_strip"] = Finish.Road,
            ["roadside_ground_far"] = Finish.Road,
            ["roadside_plant_cell"] = Finish.Plants,
            ["roadside_sky"] = Finish.Sky,
            ["roadside_hills"] = Finish.Hills,
            ["roadside_browser_air"] = Finish.Hide,
            ["roadside_browser_light"] = Finish.BrowserLight,
            ["roadside_flashlight"] = Finish.Flashlight,
            ["generator_light"] = Finish.Lamp,
            ["generator_bulb"] = Finish.Bulb,
            ["truck_finish"] = Finish.Truck,
            ["truck_cabin_finish"] = Finish.Props,
            ["steering"] = Finish.Props,
            ["truck_glass"] = Finish.Glass,
            ["player_hand"] = Finish.Skin,
            ["radiator_steam"] = Finish.Steam,
        };

        public static readonly Vector3 SunDirection = new Vector3(-.66f, .44f, -.61f).normalized;
        [SerializeField] private Shader shader;
        [SerializeField] private GameObject dressing;
        [SerializeField] private Texture2D woodDetail, gravelDetail, sky, cookie;
        [SerializeField] private Cubemap reflection;
        private Light flashlight;
        private bool active;

        public void Setup(Shader surface, GameObject root, Texture2D wood, Texture2D gravel,
            Texture2D skies, Texture2D beam, Cubemap site)
        {
            shader = surface;
            dressing = root;
            woodDetail = wood;
            gravelDetail = gravel;
            sky = skies;
            cookie = beam;
            reflection = site;
        }

        internal static Finish Find(string name) =>
            name != null && Looks.TryGetValue(name, out var finish) ? finish : Finish.Bridge;

        internal void Show(bool shown)
        {
            if (active == shown) return;
            active = shown;
            dressing.SetActive(shown);
        }

        internal Material Make(Finish finish)
        {
            var material = new Material(shader) { enableInstancing = true };
            var mode = finish == Finish.TrimmedWood ? Finish.Wood : finish;
            material.SetFloat("_Mode", (int)mode);
            material.SetTexture("_Reflection", reflection);
            if (mode == Finish.Wood) material.SetTexture("_Detail", woodDetail);
            if (mode == Finish.Road) material.SetTexture("_Detail", gravelDetail);
            if (mode == Finish.Sky) material.SetTexture("_BaseMap", sky);
            return material;
        }

        internal static void Copy(Finish finish, Material source, Material target, SurfaceData data)
        {
            target.SetColor("_BaseColor", source.GetColor("_BaseColor"));
            target.SetFloat("_Vertex", data.vertexColors ? 1 : 0);
            target.SetFloat("_Cull", data.side == 2 ? 0 : data.side == 1 ? 1 : 2);
            target.SetFloat("_Test", (float)(data.depthTest ? CompareFunction.LessEqual : CompareFunction.Always));
            target.SetFloat("_Depth", data.depthWrite ? 1 : 0);
            target.SetFloat("_Src", (float)(data.transparent ? BlendMode.SrcAlpha : BlendMode.One));
            target.SetFloat("_Dst", (float)(data.blending == 2 ? BlendMode.One :
                data.transparent ? BlendMode.OneMinusSrcAlpha : BlendMode.Zero));
            target.SetFloat("_Cutoff", finish == Finish.Plants ? Mathf.Max(.34f, data.alphaTest) : data.alphaTest);
            target.renderQueue = source.renderQueue;
            if (finish == Finish.Sky)
            {
                target.renderQueue = (int)RenderQueue.Background;
                return;
            }
            if (source.HasProperty("_Uv"))
            {
                target.SetVector("_Uv", source.GetVector("_Uv"));
                target.SetVector("_UvTurn", source.GetVector("_UvTurn"));
            }
            else
            {
                var scale = source.GetTextureScale("_BaseMap");
                var offset = source.GetTextureOffset("_BaseMap");
                target.SetVector("_Uv", new Vector4(scale.x, scale.y, offset.x, offset.y));
            }
            if (source.GetTexture("_BaseMap") is Texture texture)
                target.SetTexture("_BaseMap", texture);
        }

        internal void Dress(Finish finish, Renderer renderer, Bounds bounds)
        {
            if (finish == Finish.Bridge) return;
            var caster = finish == Finish.TrimmedWood || finish == Finish.Wood || finish == Finish.Truck ||
                finish == Finish.Props && bounds.size.sqrMagnitude > .09f ||
                finish == Finish.Plants && bounds.min.x < 17 && bounds.max.x > -8 &&
                bounds.min.z < 18 && bounds.max.z > -8;
            renderer.shadowCastingMode = caster ? ShadowCastingMode.On : ShadowCastingMode.Off;
            renderer.lightProbeUsage = LightProbeUsage.BlendProbes;
        }

        internal void Dress(Finish finish, Light light, float intensity)
        {
            if (finish == Finish.Flashlight)
            {
                flashlight = light;
                light.cookie = cookie;
                light.shadows = LightShadows.Soft;
                light.shadowResolution = LightShadowResolution.Medium;
                light.shadowBias = .09f;
                light.shadowNormalBias = .19f;
                light.intensity = intensity * .72f;
            }
            if (finish == Finish.Lamp)
            {
                light.color = new Color32(255, 190, 115, 255);
                light.intensity = intensity * .62f;
            }
        }

        private void LateUpdate()
        {
            Shader.SetGlobalVector("_RoadsideSun", SunDirection);
            Shader.SetGlobalFloat("_RoadsideWind", .52f + .34f * Mathf.Sin(Time.time * .37f));
            if (!active || flashlight == null || !flashlight.isActiveAndEnabled || flashlight.intensity <= 0)
            {
                Shader.SetGlobalVector("_RoadsideBeamPosition", Vector4.zero);
                return;
            }
            var p = flashlight.transform.position;
            Shader.SetGlobalVector("_RoadsideBeamPosition", new Vector4(p.x, p.y, p.z, 1));
            Shader.SetGlobalVector("_RoadsideBeamDirection", flashlight.transform.forward);
        }
    }
}

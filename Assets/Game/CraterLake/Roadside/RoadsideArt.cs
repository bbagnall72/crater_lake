using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace CraterLake
{
    public sealed class RoadsideArt : AreaLook
    {
        internal enum Finish
        {
            Bridge, Wood, Road, Plants, Truck, Glass, Skin, Sky, Hills, Shell, Room,
            Steam, Shafts, Props, Bulb, TrimmedWood, Hide, BrowserLight, Flashlight, Lamp, RoadNear, Mirror = 22, Chrome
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
            ["roadside_ground_near"] = Finish.RoadNear,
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
            ["truck_chrome"] = Finish.Chrome,
            ["truck_cabin_finish"] = Finish.Props,
            ["steering"] = Finish.Props,
            ["truck_glass"] = Finish.Glass,
            ["side_window_glass"] = Finish.Glass,
            ["mirror_glass"] = Finish.Mirror,
            ["rear_mirror"] = Finish.Mirror,
            ["player_hand"] = Finish.Skin,
            ["radiator_steam"] = Finish.Steam,
        };

        public static readonly Vector3 SunDirection = new Vector3(-.66f, .44f, -.61f).normalized;
        [SerializeField] private Shader shader;
        [SerializeField] private GameObject dressing;
        [SerializeField] private Texture2D woodDetail, groundDetail, gravelDetail, sky;
        [SerializeField] private Transform beamDust;
        [SerializeField] private Cubemap reflection;
        private Light flashlight, generator, sun;
        private GameObject shafts;
        private bool flashlightShadows, showDust = true;
        private float flashlightIntensity;
        private bool active;
        private readonly Dictionary<Renderer, ShadowCastingMode> props = new();
        private readonly List<Renderer> removed = new();

        private readonly struct Wall
        {
            public readonly bool depth;
            public readonly float plane, left, right;
            public readonly Rect first, second;

            public Wall(bool depth, float plane, float left, float right, Rect first = default, Rect second = default)
            {
                this.depth = depth;
                this.plane = plane;
                this.left = left;
                this.right = right;
                this.first = first;
                this.second = second;
            }
        }

        // A margin around every opening retains objects visible near the edge in either eye.
        private static readonly Wall[] Walls =
        {
            new(true, 4.64f, 8.72f, 15.68f, Rect.MinMaxRect(11.56f, .21f, 12.72f, 2.46f),
                Rect.MinMaxRect(13.76f, 1.04f, 14.88f, 2.36f)),
            new(true, 10.14f, 8.72f, 15.68f),
            new(false, 8.66f, 4.75f, 10.05f, Rect.MinMaxRect(6.31f, .98f, 8.19f, 2.42f)),
            new(false, 15.74f, 4.75f, 10.05f),
        };

        public void Setup(Shader surface, GameObject root, Texture2D wood, Texture2D ground,
            Texture2D gravel, Texture2D skies, Cubemap site, Transform dust)
        {
            shader = surface;
            dressing = root;
            woodDetail = wood;
            groundDetail = ground;
            gravelDetail = gravel;
            sky = skies;
            beamDust = dust;
            reflection = site;
        }

        internal static Finish Find(string name) =>
            name == null ? Finish.Bridge : Looks.TryGetValue(name, out var finish) ? finish :
            name.StartsWith("side_mirror_", System.StringComparison.Ordinal) ? Finish.Mirror : Finish.Bridge;

        internal void Graphics(LightShadows shadows, bool torchShadows, bool dust)
        {
            if (sun == null) sun = dressing.GetComponentInChildren<Light>(true);
            if (shafts == null) shafts = dressing.transform.Find("Window shafts and suspended dust")?.gameObject;
            if (sun != null) sun.shadows = shadows;
            if (shafts != null) shafts.SetActive(dust);
            flashlightShadows = torchShadows;
            showDust = dust;
            if (flashlight != null) Dress(Finish.Flashlight, flashlight, flashlightIntensity);
            Shader.SetGlobalFloat("_RoadsideShadowedBeam", torchShadows ? 1 : 0);
        }

        public override string AreaId => "roadside";
        public override void Enter() => Show(true);
        public override void Leave()
        {
            Show(false);
            props.Clear();
        }

        internal void Show(bool shown)
        {
            if (dressing == null || (active == shown && dressing.activeSelf == shown)) return;
            active = shown;
            dressing.SetActive(shown);
            if (shown) return;
            foreach (var entry in props)
            {
                if (entry.Key == null) continue;
                entry.Key.forceRenderingOff = false;
                entry.Key.shadowCastingMode = entry.Value;
            }
        }

        private void OnEnable() => RenderPipelineManager.beginCameraRendering += CullProps;
        private void OnDisable() => RenderPipelineManager.beginCameraRendering -= CullProps;

        private void CullProps(ScriptableRenderContext context, Camera camera)
        {
            if (!active) return;
            var eye = camera.transform.position;
            foreach (var entry in props)
            {
                var renderer = entry.Key;
                if (renderer == null)
                {
                    removed.Add(renderer);
                    continue;
                }
                if (!renderer.gameObject.activeInHierarchy) continue;
                var box = renderer.bounds;
                var size = box.size.sqrMagnitude;
                if (size <= 2.25f) renderer.shadowCastingMode = ShadowCastingMode.Off;
                // The closest point and a stereo margin avoid dropping a prop as the player turns.
                var distance = Mathf.Max(0, Mathf.Sqrt(box.SqrDistance(eye)) - .1f);
                // Tiny loose objects around the shack can drop out at the roadside view.
                // Keep the finer cutoff around the truck and when the player is close.
                var shackDetail = box.min.x > 8.6f && box.max.x < 17.5f &&
                    box.min.z > 4.5f && box.max.z < 10.2f && distance > 12;
                var angularSize = shackDetail ? .000085f : .000012f;
                renderer.forceRenderingOff = size < distance * distance * angularSize ||
                    size <= 36 && BehindWall(eye, box);
            }
            foreach (var renderer in removed) props.Remove(renderer);
            removed.Clear();
        }

        private static bool BehindWall(Vector3 eye, Bounds box)
        {
            // Project the bounding box onto each facade between it and the camera.
            // The projection must fit completely inside the siding and miss every opening.
            box.Expand(.12f);
            var min = box.min;
            var max = box.max;
            foreach (var wall in Walls)
            {
                var from = wall.depth ? eye.z : eye.x;
                var low = wall.depth ? min.z : min.x;
                var high = wall.depth ? max.z : max.x;
                if (!(from < wall.plane - .12f && low > wall.plane + .05f ||
                      from > wall.plane + .12f && high < wall.plane - .05f)) continue;
                var across = wall.depth ? eye.x : eye.z;
                var edge0 = wall.depth ? min.x : min.z;
                var edge1 = wall.depth ? max.x : max.z;
                var t0 = (wall.plane - from) / (low - from);
                var t1 = (wall.plane - from) / (high - from);
                var left = Mathf.Min(Mathf.Lerp(across, edge0, t0), Mathf.Lerp(across, edge0, t1));
                var right = Mathf.Max(Mathf.Lerp(across, edge1, t0), Mathf.Lerp(across, edge1, t1));
                var bottom = Mathf.Min(Mathf.Lerp(eye.y, min.y, t0), Mathf.Lerp(eye.y, min.y, t1));
                var top = Mathf.Max(Mathf.Lerp(eye.y, max.y, t0), Mathf.Lerp(eye.y, max.y, t1));
                if (left < wall.left || right > wall.right || bottom < .32f || top > 2.71f) continue;
                var projected = Rect.MinMaxRect(left, bottom, right, top);
                if (!projected.Overlaps(wall.first) && !projected.Overlaps(wall.second)) return true;
            }
            return false;
        }

        private static readonly (int mode, string keyword)[] SurfaceVariants =
        {
            ((int)Finish.Road, "_ROADSIDE_ROAD"),
            ((int)Finish.Plants, "_ROADSIDE_PLANTS"),
            ((int)Finish.Truck, "_ROADSIDE_TRUCK"),
            ((int)Finish.Sky, "_ROADSIDE_SKY"),
            ((int)Finish.Shell, "_ROADSIDE_SHELL"),
            ((int)Finish.Room, "_ROADSIDE_ROOM"),
        };

        public static void SetMode(Material material, int mode)
        {
            material.SetFloat("_Mode", mode);
            foreach (var variant in SurfaceVariants)
            {
                if (mode == variant.mode) material.EnableKeyword(variant.keyword);
                else material.DisableKeyword(variant.keyword);
            }
        }

        internal Material Make(Finish finish)
        {
            var material = new Material(shader) { enableInstancing = true };
            var mode = finish switch
            {
                Finish.TrimmedWood => Finish.Wood,
                Finish.RoadNear => Finish.Road,
                _ => finish
            };
            SetMode(material, (int)mode);
            material.SetTexture("_Reflection", reflection);
            if (mode == Finish.Wood) material.SetTexture("_Detail", woodDetail);
            if (mode == Finish.Road)
            {
                material.SetTexture("_GroundDetail", groundDetail);
                material.SetTexture("_Detail", gravelDetail);
                material.SetFloat("_Foundation", finish == Finish.RoadNear ? 1 : 0);
            }
            if (mode == Finish.Sky) material.SetTexture("_BaseMap", sky);
            return material;
        }

        internal static void Copy(Finish finish, Material source, Material target, SurfaceData data)
        {
            target.SetColor("_BaseColor", source.GetColor("_BaseColor"));
            // The browser mixes this glass in a shader of its own, so it brings no colour.
            if (finish == Finish.Glass && data.kind == "ShaderMaterial")
                target.SetColor("_BaseColor", new Color(.35f, .45f, .38f, .12f));
            target.SetFloat("_Vertex", data.vertexColors ? 1 : 0);
            target.SetFloat("_Cull", data.side == 2 ? 0 : data.side == 1 ? 1 : 2);
            target.SetFloat("_Test", (float)(data.depthTest ? CompareFunction.LessEqual : CompareFunction.Always));
            target.SetFloat("_Depth", data.depthWrite ? 1 : 0);
            target.SetFloat("_Src", (float)(data.transparent ? BlendMode.SrcAlpha : BlendMode.One));
            target.SetFloat("_Dst", (float)(data.blending == 2 ? BlendMode.One :
                data.transparent ? BlendMode.OneMinusSrcAlpha : BlendMode.Zero));
            var cutoff = finish == Finish.Plants ? Mathf.Max(.34f, data.alphaTest) : data.alphaTest;
            target.SetFloat("_Cutoff", cutoff);
            target.SetFloat("_AlphaToMask", cutoff > 0 && !data.transparent ? 1 : 0);
            if (cutoff > 0) target.EnableKeyword("_ROADSIDE_CUTOUT");
            else target.DisableKeyword("_ROADSIDE_CUTOUT");
            target.renderQueue = source.renderQueue;
            if (finish == Finish.Sky)
            {
                target.SetFloat("_Test", (float)CompareFunction.LessEqual);
                target.renderQueue = (int)RenderQueue.GeometryLast;
                return;
            }
            if ((finish == Finish.RoadNear || finish == Finish.Road) && target.renderQueue == (int)RenderQueue.Geometry)
                target.renderQueue = (int)RenderQueue.Geometry + 1;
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
            if (finish == Finish.Bridge)
            {
                // Keep the original shadow setting when the bridge changes areas.
                if (bounds.size.sqrMagnitude <= 36 && !props.ContainsKey(renderer))
                    props.Add(renderer, renderer.shadowCastingMode);
                return;
            }
            var caster = finish == Finish.TrimmedWood || finish == Finish.Wood && bounds.size.sqrMagnitude > 1 ||
                finish == Finish.Props && bounds.size.sqrMagnitude > 2.25f;
            renderer.shadowCastingMode = caster ? ShadowCastingMode.On : ShadowCastingMode.Off;
            renderer.lightProbeUsage = LightProbeUsage.BlendProbes;
            if ((finish == Finish.Props || finish == Finish.Glass || finish == Finish.Wood)
                && bounds.size.sqrMagnitude <= 36)
                props.TryAdd(renderer, renderer.shadowCastingMode);
        }

        internal void Dress(Finish finish, Light light, float intensity)
        {
            if (finish == Finish.Flashlight)
            {
                flashlight = light;
                flashlightIntensity = intensity;
                // The unshadowed beam stays independent of the per-object light limit.
                light.shadows = flashlightShadows ? LightShadows.Hard : LightShadows.None;
                light.intensity = flashlightShadows ? intensity : 0;
                light.enabled = light.intensity > 0;
                light.shadowNearPlane = .08f;
            }
            if (finish == Finish.Lamp)
            {
                generator = light;
                light.color = new Color32(255, 190, 115, 255);
                light.intensity = intensity * .62f;
            }
        }

        private void LateUpdate()
        {
            Shader.SetGlobalVector("_RoadsideSun", SunDirection);
            Shader.SetGlobalFloat("_RoadsideWind", .52f + .34f * Mathf.Sin(Time.time * .37f));
            Shader.SetGlobalFloat("_RoadsideGeneratorOn",
                generator != null && generator.isActiveAndEnabled && generator.intensity > 0 ? 1 : 0);
            var lit = active && flashlight != null && flashlight.gameObject.activeInHierarchy && flashlightIntensity > 0;
            var dusty = lit && showDust;
            if (beamDust != null && beamDust.gameObject.activeSelf != dusty) beamDust.gameObject.SetActive(dusty);
            if (!lit)
            {
                Shader.SetGlobalVector("_RoadsideBeamPosition", Vector4.zero);
                return;
            }

            var pose = flashlight.transform;
            var p = pose.position;
            var direction = pose.forward;
            var range = Mathf.Max(.1f, flashlight.range);
            var angle = flashlight.spotAngle * .5f * Mathf.Deg2Rad;
            Shader.SetGlobalVector("_RoadsideBeamPosition", new Vector4(p.x, p.y, p.z, flashlightIntensity / 24f));
            Shader.SetGlobalVector("_RoadsideBeamDirection", new Vector4(direction.x, direction.y, direction.z, Mathf.Cos(angle)));
            Shader.SetGlobalFloat("_RoadsideBeamRange", range);
            if (!dusty || beamDust == null) return;
            beamDust.position = p;
        }
    }
}

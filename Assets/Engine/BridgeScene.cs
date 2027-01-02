using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using Object = UnityEngine.Object;

namespace CraterLake
{
    internal sealed class BridgeScene
    {
        private sealed class Node
        {
            internal GameObject game;
            internal SceneData data;
            internal RoadsideArt.Finish finish;
            internal Matrix4x4 world = Matrix4x4.identity;
            internal Light light;
            internal BridgeMesh shape;
            internal Mesh mesh, sparse;
            internal Renderer renderer;
            internal Material[] materials;
            internal Matrix4x4[] localInstances, instances;
            internal Vector4[] emitterLooks, emitterBatch;
            internal Vector3[] emitterFeet;
            internal byte[] treeCells;
            internal Vector4[] instanceTints;
            internal int instanceCount;
            internal MaterialPropertyBlock[] batchProperties;
            internal byte[] boneIDs;
            internal bool visible, heldBlock;
        }

        private const int Batch = 128;
        private readonly Dictionary<int, Node> nodes = new();
        private readonly Dictionary<int, BridgeMesh> shapes = new();
        private readonly List<Node> instanced = new();
        private readonly List<Node> sprites = new();
        private readonly List<Node> lights = new();
        private readonly Dictionary<int, PictureView> picturesToDraw = new();
        private Camera pictureCamera;
        private readonly BridgeLook look;
        private readonly Camera camera;
        private readonly Transform rig;
        private readonly bool proof;
        private readonly RoadsideArt roadside;
        private readonly AreaLook[] areaLooks;
        private AreaLook activeLook;
        private string area;
        private bool InRoadside => area == "roadside";
        private readonly Material skybox = RenderSettings.skybox;
        private readonly bool nativeFog = RenderSettings.fog;
        private readonly FogMode fogMode = RenderSettings.fogMode;
        private readonly Color fogColor = RenderSettings.fogColor;
        private readonly float fogStart = RenderSettings.fogStartDistance, fogEnd = RenderSettings.fogEndDistance,
            fogDensity = RenderSettings.fogDensity;
        private readonly LightmapData[] lightmaps = LightmapSettings.lightmaps;
        private readonly CameraClearFlags clearFlags;
        private readonly Color background;
        private readonly float nearClip, farClip;
        private bool reflections = true;
        private int cameraID, rigID;
        private bool browser, fullPlants = true, steam = true, dust = true, heldNormals, flashlightShadows;
        private LightShadows sunShadows;
        private Light nativeSun;
        private readonly AmbientMode ambientMode = RenderSettings.ambientMode;
        private readonly Color ambientSky = RenderSettings.ambientSkyColor,
            ambientGround = RenderSettings.ambientGroundColor, ambientEquator = RenderSettings.ambientEquatorColor;
        private readonly float reflectionIntensity = RenderSettings.reflectionIntensity;

        internal BridgeScene(Camera camera, Transform rig, BridgeLook look, bool proof, RoadsideArt roadside, AreaLook[] areaLooks)
        {
            this.look = look;
            this.camera = camera;
            this.rig = rig;
            this.proof = proof;
            this.roadside = roadside;
            this.areaLooks = areaLooks;
            clearFlags = camera.clearFlags;
            background = camera.backgroundColor;
            nearClip = camera.nearClipPlane;
            farClip = camera.farClipPlane;
            nativeSun = RenderSettings.sun;
            foreach (var areaLook in areaLooks) areaLook.Leave();
        }

        internal void Environment(EnvironmentData data)
        {
            var entering = area != data.area;
            if (entering)
            {
                activeLook?.Leave();
                area = data.area;
                look.Plain = !InRoadside;
                RenderSettings.skybox = InRoadside ? skybox : null;
                LightmapSettings.lightmaps = InRoadside ? lightmaps : System.Array.Empty<LightmapData>();
                RenderSettings.sun = InRoadside && !browser ? nativeSun : null;
                RenderSettings.ambientMode = InRoadside ? ambientMode : AmbientMode.Flat;
                RenderSettings.ambientSkyColor = InRoadside ? ambientSky : Color.black;
                RenderSettings.ambientEquatorColor = InRoadside ? ambientEquator : Color.black;
                RenderSettings.ambientGroundColor = InRoadside ? ambientGround : Color.black;
                RenderSettings.reflectionIntensity = InRoadside && reflections ? reflectionIntensity : 0;
                activeLook = System.Array.Find(areaLooks, component => component.AreaId == area);
                if (InRoadside)
                {
                    camera.nearClipPlane = nearClip;
                    camera.farClipPlane = farClip;
                }
            }
            if (InRoadside)
            {
                camera.clearFlags = clearFlags;
                camera.backgroundColor = background;
                RenderSettings.fog = nativeFog;
                RenderSettings.fogMode = fogMode;
                RenderSettings.fogColor = fogColor;
                RenderSettings.fogStartDistance = fogStart;
                RenderSettings.fogEndDistance = fogEnd;
                RenderSettings.fogDensity = fogDensity;
            }
            else
            {
                camera.clearFlags = CameraClearFlags.SolidColor;
                camera.backgroundColor = data.background?.Length == 3 ? Space.Color(data.background).gamma : Color.black;
                var fog = data.fog;
                RenderSettings.fog = fog != null;
                if (fog != null)
                {
                    RenderSettings.fogMode = fog.density > 0 ? FogMode.ExponentialSquared : FogMode.Linear;
                    RenderSettings.fogColor = Space.Color(fog.color).gamma;
                    RenderSettings.fogStartDistance = fog.near;
                    RenderSettings.fogEndDistance = fog.far;
                    RenderSettings.fogDensity = fog.density;
                }
            }
            if (entering) activeLook?.Enter();
        }

        internal void Release(int[] ids)
        {
            if (ids == null) return;
            foreach (var id in ids)
                if (shapes.Remove(id, out var shape)) shape.Dispose();
        }

        internal void Graphics(bool browserLook, LightShadows sun, bool flashlight, bool showDust, bool showSteam,
            bool showReflections, bool plants, bool normals)
        {
            var relight = browser != browserLook || sunShadows != sun || flashlightShadows != flashlight;
            var rematerial = browser != browserLook || heldNormals != normals;
            var meshes = browser != browserLook || fullPlants != plants;
            browser = browserLook;
            sunShadows = sun;
            flashlightShadows = flashlight;
            dust = showDust;
            steam = showSteam;
            fullPlants = plants;
            heldNormals = normals;
            reflections = showReflections;
            RenderSettings.reflectionIntensity = InRoadside && showReflections ? reflectionIntensity : 0;
            if (InRoadside && relight && !browser)
            {
                RenderSettings.sun = nativeSun;
                RenderSettings.ambientMode = ambientMode;
                RenderSettings.ambientSkyColor = ambientSky;
                RenderSettings.ambientEquatorColor = ambientEquator;
                RenderSettings.ambientGroundColor = ambientGround;
            }
            foreach (var node in nodes.Values)
            {
                if (node.finish == RoadsideArt.Finish.TrimmedWood) roadside.Show(node.visible && !browser);
                if (relight && node.data.light?.color?.Length > 0) SetLight(node, node.data);
                if (rematerial && node.mesh != null) Materials(node);
                if (meshes && node.renderer is MeshRenderer) node.game.GetComponent<MeshFilter>().sharedMesh = DisplayMesh(node);
                if (rematerial && node.renderer != null) Dress(node);
                Show(node);
            }
        }

        private bool Visible(Node node) => node.visible && (node.finish switch
        {
            RoadsideArt.Finish.Hide => browser && (dust || node.data.name != "roadside_browser_air" || node.data.order < 0),
            RoadsideArt.Finish.BrowserLight => browser,
            RoadsideArt.Finish.Steam => steam,
            _ => true
        });

        private void Show(Node node)
        {
            if (node.game == null) return;
            var visible = Visible(node);
            if (node.game.activeSelf != visible) node.game.SetActive(visible);
        }

        private Mesh DisplayMesh(Node node)
        {
            if (node.finish == RoadsideArt.Finish.TrimmedWood && browser) return node.shape.Single;
            if (node.finish != RoadsideArt.Finish.Plants || fullPlants) return node.mesh;
            if (node.sparse != null) return node.sparse;
            var source = node.mesh.GetIndices(0);
            var indices = new List<int>(source.Length / 2);
            // Keep two cards out of every five across each existing plant cell.
            for (var i = 0; i + 5 < source.Length; i += 6)
                if (i / 6 % 5 is 0 or 2)
                    for (var j = 0; j < 6; j++) indices.Add(source[i + j]);
            node.sparse = Object.Instantiate(node.mesh);
            node.sparse.SetIndices(indices, MeshTopology.Triangles, 0, false);
            return node.sparse;
        }

        private RoadsideArt.Finish MaterialFinish(Node node) =>
            node.finish == RoadsideArt.Finish.Hide || (browser &&
                node.finish != RoadsideArt.Finish.Plants && node.finish != RoadsideArt.Finish.Steam &&
                node.finish != RoadsideArt.Finish.Mirror && node.finish != RoadsideArt.Finish.Glass)
                ? RoadsideArt.Finish.Bridge : node.finish;

        private void Materials(Node node)
        {
            var data = node.data;
            var finish = MaterialFinish(node);
            if (node.materials == null || node.materials.Length != node.mesh.subMeshCount)
                node.materials = new Material[node.mesh.subMeshCount];
            for (var i = 0; i < node.materials.Length; i++)
            {
                var slot = node.materials.Length == 1 ? 0 : node.shape.Groups[i].materialIndex;
                node.materials[i] = look.Get(data.materials[Mathf.Clamp(slot, 0, data.materials.Length - 1)], finish,
                    !heldNormals || data.held);
            }
            if (!browser) CampgroundArt.Dress(areaLooks, data.name, node.materials);
            if (node.renderer != null) node.renderer.sharedMaterials = node.materials;
        }

        private void Dress(Node node)
        {
            if (browser)
            {
                node.renderer.shadowCastingMode = node.data.castShadow ? ShadowCastingMode.On : ShadowCastingMode.Off;
                node.renderer.receiveShadows = node.data.receiveShadow;
            }
            else
            {
                node.renderer.shadowCastingMode = ShadowCastingMode.On;
                node.renderer.receiveShadows = true;
                if (InRoadside) roadside?.Dress(node.finish, node.renderer, node.mesh.bounds);
            }
            var needsBlock = heldNormals && node.data.held && MaterialFinish(node) != RoadsideArt.Finish.Bridge;
            if (needsBlock && !node.heldBlock)
            {
                var block = new MaterialPropertyBlock();
                block.SetFloat("_RoadsideIsHeld", 1);
                node.renderer.SetPropertyBlock(block);
            }
            else if (!needsBlock && node.heldBlock) node.renderer.SetPropertyBlock(null);
            node.heldBlock = needsBlock;
        }

        internal void Shape(int id, ShapeData data, List<byte[]> blobs)
        {
            if (!shapes.TryGetValue(id, out var shape)) shapes.Add(id, shape = new BridgeMesh());
            shape.Load(data, blobs);
            foreach (var node in nodes.Values)
            {
                if (node.shape != shape || node.data.materials.Length != 1 || node.boneIDs != null) continue;
                if (node.mesh != null && !shape.Owns(node.mesh) && node.finish == RoadsideArt.Finish.TrimmedWood)
                    Object.Destroy(node.mesh);
                if (node.sparse != null) Object.Destroy(node.sparse);
                node.sparse = null;
                node.mesh = MeshFor(node, shape);
                if (node.renderer is MeshRenderer) node.game.GetComponent<MeshFilter>().sharedMesh = DisplayMesh(node);
            }
        }

        internal bool Position(int id, out Vector3 value)
        {
            value = nodes.TryGetValue(id, out var node) ? (Vector3)node.world.GetColumn(3) : Vector3.zero;
            return node != null;
        }

        internal void Change(SceneChanges changes, List<byte[]> blobs)
        {
            changes.removed ??= System.Array.Empty<int>();
            changes.added ??= System.Array.Empty<SceneData>();
            changes.updated ??= System.Array.Empty<SceneData>();
            foreach (var id in changes.removed)
            {
                if (!nodes.Remove(id, out var node)) continue;
                if (InRoadside && node.finish == RoadsideArt.Finish.TrimmedWood) roadside.Show(false);
                instanced.Remove(node);
                sprites.Remove(node);
                lights.Remove(node);
                if (node.mesh != null && !node.shape.Owns(node.mesh)) Object.Destroy(node.mesh);
                if (node.sparse != null) Object.Destroy(node.sparse);
                if (node.game != null) { node.game.SetActive(false); Object.Destroy(node.game); }
                if (cameraID == id) { cameraID = 0; rigID = 0; }
            }
            foreach (var data in changes.added) nodes.Add(data.id, new Node());
            foreach (var data in changes.added) Apply(nodes[data.id], data, blobs);
            foreach (var data in changes.updated) Apply(nodes[data.id], data, blobs);
            foreach (var data in changes.added) Bones(nodes[data.id]);
            foreach (var data in changes.updated) Bones(nodes[data.id]);
        }

        private void Apply(Node node, SceneData data, List<byte[]> blobs)
        {
            var previous = node.data;
            node.data = data;
            node.finish = InRoadside && roadside != null ? RoadsideArt.Find(data.name) : RoadsideArt.Finish.Bridge;
            if (data.kind == "PerspectiveCamera")
            {
                cameraID = data.id;
                rigID = data.parent;
                if (!InRoadside && data.viewRange?.Length == 2)
                {
                    camera.nearClipPlane = data.viewRange[0];
                    camera.farClipPlane = data.viewRange[1];
                }
                return;
            }
            if (data.kind == "Bone") Ensure(node);
            if (data.light?.color?.Length > 0) SetLight(node, data);
            if (data.shape == 0 || data.materials == null || data.materials.Length == 0 ||
                !shapes.TryGetValue(data.shape, out var shape)) return;

            if (node.shape != shape || node.mesh == null || previous?.materials?.Length != data.materials.Length)
            {
                if (node.mesh != null && !node.shape.Owns(node.mesh)) Object.Destroy(node.mesh);
                node.shape = shape;
                if (node.sparse != null) Object.Destroy(node.sparse);
                node.sparse = null;
                node.mesh = MeshFor(node, shape);
                if (data.skin?.bones != null)
                {
                    node.mesh = Object.Instantiate(node.mesh);
                    node.boneIDs = blobs[data.skin.bones.blob];
                    var inverses = blobs[data.skin.inverses.blob];
                    var bind = Space.Matrix(blobs[data.skin.bind.blob], 0);
                    var poses = new Matrix4x4[node.boneIDs.Length / 4];
                    for (var i = 0; i < poses.Length; i++) poses[i] = Space.Matrix(inverses, i * 16) * bind;
                    node.mesh.bindposes = poses;
                }
            }
            if (node.materials == null || !Same(previous?.materials, data.materials) ||
                previous?.held != data.held || node.materials.Length != node.mesh.subMeshCount)
                Materials(node);

            if (data.instances?.matrices != null)
            {
                var count = data.instances.count;
                if (node.instances == null) instanced.Add(node);
                if (node.instances == null || node.instances.Length < count)
                {
                    var capacity = ((count + Batch - 1) / Batch) * Batch;
                    node.localInstances = new Matrix4x4[capacity];
                    node.instances = new Matrix4x4[capacity];
                    System.Array.Resize(ref node.batchProperties, capacity / Batch);
                }
                node.instanceCount = count;
                if (data.instances.cells != null) node.treeCells = blobs[data.instances.cells.blob];
                var matrices = blobs[data.instances.matrices.blob];
                for (var i = 0; i < count; i++) node.localInstances[i] = Space.Matrix(matrices, i * 16);
                if (data.instances.colors != null)
                {
                    node.instanceTints ??= new Vector4[Batch];
                    var tints = node.instanceTints;
                    var colors = blobs[data.instances.colors.blob];
                    for (var start = 0; start < count; start += Batch)
                    {
                        var active = Mathf.Min(Batch, count - start);
                        for (var i = 0; i < active; i++)
                        {
                            var index = start + i;
                            var at = index * 12;
                            tints[i] = new Vector4(System.BitConverter.ToSingle(colors, at),
                                System.BitConverter.ToSingle(colors, at + 4), System.BitConverter.ToSingle(colors, at + 8),
                                node.treeCells == null ? 1 : node.treeCells[index]);
                        }
                        var block = node.batchProperties[start / Batch] ??= new MaterialPropertyBlock();
                        block.SetVectorArray("_InstanceTint", tints);
                    }
                }
                MoveInstances(node);
                return;
            }
            if (data.emitters != null)
            {
                SetEmitters(node, data.emitters, blobs);
                return;
            }

            var game = Ensure(node);
            if (data.kind == "Sprite" && previous == null) sprites.Add(node);
            if (node.mesh.blendShapeCount > 0 || node.boneIDs != null)
            {
                var skinned = node.renderer as SkinnedMeshRenderer;
                if (skinned == null)
                {
                    skinned = game.AddComponent<SkinnedMeshRenderer>();
                    skinned.updateWhenOffscreen = true;
                    node.renderer = skinned;
                }
                skinned.sharedMesh = node.mesh;
                var morph = data.morph;
                for (var i = 0; i < node.mesh.blendShapeCount && i < (morph?.Length ?? 0); i++)
                    skinned.SetBlendShapeWeight(i, morph[i] * 100);
            }
            else
            {
                if (node.renderer == null)
                {
                    game.AddComponent<MeshFilter>();
                    node.renderer = game.AddComponent<MeshRenderer>();
                }
                game.GetComponent<MeshFilter>().sharedMesh = DisplayMesh(node);
            }
            node.renderer.sharedMaterials = node.materials;
            node.renderer.sortingOrder = data.order;
            Dress(node);
        }

        private static Mesh MeshFor(Node node, BridgeMesh shape)
        {
            var mesh = node.data.materials.Length == 1 ? shape.Single : shape.Mesh;
            var first = node.data.roadsideFirstIndex;
            if (node.finish != RoadsideArt.Finish.TrimmedWood || first <= 0) return mesh;
            var tail = Object.Instantiate(mesh);
            tail.SetIndices(mesh.GetIndices(0)[first..], MeshTopology.Triangles, 0);
            return tail;
        }

        private static bool Same(int[] a, int[] b)
        {
            if (a == null || a.Length != b.Length) return false;
            for (var i = 0; i < a.Length; i++) if (a[i] != b[i]) return false;
            return true;
        }

        private GameObject Ensure(Node node)
        {
            if (node.game != null) return node.game;
            node.game = new GameObject(string.IsNullOrEmpty(node.data?.name) ? node.data?.kind ?? "Bone" : node.data.name);
            Space.Place(node.game.transform, node.world);
            node.game.SetActive(Visible(node));
            return node.game;
        }

        private void Bones(Node node)
        {
            if (node.boneIDs == null || node.renderer is not SkinnedMeshRenderer skinned || skinned.bones.Length > 0) return;
            var bones = new Transform[node.boneIDs.Length / 4];
            for (var i = 0; i < bones.Length; i++)
                if (nodes.TryGetValue(System.BitConverter.ToInt32(node.boneIDs, i * 4), out var bone))
                    bones[i] = Ensure(bone).transform;
            skinned.bones = bones;
        }

        private void SetLight(Node node, SceneData data)
        {
            if (node.finish == RoadsideArt.Finish.BrowserLight && !browser) return;
            var d = data.light;
            if (data.kind == "AmbientLight" || data.kind == "HemisphereLight")
            {
                var sky = Space.Color(d.color) * d.intensity;
                RenderSettings.ambientMode = data.kind == "AmbientLight" ? AmbientMode.Flat : AmbientMode.Trilight;
                RenderSettings.ambientLight = sky.gamma;
                RenderSettings.ambientSkyColor = sky.gamma;
                RenderSettings.ambientEquatorColor = Color.Lerp(sky, Space.Color(d.ground) * d.intensity, 0.5f).gamma;
                RenderSettings.ambientGroundColor = (Space.Color(d.ground) * d.intensity).gamma;
                return;
            }
            if (node.light == null)
            {
                node.light = Ensure(node).AddComponent<Light>();
                lights.Add(node);
            }
            var light = node.light;
            light.type = data.kind == "DirectionalLight" ? LightType.Directional : data.kind == "SpotLight" ? LightType.Spot : LightType.Point;
            light.color = Space.Color(d.color).gamma;
            light.intensity = d.intensity;
            light.range = d.distance > 0 ? d.distance : 100;
            if (light.type == LightType.Spot)
            {
                light.spotAngle = Mathf.Clamp(d.angle * Mathf.Rad2Deg * 2, 1, 179);
                light.innerSpotAngle = Mathf.Acos(Mathf.Lerp(Mathf.Cos(d.angle), 1, d.penumbra)) * Mathf.Rad2Deg * 2;
            }
            if (light.type == LightType.Directional)
            {
                RenderSettings.sun = light;
                if (browser) light.shadows = sunShadows;
            }
            if (browser && node.finish == RoadsideArt.Finish.Flashlight)
                light.shadows = flashlightShadows ? LightShadows.Hard : LightShadows.None;
            if (InRoadside && !browser) roadside?.Dress(node.finish, light, d.intensity);
            if (light.type != LightType.Directional) light.enabled = light.intensity > 0;
            Show(node);
        }

        internal void Commit(double[] packet, int count, int end, bool tracked)
        {
            for (var i = 0; i < count; i++)
            {
                var at = 72 + i * 18;
                var id = (int)packet[at];
                if (!nodes.TryGetValue(id, out var node)) continue;
                var world = Space.Matrix(packet, at + 2);
                var visible = packet[at + 1] != 0;
                if (!node.world.Equals(world))
                {
                    node.world = world;
                    if (node.game != null) Space.Place(node.game.transform, world);
                    if (node.instances != null) MoveInstances(node);
                }
                else if (node.light != null) Space.Place(node.game.transform, world);
                if (node.finish == RoadsideArt.Finish.TrimmedWood) roadside.Show(visible && !browser);
                if (visible != node.visible)
                {
                    node.visible = visible;
                    Show(node);
                }
                if (!proof && id == rigID && tracked) Space.Place(rig, node.world);
                if (!proof && id == cameraID && !tracked) Space.Place(camera.transform, node.world);
            }
            for (var at = 72 + count * 18; at < end;)
            {
                var id = (int)packet[at++];
                var weights = (int)packet[at++];
                nodes.TryGetValue(id, out var node);
                if (weights < 0)
                {
                    if (node != null) MoveLight(node, packet, at);
                    at += 15;
                }
                else
                {
                    if (node?.renderer is SkinnedMeshRenderer skinned)
                        for (var i = 0; i < Mathf.Min(node.mesh.blendShapeCount, weights); i++)
                            skinned.SetBlendShapeWeight(i, (float)packet[at + i] * 100);
                    at += weights;
                }
            }
            foreach (var node in lights)
            {
                if (node.light.type == LightType.Point) continue;
                var data = node.data.light;
                var target = Position(data.target, out var p) ? p :
                    data.targetPosition?.Length == 3 ? Space.Point(data.targetPosition) : Vector3.zero;
                var direction = target - node.game.transform.position;
                if (direction.sqrMagnitude > 0.00001f) node.game.transform.rotation = Quaternion.LookRotation(direction);
            }
        }

        private void MoveLight(Node node, double[] packet, int at)
        {
            var light = node.data.light;
            light.intensity = (float)packet[at];
            light.distance = (float)packet[at + 1];
            light.angle = (float)packet[at + 2];
            light.penumbra = (float)packet[at + 3];
            light.target = (int)packet[at + 4];
            for (var i = 0; i < 3; i++) light.color[i] = (float)packet[at + 5 + i];
            if (light.ground != null)
                for (var i = 0; i < 3; i++) light.ground[i] = (float)packet[at + 8 + i];
            if (packet[at + 11] != 0)
            {
                light.targetPosition ??= new float[3];
                for (var i = 0; i < 3; i++) light.targetPosition[i] = (float)packet[at + 12 + i];
            }
            else light.targetPosition = null;
            SetLight(node, node.data);
        }

        private static void MoveInstances(Node node)
        {
            if (node.emitterFeet != null) return;
            for (var i = 0; i < node.instanceCount; i++) node.instances[i] = node.world * node.localInstances[i];
        }

        private void SetEmitters(Node node, EmitterData data, List<byte[]> blobs)
        {
            var count = data.count;
            node.instanceCount = count;
            if (node.instances == null) instanced.Add(node);
            if (node.instances?.Length != count)
            {
                node.instances = new Matrix4x4[count];
                node.emitterFeet = new Vector3[count];
                node.emitterLooks = new Vector4[((count + Batch - 1) / Batch) * Batch];
                node.emitterBatch = new Vector4[Batch];
                node.batchProperties = new MaterialPropertyBlock[(count + Batch - 1) / Batch];
                for (var b = 0; b < node.batchProperties.Length; b++) node.batchProperties[b] = new MaterialPropertyBlock();
            }
            var feet = blobs[data.feet.blob];
            var values = blobs[data.looks.blob];
            for (var i = 0; i < count; i++)
            {
                var at = i * 12;
                node.emitterFeet[i] = Space.Point(System.BitConverter.ToSingle(feet, at),
                    System.BitConverter.ToSingle(feet, at + 4), System.BitConverter.ToSingle(feet, at + 8));
                at = i * 16;
                node.emitterLooks[i] = new Vector4(System.BitConverter.ToSingle(values, at), System.BitConverter.ToSingle(values, at + 4),
                    System.BitConverter.ToSingle(values, at + 8), System.BitConverter.ToSingle(values, at + 12));
            }
        }

        private static void AimEmitters(Node node, Camera eye)
        {
            var batch = node.emitterBatch;
            for (var b = 0; b < node.batchProperties.Length; b++)
            {
                for (var i = 0; i < Batch && b * Batch + i < node.instances.Length; i++)
                {
                    var index = b * Batch + i;
                    var foot = node.emitterFeet[index];
                    var values = node.emitterLooks[index];
                    var to = eye.transform.position - foot;
                    to.y = 0;
                    to = to.sqrMagnitude > 0.0001f ? to.normalized : Vector3.forward;
                    node.instances[index] = Matrix4x4.TRS(foot, Quaternion.LookRotation(-to), Vector3.one * values.y);
                    batch[i] = values;
                }
                node.batchProperties[b].SetVectorArray("_InstanceTint", batch);
            }
        }

        internal void QueuePicture(int id, PictureView view) => picturesToDraw[id] = view;

        internal void DrawPictures()
        {
            if (picturesToDraw.Count == 0) return;
            if (pictureCamera == null)
            {
                pictureCamera = new GameObject("Offscreen picture").AddComponent<Camera>();
                pictureCamera.enabled = false;
                pictureCamera.stereoTargetEye = StereoTargetEyeMask.None;
                var settings = pictureCamera.GetUniversalAdditionalCameraData();
                settings.allowXRRendering = false;
                settings.renderShadows = false;
            }
            pictureCamera.cullingMask = camera.cullingMask;
            pictureCamera.clearFlags = camera.clearFlags;
            pictureCamera.backgroundColor = camera.backgroundColor;
            foreach (var (id, view) in picturesToDraw)
            {
                var target = look.Target(id);
                if (target == null) continue;
                pictureCamera.fieldOfView = view.fov;
                pictureCamera.aspect = view.aspect;
                pictureCamera.nearClipPlane = view.near;
                pictureCamera.farClipPlane = view.far;
                Space.Place(pictureCamera.transform, Space.Matrix(view.matrix, 0));
                pictureCamera.transform.Rotate(0, 180, 0);
                var request = new UniversalRenderPipeline.SingleCameraRequest { destination = target };
                if (!RenderPipeline.SupportsRenderRequest(pictureCamera, request)) continue;
                var hidden = new List<Renderer>();
                foreach (var node in nodes.Values)
                {
                    if (node.renderer == null || node.renderer.forceRenderingOff || node.materials == null) continue;
                    foreach (var material in node.materials)
                    {
                        if (material == null || !material.HasProperty("_BaseMap") || material.GetTexture("_BaseMap") != target) continue;
                        hidden.Add(node.renderer);
                        node.renderer.forceRenderingOff = true;
                        break;
                    }
                }
                try
                {
                    Draw(pictureCamera);
                    RenderPipeline.SubmitRenderRequest(pictureCamera, request);
                }
                finally { foreach (var renderer in hidden) renderer.forceRenderingOff = false; }
            }
            picturesToDraw.Clear();
        }

        internal void ClosePictures()
        {
            if (pictureCamera != null) Object.Destroy(pictureCamera.gameObject);
        }

        /// <summary>For the log of the test pictures: what has no material, and everything drawn in many copies.</summary>
        internal string Describe()
        {
            var text = new System.Text.StringBuilder("Scene of the picture\n");
            foreach (var node in nodes.Values)
            {
                if (node.materials == null) continue;
                foreach (var material in node.materials)
                {
                    var keywords = material != null ? string.Join(" ", material.shaderKeywords) : "";
                    if (material != null && material.shader.isSupported && node.instances == null && !keywords.Contains("WINDOWS")) continue;
                    var shown = node.instances == null ? "" : $"{node.instanceCount} copies, first {node.instances[0].GetColumn(3)} size {node.instances[0].lossyScale}";
                    text.AppendLine($"  {node.data.id} {node.data.name} visible {Visible(node)} vertices {node.mesh.vertexCount} box {node.mesh.bounds} {shown} " +
                        (material == null ? "NO MATERIAL" : $"{material.shader.name} supported {material.shader.isSupported} [{keywords}] queue {material.renderQueue} cutoff {material.GetFloat("_Cutoff")} map {material.GetTexture("_BaseMap")}"));
                }
            }
#if UNITY_EDITOR
            foreach (var shader in new HashSet<Shader>(System.Linq.Enumerable.Select(System.Linq.Enumerable.Where(
                System.Linq.Enumerable.SelectMany(nodes.Values, node => node.materials ?? new Material[0]), material => material != null), material => material.shader)))
                foreach (var message in UnityEditor.ShaderUtil.GetShaderMessages(shader))
                    if (message.severity == UnityEditor.Rendering.ShaderCompilerMessageSeverity.Error)
                        text.AppendLine($"  {shader.name}: {message.message} {message.file} {message.line}");
#endif
            return text.ToString();
        }

        internal void Draw(Camera only = null)
        {
            var eye = only != null ? only : camera;
            foreach (var node in sprites)
                if (Visible(node)) node.game.transform.rotation = eye.transform.rotation;
            foreach (var node in instanced)
            {
                if (!Visible(node)) continue;
                if (node.emitterFeet != null) AimEmitters(node, eye);
                for (var slot = 0; slot < node.materials.Length; slot++)
                {
                    var material = node.materials[slot];
                    if (material == null) continue;
                    var parameters = new RenderParams(material) { camera = only, receiveShadows = true };
                    for (var start = 0; start < node.instanceCount; start += Batch)
                    {
                        parameters.matProps = node.batchProperties[start / Batch];
                        UnityEngine.Graphics.RenderMeshInstanced(parameters, node.mesh, slot, node.instances,
                            Mathf.Min(Batch, node.instanceCount - start), start);
                    }
                }
            }
        }
    }
}

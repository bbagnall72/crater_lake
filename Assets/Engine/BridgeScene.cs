using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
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
            internal Mesh mesh;
            internal Renderer renderer;
            internal Material[] materials;
            internal Matrix4x4[] localInstances, instances;
            internal MaterialPropertyBlock[] batchProperties;
            internal byte[] boneIDs;
            internal bool visible;
        }

        private const int Batch = 128;
        private readonly Dictionary<int, Node> nodes = new();
        private readonly Dictionary<int, BridgeMesh> shapes = new();
        private readonly List<Node> instanced = new();
        private readonly List<Node> lights = new();
        private readonly BridgeLook look;
        private readonly Camera camera;
        private readonly Transform rig;
        private readonly bool proof;
        private readonly RoadsideArt roadside;
        private int cameraID, rigID;

        internal BridgeScene(Camera camera, Transform rig, BridgeLook look, bool proof, RoadsideArt roadside)
        {
            this.look = look;
            this.camera = camera;
            this.rig = rig;
            this.proof = proof;
            this.roadside = roadside;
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
                node.mesh = MeshFor(node, shape);
                if (node.renderer is MeshRenderer) node.game.GetComponent<MeshFilter>().sharedMesh = node.mesh;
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
                if (node.finish == RoadsideArt.Finish.TrimmedWood) roadside.Show(false);
                instanced.Remove(node);
                lights.Remove(node);
                if (node.mesh != null && !node.shape.Owns(node.mesh)) Object.Destroy(node.mesh);
                if (node.game != null) Object.Destroy(node.game);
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
            node.finish = roadside != null ? RoadsideArt.Find(data.name) : RoadsideArt.Finish.Bridge;
            if (node.finish == RoadsideArt.Finish.Hide) return;
            if (data.kind == "PerspectiveCamera")
            {
                cameraID = data.id;
                rigID = data.parent;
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
            if (node.materials == null || !Same(previous?.materials, data.materials) || node.materials.Length != node.mesh.subMeshCount)
            {
                node.materials = new Material[node.mesh.subMeshCount];
                for (var i = 0; i < node.materials.Length; i++)
                {
                    var slot = node.materials.Length == 1 ? 0 : shape.Groups[i].materialIndex;
                    node.materials[i] = look.Get(data.materials[Mathf.Clamp(slot, 0, data.materials.Length - 1)], node.finish);
                }
            }

            if (data.instances?.matrices != null)
            {
                var count = data.instances.count;
                if (node.instances == null) instanced.Add(node);
                node.localInstances = new Matrix4x4[count];
                node.instances = new Matrix4x4[count];
                node.batchProperties = new MaterialPropertyBlock[(count + Batch - 1) / Batch];
                var matrices = blobs[data.instances.matrices.blob];
                for (var i = 0; i < count; i++) node.localInstances[i] = Space.Matrix(matrices, i * 16);
                if (data.instances.colors != null)
                {
                    var colors = blobs[data.instances.colors.blob];
                    for (var b = 0; b < node.batchProperties.Length; b++)
                    {
                        var tints = new Vector4[Batch];
                        for (var i = 0; i < Batch && b * Batch + i < count; i++)
                        {
                            var at = (b * Batch + i) * 12;
                            tints[i] = new Vector4(System.BitConverter.ToSingle(colors, at),
                                System.BitConverter.ToSingle(colors, at + 4), System.BitConverter.ToSingle(colors, at + 8), 1);
                        }
                        var block = new MaterialPropertyBlock();
                        block.SetVectorArray("_InstanceTint", tints);
                        node.batchProperties[b] = block;
                    }
                }
                MoveInstances(node);
                return;
            }

            var game = Ensure(node);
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
                game.GetComponent<MeshFilter>().sharedMesh = node.mesh;
            }
            node.renderer.sharedMaterials = node.materials;
            node.renderer.sortingOrder = data.order;
            roadside?.Dress(node.finish, node.renderer, node.mesh.bounds);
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
            node.game.SetActive(node.visible);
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
            if (node.finish == RoadsideArt.Finish.BrowserLight) return;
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
            if (light.type == LightType.Directional) RenderSettings.sun = light;
            roadside?.Dress(node.finish, light, d.intensity);
        }

        internal void Commit(double[] packet, int count, int end, bool tracked)
        {
            for (var i = 0; i < count; i++)
            {
                var at = 72 + i * 18;
                var id = (int)packet[at];
                if (!nodes.TryGetValue(id, out var node)) continue;
                node.world = Space.Matrix(packet, at + 2);
                node.visible = packet[at + 1] != 0;
                if (node.finish == RoadsideArt.Finish.TrimmedWood) roadside.Show(node.visible);
                if (node.game != null)
                {
                    Space.Place(node.game.transform, node.world);
                    if (node.game.activeSelf != node.visible) node.game.SetActive(node.visible);
                }
                if (node.instances != null) MoveInstances(node);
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
            for (var i = 0; i < node.instances.Length; i++) node.instances[i] = node.world * node.localInstances[i];
        }

        internal void Draw(Camera only = null)
        {
            foreach (var node in instanced)
            {
                if (!node.visible) continue;
                for (var slot = 0; slot < node.materials.Length; slot++)
                {
                    var material = node.materials[slot];
                    if (material == null) continue;
                    var parameters = new RenderParams(material) { camera = only, receiveShadows = true };
                    for (var start = 0; start < node.instances.Length; start += Batch)
                    {
                        parameters.matProps = node.batchProperties[start / Batch];
                        Graphics.RenderMeshInstanced(parameters, node.mesh, slot, node.instances,
                            Mathf.Min(Batch, node.instances.Length - start), start);
                    }
                }
            }
        }
    }
}

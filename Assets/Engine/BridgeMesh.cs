using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace CraterLake
{
    internal sealed class BridgeMesh
    {
        internal readonly Mesh Mesh = new();
        private Mesh single;
        private bool needsFullRange;
        private int[] fullIndices;
        internal Mesh Single => !needsFullRange ? Mesh : single ??= Combine();
        internal void Dispose()
        {
            UnityEngine.Object.Destroy(Mesh);
            if (single != null) UnityEngine.Object.Destroy(single);
        }

        internal bool Owns(Mesh mesh) => mesh == Mesh || mesh == single;
        internal Slice[] Groups { get; private set; }
        internal MeshTopology Topology { get; private set; }

        private readonly struct Values
        {
            private readonly AttributeData data;
            private readonly byte[] bytes;
            private readonly int width, stride;
            internal int Count => data == null ? 0 : bytes.Length / (width * stride);

            internal Values(AttributeData data, List<byte[]> blobs)
            {
                this.data = data;
                bytes = data == null ? null : blobs[data.array.blob];
                stride = data == null ? 1 : data.stride > 0 ? data.stride : data.size;
                width = data?.array.type switch
                {
                    "Float64Array" => 8,
                    "Float32Array" or "Uint32Array" or "Int32Array" => 4,
                    "Uint16Array" or "Int16Array" => 2,
                    _ => 1,
                };
            }

            internal float Get(int i, int component)
            {
                if (data == null || component >= data.size) return component == 3 ? 1 : 0;
                var at = (i * stride + data.offset + component) * width;
                return data.array.type switch
                {
                    "Float64Array" => (float)BitConverter.ToDouble(bytes, at),
                    "Float32Array" => BitConverter.ToSingle(bytes, at),
                    "Uint32Array" => BitConverter.ToUInt32(bytes, at),
                    "Int32Array" => BitConverter.ToInt32(bytes, at),
                    "Uint16Array" => BitConverter.ToUInt16(bytes, at) / (data.normalized ? 65535f : 1f),
                    "Int16Array" => Mathf.Max(data.normalized ? -1 : short.MinValue,
                        BitConverter.ToInt16(bytes, at) / (data.normalized ? 32767f : 1f)),
                    "Int8Array" => Mathf.Max(data.normalized ? -1 : sbyte.MinValue,
                        (sbyte)bytes[at] / (data.normalized ? 127f : 1f)),
                    _ => bytes[at] / (data.normalized ? 255f : 1f),
                };
            }

            internal Vector3 Point(int i) => Space.Point(Get(i, 0), Get(i, 1), Get(i, 2));
            internal int Index(int i) => data == null ? i :
                data.array.type == "Uint32Array" ? checked((int)BitConverter.ToUInt32(bytes, i * 4)) : (int)Get(i, 0);
        }

        internal void Load(ShapeData data, List<byte[]> blobs)
        {
            var attributes = data.attributes;
            var position = new Values(attributes.position, blobs);
            if (data.topology == "Points" && attributes.wide != null)
            {
                LoadHaloes(position, new Values(attributes.wide, blobs), data.range);
                return;
            }
            Mesh.Clear(false);
            if (single != null) UnityEngine.Object.Destroy(single);
            single = null;
            var count = position.Count;
            Mesh.indexFormat = count > ushort.MaxValue ? IndexFormat.UInt32 : IndexFormat.UInt16;
            Mesh.vertices = Points(attributes.position, null);
            Mesh.normals = Points(attributes.normal, null);
            SetUv(0, attributes.uv);
            SetUv(1, attributes.uv1);
            SetUv(2, attributes.uv2);
            SetEffectUv(3, attributes.spot ?? attributes.gloss);
            SetEffectUv(4, attributes.pane);
            SetEffectUv(5, attributes.way);
            SetEffectUv(6, attributes.look);
            if (attributes.color != null)
            {
                var colors = new Values(attributes.color, blobs);
                var values = new Color[count];
                for (var i = 0; i < count; i++)
                    values[i] = new Color(colors.Get(i, 0), colors.Get(i, 1), colors.Get(i, 2), colors.Get(i, 3));
                Mesh.colors = values;
            }
            if (attributes.tangent != null)
            {
                var tangents = new Values(attributes.tangent, blobs);
                var values = new Vector4[count];
                for (var i = 0; i < count; i++)
                    values[i] = new Vector4(tangents.Get(i, 0), tangents.Get(i, 1), -tangents.Get(i, 2), -tangents.Get(i, 3));
                Mesh.tangents = values;
            }
            if (attributes.skinIndex != null && attributes.skinWeight != null)
            {
                var bones = new Values(attributes.skinIndex, blobs);
                var weights = new Values(attributes.skinWeight, blobs);
                var values = new BoneWeight[count];
                for (var i = 0; i < count; i++)
                    values[i] = new BoneWeight
                    {
                        boneIndex0 = (int)bones.Get(i, 0), boneIndex1 = (int)bones.Get(i, 1),
                        boneIndex2 = (int)bones.Get(i, 2), boneIndex3 = (int)bones.Get(i, 3),
                        weight0 = weights.Get(i, 0), weight1 = weights.Get(i, 1),
                        weight2 = weights.Get(i, 2), weight3 = weights.Get(i, 3),
                    };
                Mesh.boneWeights = values;
            }

            var index = new Values(data.index, blobs);
            var end = data.index == null ? count : index.Count;
            Groups = (data.groups?.Length ?? 0) == 0 ? new[] { new Slice { count = end } } : data.groups;
            Mesh.subMeshCount = Groups.Length;
            Topology = data.topology switch
            {
                "Line" => MeshTopology.LineStrip,
                "LineLoop" or "LineSegments" => MeshTopology.Lines,
                "Points" => MeshTopology.Points,
                _ => MeshTopology.Triangles,
            };
            var fullStart = Math.Min(end, Math.Max(0, data.range.start));
            var fullEnd = (int)Math.Min(end, (long)data.range.start + data.range.count);
            needsFullRange = Groups.Length != 1 || Groups[0].start > fullStart ||
                (long)Groups[0].start + Groups[0].count < fullEnd;
            fullIndices = needsFullRange ? Indices(fullStart, fullEnd) : null;
            for (var group = 0; group < Groups.Length; group++)
            {
                var slice = Groups[group];
                var first = Math.Max(slice.start, data.range.start);
                var last = (int)Math.Min(end, Math.Min((long)slice.start + slice.count, (long)data.range.start + data.range.count));
                Mesh.SetIndices(Indices(first, last), Topology, group, false);
            }
            Mesh.RecalculateBounds();
            if (data.treeCard)
            {
                var bounds = Mesh.bounds;
                var radius = bounds.extents.x;
                bounds.extents = new Vector3(radius, bounds.extents.y, radius);
                Mesh.bounds = bounds;
            }
            var morph = data.morph;
            var targets = Math.Max(morph?.position?.Length ?? 0, Math.Max(morph?.normal?.Length ?? 0, morph?.tangent?.Length ?? 0));
            for (var i = 0; i < targets; i++)
                Mesh.AddBlendShapeFrame("Morph " + i, 100,
                    Points(Target(morph.position, i), attributes.position, true),
                    Points(Target(morph.normal, i), attributes.normal, true),
                    Points(Target(morph.tangent, i), attributes.tangent, true));

            int[] Indices(int first, int last)
            {
                var length = Math.Max(0, last - first);
                if (data.topology == "LineLoop")
                {
                    var loop = new int[length * 2];
                    for (var i = 0; i < length; i++)
                    {
                        loop[i * 2] = index.Index(first + i);
                        loop[i * 2 + 1] = index.Index(first + (i + 1) % length);
                    }
                    return loop;
                }
                var stride = Topology == MeshTopology.Triangles ? 3 : Topology == MeshTopology.Lines ? 2 : 1;
                var indices = new int[length / stride * stride];
                for (var i = 0; i < indices.Length; i += stride)
                {
                    for (var j = 0; j < stride; j++) indices[i + j] = index.Index(first + i + j);
                    if (stride == 3) (indices[i + 1], indices[i + 2]) = (indices[i + 2], indices[i + 1]);
                }
                return indices;
            }

            Vector3[] Points(AttributeData source, AttributeData origin, bool morphFrame = false)
            {
                if (source == null) return morphFrame ? new Vector3[count] : Array.Empty<Vector3>();
                var from = new Values(source, blobs);
                var basis = new Values(origin, blobs);
                var result = new Vector3[count];
                for (var i = 0; i < count; i++)
                    result[i] = from.Point(i) - (origin != null && !data.relativeMorphs ? basis.Point(i) : Vector3.zero);
                return result;
            }

            void SetEffectUv(int channel, AttributeData source)
            {
                if (source == null) return;
                var from = new Values(source, blobs);
                var values = new Vector3[count];
                for (var i = 0; i < count; i++) values[i] = new Vector3(from.Get(i, 0), from.Get(i, 1), from.Get(i, 2));
                Mesh.SetUVs(channel, values);
            }

            void SetUv(int channel, AttributeData source)
            {
                if (source == null) return;
                var from = new Values(source, blobs);
                var values = new Vector2[count];
                for (var i = 0; i < count; i++) values[i] = new Vector2(from.Get(i, 0), from.Get(i, 1));
                Mesh.SetUVs(channel, values);
            }
        }

        private Vector3[] haloCenters, haloCorners;

        private void LoadHaloes(Values position, Values widths, Slice range)
        {
            var start = Mathf.Clamp(range.start, 0, position.Count);
            var count = (int)Math.Min(position.Count - start, (long)Math.Max(0, range.count));
            var resized = haloCenters == null || haloCenters.Length != count * 4;
            if (resized)
            {
                if (haloCenters == null) Mesh.MarkDynamic();
                Mesh.Clear(false);
                haloCenters = new Vector3[count * 4];
                haloCorners = new Vector3[count * 4];
                Mesh.indexFormat = haloCenters.Length > ushort.MaxValue ? IndexFormat.UInt32 : IndexFormat.UInt16;
            }

            var bounds = new Bounds();
            for (var i = 0; i < count; i++)
            {
                var center = position.Point(start + i);
                var width = widths.Get(start + i, 0);
                var extent = Vector3.one * (width * Mathf.Sqrt(2) + Mathf.Min(.35f, width * .6f));
                if (i == 0) bounds = new Bounds(center, Vector3.zero);
                bounds.Encapsulate(center - extent);
                bounds.Encapsulate(center + extent);
                for (var j = 0; j < 4; j++)
                {
                    haloCenters[i * 4 + j] = center;
                    haloCorners[i * 4 + j] = new Vector3(j < 2 ? -1 : 1, (j & 1) == 0 ? -1 : 1, width);
                }
            }
            Mesh.vertices = haloCenters;
            Mesh.SetUVs(3, haloCorners);
            if (resized)
            {
                var indices = new int[count * 6];
                for (var i = 0; i < count; i++)
                {
                    var v = i * 4;
                    var k = i * 6;
                    indices[k] = v;
                    indices[k + 1] = v + 1;
                    indices[k + 2] = v + 2;
                    indices[k + 3] = v + 2;
                    indices[k + 4] = v + 1;
                    indices[k + 5] = v + 3;
                }
                Groups = new[] { new Slice { count = indices.Length } };
                Topology = MeshTopology.Triangles;
                Mesh.SetIndices(indices, Topology, 0, false);
            }
            Mesh.bounds = bounds;
        }

        private Mesh Combine()
        {
            var result = UnityEngine.Object.Instantiate(Mesh);
            result.subMeshCount = 1;
            result.SetIndices(fullIndices, Topology, 0, false);
            return result;
        }

        private static AttributeData Target(AttributeData[] targets, int i) =>
            targets != null && i < targets.Length ? targets[i] : null;
    }
}

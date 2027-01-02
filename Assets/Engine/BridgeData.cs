using System;
using System.Collections.Generic;
using System.Reflection;
using UnityEngine;

namespace CraterLake
{
    /// <summary>JsonUtility fills in what the game left out with empty objects, so that what was given says so.</summary>
    [Serializable] internal class Part { [UnityEngine.Scripting.Preserve] public bool given; }

    internal static class Json
    {
        private static readonly Dictionary<Type, FieldInfo[]> fields = new();

        /// <summary>Reads a message. Objects, lists and texts that were left out or empty are null.</summary>
        internal static T Read<T>(string json) where T : Part
        {
            var value = JsonUtility.FromJson<T>(json);
            Prune(value);
            return value;
        }

        private static void Prune(Part part)
        {
            var type = part.GetType();
            if (!fields.TryGetValue(type, out var known))
                fields[type] = known = type.GetFields(BindingFlags.Instance | BindingFlags.Public);
            foreach (var field in known)
            {
                if (field.FieldType.IsValueType) continue;
                switch (field.GetValue(part))
                {
                    case string { Length: 0 }:
                    case Array { Length: 0 }:
                    case Part { given: false }:
                        field.SetValue(part, null);
                        break;
                    case Part inner:
                        Prune(inner);
                        break;
                    case Part[] list:
                        foreach (var item in list) Prune(item);
                        break;
                }
            }
        }
    }

    [Serializable] internal sealed class BlobRef : Part { public int blob; public string type; }
    [Serializable] internal sealed class AttributeData : Part
    {
        public BlobRef array;
        public int size, stride, offset;
        public bool normalized;
    }
    [Serializable] internal sealed class Attributes : Part
    {
        public AttributeData position, normal, uv, uv1, uv2, color, tangent, skinIndex, skinWeight;
        public AttributeData spot, pane, way, look, gloss, wide;
    }
    [Serializable] internal sealed class Slice : Part { public int start, count, materialIndex; }
    [Serializable] internal sealed class MorphData : Part { public AttributeData[] position, normal, tangent; }
    [Serializable] internal sealed class ShapeData : Part
    {
        public Attributes attributes;
        public string topology;
        public AttributeData index;
        public Slice[] groups;
        public Slice range;
        public MorphData morph;
        public bool relativeMorphs, treeCard;
    }
    [Serializable] internal sealed class LightData : Part
    {
        public float[] color, ground, targetPosition;
        public float intensity, distance, decay, angle, penumbra;
        public int target;
    }
    [Serializable] internal sealed class InstanceData : Part
    {
        public int count;
        public BlobRef matrices, colors, cells;
    }
    [Serializable] internal sealed class SkinData : Part { public BlobRef bones, inverses, bind; }
    [Serializable] internal sealed class EmitterData : Part { public int count; public BlobRef feet, looks; }
    [Serializable] internal sealed class SceneData : Part
    {
        public int id, parent, shape, order, roadsideFirstIndex;
        public bool held, castShadow, receiveShadow;
        public int[] materials;
        public string name, kind;
        public LightData light;
        public InstanceData instances;
        public EmitterData emitters;
        public SkinData skin;
        public float[] morph, viewRange;
    }
    [Serializable] internal sealed class EnvironmentData : Part
    {
        public string area;
        public float[] background;
        public FogData fog;
    }
    [Serializable] internal sealed class NightData : Part { public float[] values; public int light, side; }
    [Serializable] internal sealed class FogData : Part { public float[] color; public float near, far, density; }
    [Serializable] internal sealed class ReleasedData : Part { public int[] shapes, materials, pictures; }
    [Serializable] internal sealed class PictureView : Part
    {
        public double[] matrix;
        public float fov, aspect, near, far;
    }
    [Serializable] internal sealed class SceneChanges : Part { public SceneData[] added, updated; public int[] removed; }
    [Serializable] internal sealed class Maps : Part
    {
        public int map, alphaMap, normalMap, emissiveMap, aoMap, roughnessMap, metalnessMap, texture, tMap, atlas;
        public int plate, upperClouds, moon, clouds, fine, behind;
    }
    [Serializable] internal sealed class SurfaceData : Part
    {
        public string kind, name, effect;
        public float[] color, emissive, effectValues;
        public Maps maps;
        public float night, opacity, alphaTest, roughness, metalness;
        public int side, blending;
        public bool fog, transparent, visible, vertexColors, depthWrite, depthTest;
    }
    [Serializable] internal sealed class PanelStyle : Part
    {
        public float width, height, line;
        public string ink, paper;
        public bool handwritten, centred;
    }
    [Serializable] internal sealed class PanelData : Part { public string text; public PanelStyle look; }
    [Serializable] internal sealed class PictureData : Part
    {
        public string path, colorSpace;
        public BlobRef bytes, pixels;
        public int width, height, channel;
        public int[] wrap;
        public float[] offset, repeat, center;
        public float rotation;
        public bool flipY, target;
        public PanelData text;
        public DrawCommand[] drawing;
    }
    [Serializable] internal sealed class DrawCommand : Part
    {
        public string op, key, text;
        public float[] points;
        public int gradient, source;
    }
    [Serializable] internal sealed class AmbienceData : Part { public float filter, wobble, tone; }
    [Serializable] internal sealed class SynthData : Part { public float noise, tone, end, seconds; }
    [Serializable] internal sealed class SoundData : Part
    {
        public string kind, file, effect;
        public float duration, offset, loud, pitch, reach, wall, rolloff;
        public bool loop, outdoors;
        public int follow;
        public float[] position, region;
        public AmbienceData ambience;
        public SynthData synth;
    }

    // All incoming values share this reflection across Z, including matrices in column order.
    internal static class Space
    {
        internal static Vector3 Point(float x, float y, float z) => new(x, y, -z);
        internal static Vector3 Point(float[] p) => Point(p[0], p[1], p[2]);
        internal static Color Color(float[] c, float alpha = 1) =>
            c == null || c.Length < 3 ? new Color(1, 1, 1, alpha) : new Color(c[0], c[1], c[2], alpha);
        internal static Matrix4x4 Matrix(double[] values, int start)
        {
            var matrix = new Matrix4x4();
            for (var i = 0; i < 16; i++)
                matrix[i] = (float)values[start + i] * Sign(i);
            return matrix;
        }
        internal static Matrix4x4 Matrix(byte[] values, int start)
        {
            var matrix = new Matrix4x4();
            for (var i = 0; i < 16; i++)
                matrix[i] = BitConverter.ToSingle(values, (start + i) * 4) * Sign(i);
            return matrix;
        }
        private static int Sign(int i) => ((i & 3) == 2) ^ (i / 4 == 2) ? -1 : 1;

        internal static void Place(Transform transform, Matrix4x4 matrix)
        {
            // Matrix4x4.rotation is wrong for mirrored things such as the right hand, so this is done by hand.
            var (x, y, z) = ((Vector3)matrix.GetColumn(0), (Vector3)matrix.GetColumn(1), (Vector3)matrix.GetColumn(2));
            var scale = new Vector3(x.magnitude, y.magnitude, z.magnitude);
            if (Vector3.Dot(Vector3.Cross(x, y), z) < 0) scale.x = -scale.x;
            var turn = scale.y > 1e-7f && scale.z > 1e-7f ? Quaternion.LookRotation(z / scale.z, y / scale.y) : Quaternion.identity;
            transform.SetPositionAndRotation(matrix.GetColumn(3), turn);
            transform.localScale = scale;
        }

        /// <summary>Places must survive the way through a Transform, mirrored ones too. Run by the picture test.</summary>
        internal static void Check()
        {
            var probe = new GameObject("Probe").transform;
            foreach (var mirror in new[] { 1f, -1f })
            foreach (var turn in new[] { Quaternion.identity, Quaternion.Euler(20, 130, -65), Quaternion.Euler(-80, 10, 170) })
            {
                var wanted = Matrix4x4.TRS(new Vector3(1, 2, 3), turn, new Vector3(1.2f, .8f, .9f)) * Matrix4x4.Scale(new Vector3(1, mirror, 1));
                Place(probe, wanted);
                var got = probe.localToWorldMatrix;
                for (var i = 0; i < 16; i++)
                    if (Mathf.Abs(got[i] - wanted[i]) > 1e-4f) throw new Exception($"A mirrored thing is misplaced: {got} instead of {wanted}");
            }
            UnityEngine.Object.Destroy(probe.gameObject);
        }

        internal static void Pose(double[] values, int at, Vector3 position, Quaternion rotation)
        {
            values[at] = 1;
            values[at + 1] = position.x;
            values[at + 2] = position.y;
            values[at + 3] = -position.z;
            values[at + 4] = -rotation.x;
            values[at + 5] = -rotation.y;
            values[at + 6] = rotation.z;
            values[at + 7] = rotation.w;
        }
    }
}

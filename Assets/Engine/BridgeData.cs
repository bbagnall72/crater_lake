using System;
using UnityEngine;

namespace CraterLake
{
    [Serializable] internal sealed class BlobRef { public int blob; public string type; }
    [Serializable] internal sealed class AttributeData
    {
        public BlobRef array;
        public int size, stride, offset;
        public bool normalized;
    }
    [Serializable] internal sealed class Attributes
    {
        public AttributeData position, normal, uv, uv1, uv2, color, tangent, skinIndex, skinWeight;
    }
    [Serializable] internal sealed class Slice { public int start, count, materialIndex; }
    [Serializable] internal sealed class MorphData { public AttributeData[] position, normal, tangent; }
    [Serializable] internal sealed class ShapeData
    {
        public Attributes attributes;
        public string topology;
        public AttributeData index;
        public Slice[] groups;
        public Slice range;
        public MorphData morph;
        public bool relativeMorphs;
    }
    [Serializable] internal sealed class LightData
    {
        public float[] color, ground, targetPosition;
        public float intensity, distance, decay, angle, penumbra;
        public int target;
    }
    [Serializable] internal sealed class InstanceData
    {
        public int count;
        public BlobRef matrices, colors;
    }
    [Serializable] internal sealed class SkinData { public BlobRef bones, inverses, bind; }
    [Serializable] internal sealed class SceneData
    {
        public int id, parent, shape, order;
        public int[] materials;
        public string name, kind;
        public LightData light;
        public InstanceData instances;
        public SkinData skin;
        public float[] morph;
    }
    [Serializable] internal sealed class SceneChanges { public SceneData[] added, updated; public int[] removed; }
    [Serializable] internal sealed class Maps
    {
        public int map, alphaMap, normalMap, emissiveMap, aoMap, roughnessMap, metalnessMap, texture, tMap, atlas;
    }
    [Serializable] internal sealed class SurfaceData
    {
        public string kind, name;
        public float[] color, emissive;
        public Maps maps;
        public float opacity, alphaTest, roughness, metalness;
        public int side, blending;
        public bool transparent, visible, vertexColors, depthWrite, depthTest;
    }
    [Serializable] internal sealed class PanelStyle
    {
        public float width, height, line;
        public string ink, paper;
        public bool handwritten, centred;
    }
    [Serializable] internal sealed class PanelData { public string text; public PanelStyle look; }
    [Serializable] internal sealed class PictureData
    {
        public string path, colorSpace;
        public BlobRef bytes, pixels;
        public int width, height, channel;
        public int[] wrap;
        public float[] offset, repeat, center;
        public float rotation;
        public bool flipY;
        public PanelData text;
        public DrawCommand[] drawing;
    }
    [Serializable] internal sealed class DrawCommand
    {
        public string op, key, text;
        public float[] points;
        public int gradient, source;
    }
    [Serializable] internal sealed class AmbienceData { public float filter, wobble, tone; }
    [Serializable] internal sealed class SynthData { public float noise, tone, end, seconds; }
    [Serializable] internal sealed class SoundData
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
            transform.SetPositionAndRotation(matrix.GetColumn(3), matrix.rotation);
            transform.localScale = matrix.lossyScale;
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

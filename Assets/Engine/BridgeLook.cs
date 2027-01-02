using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace CraterLake
{
    internal sealed class BridgeLook
    {
        private sealed class Surface
        {
            internal Material material, noNormal;
            internal SurfaceData data;
            internal readonly Dictionary<RoadsideArt.Finish, Material> roadside = new();
        }

        private sealed class Picture
        {
            internal Texture2D texture;
            internal PictureData data;
        }

        private readonly Dictionary<int, Surface> surfaces = new();
        private readonly Dictionary<int, Picture> pictures = new();
        private readonly Shader[] shaders;
        private readonly BridgeCanvas canvas = new();

        private readonly RoadsideArt roadside;

        internal BridgeLook(Shader[] shaders, RoadsideArt roadside)
        {
            this.shaders = shaders;
            this.roadside = roadside;
        }

        internal Material Get(int id, RoadsideArt.Finish finish, bool normals)
        {
            if (!surfaces.TryGetValue(id, out var surface)) return null;
            if (roadside == null || finish == RoadsideArt.Finish.Bridge)
            {
                if (normals || (surface.data.maps?.normalMap ?? 0) == 0) return surface.material;
                if (surface.noNormal == null)
                {
                    surface.noNormal = new Material(surface.material);
                    surface.noNormal.DisableKeyword("_NORMALMAP");
                }
                return surface.noNormal;
            }
            if (!surface.roadside.TryGetValue(finish, out var material))
            {
                material = roadside.Make(finish);
                surface.roadside.Add(finish, material);
                RoadsideArt.Copy(finish, surface.material, material, surface.data);
            }
            return material;
        }

        internal void SetSurface(int id, SurfaceData data)
        {
            if (!surfaces.TryGetValue(id, out var surface))
            {
                surface = new Surface();
                surfaces.Add(id, surface);
            }
            var lit = data.kind == "MeshStandardMaterial" || data.kind == "MeshPhysicalMaterial" ||
                data.kind == "MeshLambertMaterial" || data.kind == "MeshPhongMaterial";
            var shader = !data.visible || data.vertexColors || !data.depthTest || data.kind == "ShaderMaterial" ||
                data.blending == 2 || data.blending == 4 || !data.depthWrite || data.side == 1 ? shaders[0] :
                !lit ? shaders[3] : data.kind == "MeshStandardMaterial" || data.kind == "MeshPhysicalMaterial" ? shaders[1] : shaders[2];
            if (surface.material == null) surface.material = new Material(shader) { enableInstancing = true };
            surface.material.shader = shader;
            surface.data = data;
            var m = surface.material;
            m.name = data.name;
            // Unity takes colours of materials as sRGB, except those marked HDR.
            m.SetColor("_BaseColor", Space.Color(data.color, data.visible ? data.opacity : 0).gamma);
            m.SetColor("_EmissionColor", Space.Color(data.emissive, 1) * (data.emissive == null || data.emissive.Length == 0 ? 0 : 1));
            m.SetFloat("_Lit", lit ? 1 : 0);
            m.SetFloat("_Vertex", data.vertexColors ? 1 : 0);
            m.SetFloat("_Cutoff", Mathf.Max(data.alphaTest, data.visible ? 0 : 1));
            m.SetFloat("_AlphaToMask", data.alphaTest > 0 && !data.transparent ? 1 : 0);
            m.SetFloat("_Cull", data.side == 2 ? 0 : data.side == 1 ? 1 : 2);
            m.SetFloat("_Surface", data.transparent ? 1 : 0);
            m.SetFloat("_Smoothness", 1 - data.roughness);
            m.SetFloat("_Metallic", data.metalness);
            // three.js numbers: 2 adds, 4 multiplies (the coloured lenses over the lamps).
            var src = data.blending == 4 ? BlendMode.DstColor : data.transparent ? BlendMode.SrcAlpha : BlendMode.One;
            var dst = data.blending == 4 ? BlendMode.Zero : data.blending == 2 ? BlendMode.One : data.transparent ? BlendMode.OneMinusSrcAlpha : BlendMode.Zero;
            m.SetFloat("_Src", (float)src); m.SetFloat("_SrcBlend", (float)src);
            m.SetFloat("_Dst", (float)dst); m.SetFloat("_DstBlend", (float)dst);
            var depth = data.depthWrite ? 1 : 0;
            m.SetFloat("_Depth", depth); m.SetFloat("_ZWrite", depth);
            m.SetFloat("_Test", data.depthTest ? (float)CompareFunction.LessEqual : (float)CompareFunction.Always);
            m.SetOverrideTag("RenderType", data.transparent ? "Transparent" : data.alphaTest > 0 ? "TransparentCutout" : "Opaque");
            m.renderQueue = data.transparent ? 3000 : data.alphaTest > 0 ? 2450 : 2000;
            Keyword(m, "_SURFACE_TYPE_TRANSPARENT", data.transparent);
            Keyword(m, "_ALPHATEST_ON", data.alphaTest > 0);
            Keyword(m, "_EMISSION", data.emissive != null && data.emissive.Length > 0);
            Attach(surface);
        }

        internal void SetPicture(int id, PictureData data, List<byte[]> blobs, Texture2D file)
        {
            if (!pictures.TryGetValue(id, out var picture))
            {
                picture = new Picture();
                pictures.Add(id, picture);
            }
            var custom = data.drawing != null && data.drawing.Length > 0 || data.text != null || data.pixels != null;
            var linear = data.colorSpace != "srgb";
            if (custom && data.width > 0 && data.height > 0)
            {
                var pixels = data.pixels == null ? null : blobs[data.pixels.blob];
                var format = pixels?.Length == data.width * data.height ? TextureFormat.R8 :
                    pixels?.Length == data.width * data.height * 3 ? TextureFormat.RGB24 : TextureFormat.RGBA32;
                if (picture.texture == null || picture.texture.width != data.width || picture.texture.height != data.height ||
                    picture.texture.format != format)
                    picture.texture = new Texture2D(data.width, data.height, format, data.pixels == null, linear)
                        { filterMode = data.pixels == null ? FilterMode.Trilinear : FilterMode.Bilinear, anisoLevel = data.pixels == null ? 4 : 1 };
                if (pixels != null) picture.texture.LoadRawTextureData(pixels);
                else picture.texture.SetPixels32(canvas.Draw(data));
                picture.texture.Apply(data.pixels == null);
            }
            else if (file != null) picture.texture = file;
            else if (data.bytes != null) picture.texture = Decode(blobs[data.bytes.blob], linear);
            picture.data = data;
            if (picture.texture != null && data.wrap?.Length == 2)
            {
                picture.texture.wrapModeU = Wrap(data.wrap[0]);
                picture.texture.wrapModeV = Wrap(data.wrap[1]);
            }
            foreach (var surface in surfaces.Values)
                if (Base(surface.data.maps) == id || surface.data.maps?.normalMap == id || surface.data.maps?.emissiveMap == id)
                    Attach(surface);
        }

        internal static Texture2D Decode(byte[] bytes, bool linear = false)
        {
            var texture = new Texture2D(2, 2, TextureFormat.RGBA32, true, linear);
            texture.filterMode = FilterMode.Trilinear;
            texture.anisoLevel = 4;
            if (ImageConversion.LoadImage(texture, bytes, true)) return texture;
            Object.Destroy(texture);
            return null;
        }

        private static TextureWrapMode Wrap(int value) => value == 1000 ? TextureWrapMode.Repeat :
            value == 1002 ? TextureWrapMode.Mirror : TextureWrapMode.Clamp;

        private static int Base(Maps maps) => maps == null ? 0 : maps.map != 0 ? maps.map :
            maps.texture != 0 ? maps.texture : maps.tMap != 0 ? maps.tMap : maps.atlas;

        private void Attach(Surface surface)
        {
            var maps = surface.data.maps;
            var m = surface.material;
            if (pictures.TryGetValue(Base(maps), out var picture))
            {
                var d = picture.data;
                var s = d.repeat?.Length == 2 ? new Vector2(d.repeat[0], d.repeat[1]) : Vector2.one;
                var o = d.offset?.Length == 2 ? new Vector2(d.offset[0], d.offset[1]) : Vector2.zero;
                if (!d.flipY && (d.path != null || d.bytes != null))
                {
                    s.y = -s.y;
                    o.y = 1 - o.y;
                }
                var c = d.center?.Length == 2 ? new Vector2(d.center[0], d.center[1]) : Vector2.zero;
                m.SetTexture("_BaseMap", picture.texture);
                m.SetTextureScale("_BaseMap", s);
                m.SetTextureOffset("_BaseMap", o);
                m.SetVector("_Uv", new Vector4(s.x, s.y, o.x, o.y));
                m.SetVector("_UvTurn", new Vector4(Mathf.Cos(d.rotation), Mathf.Sin(d.rotation), c.x, c.y));
            }
            if (maps != null && pictures.TryGetValue(maps.normalMap, out var normal))
            {
                m.SetTexture("_BumpMap", normal.texture);
                Keyword(m, "_NORMALMAP", true);
            }
            if (maps != null && pictures.TryGetValue(maps.emissiveMap, out var emission))
                m.SetTexture("_EmissionMap", emission.texture);
            if (surface.noNormal != null)
            {
                surface.noNormal.shader = m.shader;
                surface.noNormal.CopyPropertiesFromMaterial(m);
                surface.noNormal.DisableKeyword("_NORMALMAP");
            }
            foreach (var finish in surface.roadside)
                RoadsideArt.Copy(finish.Key, m, finish.Value, surface.data);
        }

        private static void Keyword(Material m, string name, bool active)
        {
            if (active) m.EnableKeyword(name); else m.DisableKeyword(name);
        }
    }
}

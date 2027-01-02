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
            internal Texture texture;
            internal PictureData data;
            internal bool owned;
        }

        internal bool Plain { get; set; }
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
            var shader = Plain || data.effect != null || !data.visible || data.vertexColors || !data.depthTest || data.kind == "ShaderMaterial" ||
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
            m.SetFloat("_UseFog", data.fog ? 1 : 0);
            if (shader == shaders[0])
            {
                var tree = data.effect == "treeNear" || data.effect == "treeMiddle" || data.effect == "treeFar";
                Keyword(m, "BRIDGE_TREE_NEAR", data.effect == "treeNear");
                Keyword(m, "BRIDGE_TREE_MIDDLE", data.effect == "treeMiddle");
                Keyword(m, "BRIDGE_TREE_FAR", data.effect == "treeFar");
                Keyword(m, "BRIDGE_WINDOWS", data.effect == "windows");
                Keyword(m, "BRIDGE_WINDOW_SPILL", data.effect == "windowSpill");
                Keyword(m, "BRIDGE_HALO", data.effect == "halo");
                Keyword(m, "BRIDGE_NIGHT", data.night != 0 && (tree || data.effect == null));
                m.SetFloat("_Night", data.night);
                m.SetFloat("_Effect", data.effect switch { "moon" => 1, "dome" => 2, "veil" => 3, "flame" => 4, "smoke" => 5, "mirror" => 6, "eyelids" => 7, _ => 0 });
                Keyword(m, "BRIDGE_EFFECT", m.GetFloat("_Effect") != 0);
            }
            var values = data.effectValues;
            if (values != null)
                m.SetVector("_EffectValues", new Vector4(values[0], values.Length > 1 ? values[1] : 0,
                    values.Length > 2 ? values[2] : 0, values.Length > 3 ? values[3] : 0));
            if (data.effect == "mirror")
            {
                m.SetVector("_MirrorRight", new Vector4(values[4], values[5], -values[6], values[13]));
                m.SetVector("_MirrorUp", new Vector4(values[7], values[8], -values[9], values[14]));
                m.SetVector("_MirrorAway", Space.Point(values[10], values[11], values[12]));
            }
            m.SetFloat("_Vertex", data.vertexColors ? 1 : 0);
            m.SetFloat("_Cutoff", Mathf.Max(data.alphaTest, data.visible ? 0 : 1));
            m.SetFloat("_AlphaToMask", data.alphaTest > 0 && !data.transparent ? 1 : 0);
            m.SetFloat("_Cull", data.side == 2 || data.effect == "veil" || data.effect == "smoke" || data.effect == "eyelids" || data.effect == "halo" ? 0 : data.side == 1 ? 1 : 2);
            m.SetFloat("_Surface", data.transparent ? 1 : 0);
            m.SetFloat("_Smoothness", 1 - data.roughness);
            m.SetFloat("_Metallic", data.metalness);
            // three.js numbers: 2 adds, 4 multiplies (the coloured lenses over the lamps).
            var src = data.blending == 4 ? BlendMode.DstColor : data.effect == "moon" ? BlendMode.One :
                data.transparent ? BlendMode.SrcAlpha : BlendMode.One;
            var dst = data.blending == 4 ? BlendMode.Zero : data.blending == 2 ? BlendMode.One : data.transparent ? BlendMode.OneMinusSrcAlpha : BlendMode.Zero;
            m.SetFloat("_Src", (float)src); m.SetFloat("_SrcBlend", (float)src);
            m.SetFloat("_Dst", (float)dst); m.SetFloat("_DstBlend", (float)dst);
            var depth = data.depthWrite ? 1 : 0;
            m.SetFloat("_Depth", depth); m.SetFloat("_ZWrite", depth);
            m.SetFloat("_Test", data.depthTest ? (float)CompareFunction.LessEqual : (float)CompareFunction.Always);
            m.SetOverrideTag("RenderType", data.transparent ? "Transparent" : data.alphaTest > 0 ? "TransparentCutout" : "Opaque");
            m.renderQueue = data.effect == "dome" ? 1999 : data.effect == "veil" || data.effect == "eyelids" ? 3998 :
                data.transparent ? 3000 : data.alphaTest > 0 ? 2450 : 2000;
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
            var previous = picture.texture;
            var owned = picture.owned;
            var custom = data.drawing != null && data.drawing.Length > 0 || data.text != null || data.pixels != null;
            var linear = data.colorSpace != "srgb";
            if (data.target && data.width > 0 && data.height > 0)
            {
                if (picture.texture is not RenderTexture target || target.width != data.width || target.height != data.height)
                    picture.texture = new RenderTexture(data.width, data.height, 24, RenderTextureFormat.ARGB32);
            }
            else if (custom && data.width > 0 && data.height > 0)
            {
                var pixels = data.pixels == null ? null : blobs[data.pixels.blob];
                var format = pixels?.Length == data.width * data.height ? TextureFormat.R8 :
                    pixels?.Length == data.width * data.height * 3 ? TextureFormat.RGB24 : TextureFormat.RGBA32;
                var texture = picture.texture as Texture2D;
                if (!picture.owned || texture == null || texture.width != data.width || texture.height != data.height || texture.format != format)
                    picture.texture = texture = new Texture2D(data.width, data.height, format, data.pixels == null, linear)
                        { filterMode = data.pixels == null ? FilterMode.Trilinear : FilterMode.Bilinear, anisoLevel = data.pixels == null ? 4 : 1 };
                if (pixels != null) texture.LoadRawTextureData(pixels);
                else texture.SetPixels32(canvas.Draw(data));
                texture.Apply(data.pixels == null);
            }
            else if (file != null) picture.texture = file;
            else if (data.bytes != null) picture.texture = Decode(blobs[data.bytes.blob], linear);
            picture.owned = picture.texture != null && picture.texture != file;
            if (owned && previous != null && previous != picture.texture) Object.Destroy(previous);
            picture.data = data;
            if (picture.texture != null && data.wrap?.Length == 2)
            {
                picture.texture.wrapModeU = Wrap(data.wrap[0]);
                picture.texture.wrapModeV = Wrap(data.wrap[1]);
            }
            foreach (var surface in surfaces.Values)
                if (Base(surface.data.maps) == id || Extra(surface.data.maps) == id ||
                    surface.data.maps?.normalMap == id || surface.data.maps?.emissiveMap == id)
                    Attach(surface);
        }

        private readonly Vector4[] night = new Vector4[22];

        /// <summary>The lights of the night, in the order of Night.writeTo in the game.</summary>
        internal void Night(NightData data)
        {
            for (var i = 0; i < night.Length; i++)
                night[i] = new Vector4(data.values[i * 4], data.values[i * 4 + 1], data.values[i * 4 + 2], data.values[i * 4 + 3]);
            Shader.SetGlobalVectorArray("_NightValues", night);
            if (!pictures.TryGetValue(data.light, out var light) || !pictures.TryGetValue(data.side, out var side)) return;
            Shader.SetGlobalTexture("_NightLamps", light.texture);
            Shader.SetGlobalTexture("_NightSides", side.texture);
            Shader.SetGlobalFloat("_NightFlipped", light.data.flipY ? 0 : 1);
        }

        internal RenderTexture Target(int id) => pictures.TryGetValue(id, out var picture) ? picture.texture as RenderTexture : null;

        internal void Release(int[] materialIds, int[] pictureIds)
        {
            if (materialIds != null) foreach (var id in materialIds)
            {
                if (!surfaces.Remove(id, out var surface)) continue;
                Object.Destroy(surface.material);
                if (surface.noNormal != null) Object.Destroy(surface.noNormal);
                foreach (var material in surface.roadside.Values) Object.Destroy(material);
            }
            if (pictureIds != null) foreach (var id in pictureIds)
            {
                if (!pictures.Remove(id, out var picture) || picture.texture == null) continue;
                if (picture.owned) Object.Destroy(picture.texture);
                else if (!System.Linq.Enumerable.Any(pictures.Values, other => other.texture == picture.texture))
                    Resources.UnloadAsset(picture.texture);
            }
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
            maps.texture != 0 ? maps.texture : maps.tMap != 0 ? maps.tMap : maps.atlas != 0 ? maps.atlas :
            maps.plate != 0 ? maps.plate : maps.moon != 0 ? maps.moon : maps.fine != 0 ? maps.fine :
            maps.behind != 0 ? maps.behind : maps.clouds;
        private static int Extra(Maps maps) => maps == null ? 0 : maps.upperClouds != 0 ? maps.upperClouds : maps.clouds;

        private void Attach(Surface surface)
        {
            var maps = surface.data.maps;
            var m = surface.material;
            if (pictures.TryGetValue(Extra(maps), out var extra)) m.SetTexture("_EffectMap", extra.texture);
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

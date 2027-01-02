using System.Collections.Generic;
using UnityEngine;

namespace CraterLake
{
    public sealed class CampgroundArt : AreaLook
    {
        private enum Surface { Ground, Lake }

        private static readonly Dictionary<string, Surface> Looks = new()
        {
            ["campground_ground"] = Surface.Ground,
            ["campground_lake"] = Surface.Lake,
        };

        [SerializeField] private Material ground, lake;
        private readonly Dictionary<(Material, Surface), Material> dressed = new();

        public override string AreaId => "campground";

        public void Setup(Material groundSurface, Material lakeSurface)
        {
            ground = groundSurface;
            lake = lakeSurface;
        }

        public override void Enter() { }

        public override void Leave()
        {
            foreach (var material in dressed.Values) Destroy(material);
            dressed.Clear();
        }

        private void OnDestroy() => Leave();

        internal static void Dress(AreaLook[] looks, string name, Material[] materials)
        {
            if (name == null || !Looks.TryGetValue(name, out var surface) || materials.Length != 1) return;
            var source = materials[0];
            // The story supplies fresh unlit bridge materials when it returns here in the morning.
            if (source == null || !source.HasProperty("_Night") || source.GetFloat("_Night") == 0) return;
            // The drive previews the same campground meshes before handing them to the next area.
            if (System.Array.Find(looks, look => look is CampgroundArt) is CampgroundArt art)
                materials[0] = art.Get(name, surface, source);
        }

        private Material Get(string name, Surface surface, Material source)
        {
            var key = (source, surface);
            if (!dressed.TryGetValue(key, out var material))
            {
                material = new Material(surface == Surface.Ground ? ground : lake) { name = name };
                dressed.Add(key, material);
            }
            material.SetVector("_Uv", source.GetVector("_Uv"));
            material.SetVector("_UvTurn", source.GetVector("_UvTurn"));
            material.SetTexture("_BaseMap", source.GetTexture("_BaseMap"));
            material.SetColor("_BaseColor", source.GetColor("_BaseColor"));
            material.SetFloat("_Vertex", source.GetFloat("_Vertex"));
            material.SetFloat("_Cull", source.GetFloat("_Cull"));
            return material;
        }
    }
}

using System.IO;
using CraterLake;
using UnityEditor;
using UnityEditor.Build;
using UnityEngine;
using UnityEngine.Rendering;

internal static class CampgroundScene
{
    internal static void Create(GameObject rig)
    {
        var shader = Shader.Find("Crater Lake/Campground");
        if (shader == null || ShaderUtil.ShaderHasError(shader))
            throw new BuildFailedException("Campground surface shader import failed.");

        var ground = Surface(shader, "Campground ground");
        ground.SetTexture("_Relief", Relief());
        var lake = Surface(shader, "Campground lake");
        lake.EnableKeyword("_CAMPGROUND_LAKE");
        lake.SetFloat("_Depth", 0);
        lake.SetFloat("_Src", (float)BlendMode.SrcAlpha);
        lake.SetFloat("_Dst", (float)BlendMode.OneMinusSrcAlpha);
        lake.SetOverrideTag("RenderType", "Transparent");
        lake.renderQueue = (int)RenderQueue.Transparent;
        EditorUtility.SetDirty(ground);
        EditorUtility.SetDirty(lake);
        rig.AddComponent<CampgroundArt>().Setup(ground, lake);
    }

    // Serialized materials retain both local shader variants in the player build.
    private static Material Surface(Shader shader, string name)
    {
        var path = $"{ProofScene.Generated}/{name}.mat";
        var material = AssetDatabase.LoadAssetAtPath<Material>(path);
        if (material != null) return material;
        material = new Material(shader);
        AssetDatabase.CreateAsset(material, path);
        return material;
    }

    private static Texture2D Relief()
    {
        const int size = 512;
        var source = new Texture2D(2, 2, TextureFormat.RGB24, false, true);
        var file = ProofScene.Generated + "/Resources/CraterLakePictures/src/areas/campground/art/fine.png";
        if (!ImageConversion.LoadImage(source, File.ReadAllBytes(file)))
            throw new BuildFailedException("Could not read the campground ground grain.");
        source.wrapMode = TextureWrapMode.Repeat;
        var normals = new Color[size * size];
        for (var y = 0; y < size; y++)
        for (var x = 0; x < size; x++)
        {
            var u = (x + .5f) / size;
            var v = (y + .5f) / size;
            const float step = .5f / size;
            var dx = source.GetPixelBilinear(u - step, v) - source.GetPixelBilinear(u + step, v);
            var dy = source.GetPixelBilinear(u, v - step) - source.GetPixelBilinear(u, v + step);
            // Two tangent-space slopes, packed together. Red grain is gravel, blue is needles and sand.
            normals[y * size + x] = new Color(.5f + dx.r * .8f, .5f + dy.r * .8f,
                .5f + dx.b * .55f, .5f + dy.b * .55f);
        }
        var packed = new Texture2D(size, size, TextureFormat.RGBA32, false, true);
        packed.SetPixels(normals);
        packed.Apply();
        var path = ProofScene.Generated + "/Campground relief.png";
        File.WriteAllBytes(path, packed.EncodeToPNG());
        Object.DestroyImmediate(source);
        Object.DestroyImmediate(packed);
        AssetDatabase.ImportAsset(path, ImportAssetOptions.ForceSynchronousImport);
        var importer = (TextureImporter)AssetImporter.GetAtPath(path);
        importer.sRGBTexture = false;
        importer.mipmapEnabled = true;
        importer.wrapMode = TextureWrapMode.Repeat;
        importer.filterMode = FilterMode.Trilinear;
        importer.anisoLevel = 4;
        var quest = importer.GetPlatformTextureSettings("Android");
        quest.overridden = true;
        quest.maxTextureSize = size;
        quest.format = TextureImporterFormat.ASTC_6x6;
        importer.SetPlatformTextureSettings(quest);
        importer.SaveAndReimport();
        return AssetDatabase.LoadAssetAtPath<Texture2D>(path);
    }
}

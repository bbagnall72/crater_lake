using UnityEditor;
using UnityEditor.Build;
using UnityEngine;
using UnityEngine.Rendering;

/// <summary>The finished mailbox beside the shack door, in Unity only (Brian, 2027-01-01). Five pictures: colour, bumps, metal with gloss, shade.</summary>
internal static class RoadsideMailbox
{
    private const string Art = "Assets/Game/CraterLake/Roadside/Art/Mailbox";

    internal static void Hang(Transform root, Cubemap surroundings)
    {
        var model = AssetDatabase.LoadAssetAtPath<GameObject>(Art + ".glb");
        var lit = Shader.Find("Universal Render Pipeline/Lit");
        if (model == null || lit == null) throw new BuildFailedException("Could not import the mailbox.");
        var mesh = Object.Instantiate(model.GetComponentInChildren<MeshFilter>().sharedMesh);
        mesh.RecalculateTangents();
        Save(mesh, "Mailbox mesh");

        var material = new Material(lit);
        material.SetTexture("_BaseMap", Picture("Color", TextureImporterType.Default, true));
        material.SetTexture("_BumpMap", Picture("Normal", TextureImporterType.NormalMap, false));
        material.SetTexture("_MetallicGlossMap", Picture("Metal", TextureImporterType.Default, false));
        material.SetTexture("_OcclusionMap", Picture("Shade", TextureImporterType.Default, false));
        material.SetFloat("_Smoothness", 1);
        material.EnableKeyword("_NORMALMAP");
        material.EnableKeyword("_METALLICSPECGLOSSMAP");
        material.EnableKeyword("_OCCLUSIONMAP");
        Save(material, "Mailbox paint");

        var box = new GameObject("Mailbox");
        box.transform.SetParent(root, false);
        // Its back lies against the boards between the door and the window. The front looks out from the porch.
        box.transform.SetPositionAndRotation(new Vector3(13.26f, 1.08f, 4.5f), Quaternion.Euler(0, 180, 0));
        box.AddComponent<MeshFilter>().sharedMesh = mesh;
        var renderer = box.AddComponent<MeshRenderer>();
        renderer.sharedMaterial = material;
        renderer.shadowCastingMode = ShadowCastingMode.On;
        renderer.lightProbeUsage = LightProbeUsage.BlendProbes;

        // Metal shows its surroundings. Nothing else stands in this small space.
        var probe = new GameObject("Mailbox surroundings").AddComponent<ReflectionProbe>();
        probe.transform.SetParent(box.transform, false);
        probe.transform.localPosition = new Vector3(0, .21f, 0);
        probe.mode = ReflectionProbeMode.Custom;
        probe.customBakedTexture = surroundings;
        probe.size = new Vector3(.6f, .7f, .5f);
        probe.intensity = .75f;
    }

    private static void Save(Object asset, string name)
    {
        var path = ProofScene.Generated + "/" + name + ".asset";
        AssetDatabase.DeleteAsset(path);
        AssetDatabase.CreateAsset(asset, path);
    }

    private static Texture2D Picture(string name, TextureImporterType type, bool colour)
    {
        var path = Art + name + ".png";
        if (AssetImporter.GetAtPath(path) is not TextureImporter importer)
            throw new BuildFailedException("Missing mailbox picture " + path);
        importer.textureType = type;
        importer.sRGBTexture = colour;
        importer.mipmapEnabled = true;
        importer.maxTextureSize = 1024;
        importer.anisoLevel = 4;
        var quest = importer.GetPlatformTextureSettings("Android");
        quest.overridden = true;
        quest.maxTextureSize = 1024;
        quest.format = TextureImporterFormat.ASTC_6x6;
        importer.SetPlatformTextureSettings(quest);
        importer.SaveAndReimport();
        return AssetDatabase.LoadAssetAtPath<Texture2D>(path);
    }
}

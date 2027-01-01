using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using CraterLake;
using UnityEditor;
using UnityEditor.Build;
using UnityEngine;
using UnityEngine.Rendering;
using Debug = UnityEngine.Debug;

internal static class RoadsideScene
{
    private const string Art = "Assets/Game/CraterLake/Roadside/Art/";
    private const int BakeSeconds = 360;

    internal static UnityBridge.ScenePicture[] ImportPictures()
    {
        const string source = "web/dist-unity/files";
        const string output = ProofScene.Generated + "/Pictures";
        AssetDatabase.DeleteAsset(output);
        var paths = new List<(string game, string asset)>();
        foreach (var file in Directory.EnumerateFiles(source, "*", SearchOption.AllDirectories))
        {
            var extension = Path.GetExtension(file);
            var imported = extension switch
            {
                ".webp" or ".avif" => ".png", // The staging script converts these to PNG.
                ".png" or ".jpg" or ".jpeg" => extension,
                _ => null,
            };
            if (imported == null) continue;
            var game = Path.GetRelativePath(source, file).Replace('\\', '/');
            var asset = output + "/" + Path.ChangeExtension(game, imported);
            Directory.CreateDirectory(Path.GetDirectoryName(asset));
            File.Copy(file, asset, true);
            paths.Add((game, asset));
        }
        AssetDatabase.Refresh(ImportAssetOptions.ForceSynchronousImport);
        var pictures = new List<UnityBridge.ScenePicture>();
        foreach (var (game, asset) in paths)
        {
            var importer = (TextureImporter)AssetImporter.GetAtPath(asset);
            importer.npotScale = TextureImporterNPOTScale.None;
            importer.alphaIsTransparency = true;
            importer.sRGBTexture = !game.Contains("_bumps.");
            // This shared atlas contains the road sign and the painted words on the shack.
            importer.ignoreMipmapLimit = game.EndsWith("/art/sheet.webp", StringComparison.Ordinal);
            importer.GetSourceTextureWidthAndHeight(out var width, out var height);
            var surface = game.Contains("/roadside/art/", StringComparison.Ordinal)
                && (game.Contains("/ground_") || game.EndsWith("/boards.webp") || game.EndsWith("/tin.webp"));
            Configure(importer, 1024, surface ? 8 : 0);
            pictures.Add(new UnityBridge.ScenePicture
            {
                path = game, texture = AssetDatabase.LoadAssetAtPath<Texture2D>(asset), width = width, height = height,
            });
        }
        return pictures.ToArray();
    }

    internal static (GameObject root, Light sun) Create(GameObject rig, Shader shader)
    {
        var wood = Texture<Texture2D>("Wood", anisotropy: 8);
        var grain = Texture<Texture2D>("WoodDetail", linear: true, anisotropy: 8);
        var tin = Texture<Texture2D>("Tin", anisotropy: 8);
        var rust = Texture<Texture2D>("TinDetail", linear: true, anisotropy: 8);
        var ground = Texture<Texture2D>("GroundDetail", linear: true, size: 1024, anisotropy: 8, fine: true);
        var gravel = Texture<Texture2D>("GravelDetail", linear: true, size: 1024, anisotropy: 8, fine: true);
        var day = Texture<Texture2D>("DayBake", linear: true, clamp: true);
        var room = Texture<Texture2D>("RoomBake", linear: true, clamp: true);
        var sky = Texture<Texture2D>("Sky", size: 2048);
        var reflection = Texture<Cubemap>("Reflection", clamp: true);

        var root = new GameObject("Roadside dressing");
        var art = rig.AddComponent<RoadsideArt>();
        var model = AssetDatabase.LoadAssetAtPath<GameObject>(Art + "Shack.glb");
        if (model == null) throw new BuildFailedException("Could not import the Blender shack.");
        var shack = (GameObject)PrefabUtility.InstantiatePrefab(model, root.transform);
        // glTFast reflects X. The bridge reflects Z.
        shack.transform.localRotation = Quaternion.Euler(0, 180, 0);
        var surfaces = shack.GetComponentsInChildren<MeshRenderer>();
        if (surfaces.Length != 2) throw new BuildFailedException("Expected two combined Blender shack surfaces.");
        foreach (var surface in surfaces)
        {
            var mesh = surface.GetComponent<MeshFilter>().sharedMesh;
            if (mesh.uv2.Length != mesh.vertexCount || mesh.name != "Inside" && mesh.name != "Outside")
                throw new BuildFailedException("Missing shack mesh or second UV set for " + mesh.name);
            var inside = mesh.name == "Inside";
            var material = Material(shader, inside ? "Room" : "Shell", inside ? 10 : 9);
            material.SetFloat("_Vertex", 1);
            material.SetTexture("_BaseMap", wood);
            material.SetTexture("_Detail", grain);
            material.SetTexture("_Tin", tin);
            material.SetTexture("_TinDetail", rust);
            material.SetTexture("_Fallback", inside ? room : day);
            material.SetTexture("_Reflection", reflection);
            surface.sharedMaterial = material;
            surface.receiveGI = ReceiveGI.Lightmaps;
            GameObjectUtility.SetStaticEditorFlags(surface.gameObject, StaticEditorFlags.ContributeGI);
        }

        RoadsideMailbox.Hang(root.transform, reflection);

        // The terrain tiles stop at the wheat. A single soil quad backs any gap
        // exposed at a grazing angle, where a sky pixel would make a white seam.
        var soil = Material(shader, "Soil below wheat", 8);
        soil.SetColor("_BaseColor", new Color(.39f, .32f, .20f));
        soil.SetFloat("_Cull", (float)CullMode.Off);
        Cards(root.transform, "Soil below wheat", soil,
            new Vector3(0, -.09f, 256), new Vector3(0, -.09f, -256), Vector3.right * 256, Vector3.right * 256);

        // The parked pickup keeps its full visible mesh. Its body and cab can
        // cast the same broad contact shadow with three silhouette plates.
        var shadow = Material(shader, "Pickup shadow", 13);
        shadow.SetFloat("_Cull", (float)CullMode.Off);
        var pickupShadow = Cards(root.transform, "Pickup shadow", shadow,
            new Vector3(.2f, 1.08f, 3.94f), new Vector3(.2f, 1.19f, .57f), Vector3.right * .79f, Vector3.right * .90f,
            new Vector3(.2f, 1.19f, .57f), new Vector3(.2f, 1.19f, -1.10f), Vector3.right * .90f, Vector3.right * .85f,
            new Vector3(.2f, 1.65f, 2.15f), new Vector3(.2f, 1.65f, .67f), Vector3.right * .73f, Vector3.right * .76f);
        pickupShadow.GetComponent<MeshRenderer>().shadowCastingMode = ShadowCastingMode.ShadowsOnly;

        QualitySettings.anisotropicFiltering = AnisotropicFiltering.Enable;
        RenderSettings.ambientMode = AmbientMode.Trilight;
        RenderSettings.ambientSkyColor = new Color32(154, 173, 200, 255);
        RenderSettings.ambientEquatorColor = new Color32(124, 114, 98, 255);
        RenderSettings.ambientGroundColor = new Color32(103, 84, 63, 255);
        RenderSettings.ambientIntensity = .76f;
        QualitySettings.shadowmaskMode = ShadowmaskMode.DistanceShadowmask;
        var sun = new GameObject("Roadside afternoon").AddComponent<Light>();
        sun.transform.SetParent(root.transform, false);
        sun.transform.rotation = Quaternion.LookRotation(-RoadsideArt.SunDirection);
        sun.type = LightType.Directional;
        sun.color = new Color32(255, 230, 191, 255);
        sun.intensity = 1.48f;
        sun.bounceIntensity = 1.1f;
        sun.shadows = LightShadows.Soft;
        sun.shadowBias = .031f;
        sun.shadowNormalBias = .14f;
        sun.lightmapBakeType = LightmapBakeType.Mixed;
        RenderSettings.sun = sun;

        var points = new List<Vector3>();
        foreach (var x in new[] { 9.25f, 11.1f, 12.6f, 14.95f })
            foreach (var z in new[] { 5.2f, 7.3f, 9.55f })
                foreach (var y in new[] { .52f, 1.46f, 2.37f })
                    points.Add(new Vector3(x, y, z));
        foreach (var x in new[] { -7f, 1f, 8.15f, 16.25f })
            foreach (var z in new[] { -8f, 1.9f, 11f })
                foreach (var y in new[] { .45f, 2.35f })
                    points.Add(new Vector3(x, y, z));
        root.AddComponent<LightProbeGroup>().probePositions = points.ToArray();

        var shafts = Material(shader, "Air", 12);
        Transparent(shafts, BlendMode.One);
        var mouth = new Vector3(8.77f, 2.01f, 7.36f);
        var along = -RoadsideArt.SunDirection;
        var end = mouth + along * 3.35f;
        var slit = new Vector3(8.77f, 2.17f, 7.92f);
        Cards(root.transform, "Window shafts and suspended dust", shafts,
            mouth, end, Vector3.up * .21f, Vector3.up * .31f,
            mouth, end, Vector3.forward * .25f, Vector3.forward * .40f,
            slit, slit + along * 3.65f, Vector3.forward * .034f, Vector3.forward * .13f);
        var dust = Material(shader, "Beam dust", 20);
        Transparent(dust, BlendMode.One);
        var beam = Cards(root.transform, "Beam dust in the workshop", dust,
            Vector3.zero, Vector3.forward, Vector3.zero, Vector3.right,
            Vector3.zero, Vector3.forward, Vector3.zero, Vector3.up);
        beam.gameObject.SetActive(false);
        art.Setup(shader, root, grain, ground, gravel, sky, reflection, beam);

        var glass = Material(shader, "Dusty sash", 21);
        glass.SetColor("_BaseColor", new Color(.61f, .69f, .64f, .18f));
        glass.SetTexture("_Reflection", reflection);
        Transparent(glass, BlendMode.OneMinusSrcAlpha);
        Cards(root.transform, "Remaining window glass", glass,
            new Vector3(8.593f, 1.24f, 6.53f), new Vector3(8.593f, 2.25f, 6.68f), Vector3.forward * .10f, Vector3.forward * .24f);
        return (root, sun);
    }

    internal static void Bake(Light sun, Action finished)
    {
        var settings = ProofScene.Asset("Roadside lighting", () => new LightingSettings
        {
            bakedGI = true,
            realtimeGI = false,
            lightmapper = LightingSettings.Lightmapper.ProgressiveCPU,
            mixedBakeMode = MixedLightingMode.Shadowmask,
            directionalityMode = LightmapsMode.NonDirectional,
            lightmapResolution = 18,
            lightmapMaxSize = 512,
            directSampleCount = 16,
            indirectSampleCount = 48,
            environmentSampleCount = 16,
            maxBounces = 2,
        });
        Lightmapping.lightingSettings = settings;
        var watch = Stopwatch.StartNew();

        void Finish(bool baked, string state)
        {
            if (!baked)
            {
                Lightmapping.Clear();
                sun.lightmapBakeType = LightmapBakeType.Realtime;
            }
            var maps = LightmapSettings.lightmaps;
            if (baked)
            {
                var paths = new HashSet<string>();
                foreach (var map in maps)
                {
                    foreach (var image in new[] { map.lightmapColor, map.shadowMask })
                    {
                        var path = AssetDatabase.GetAssetPath(image);
                        if (image != null && paths.Add(path) && AssetImporter.GetAtPath(path) is TextureImporter importer)
                            Configure(importer, 512);
                    }
                }
            }
            Debug.Log($"Roadside lighting {state}, {watch.Elapsed.TotalSeconds:F1} s, {maps.Length} lightmaps");
            finished();
        }

        if (SystemInfo.graphicsDeviceType == GraphicsDeviceType.Null ||
            Array.IndexOf(Environment.GetCommandLineArgs(), "-craterNoBake") >= 0)
        {
            Finish(false, "Blender fallback");
            return;
        }
        try
        {
            if (Lightmapping.BakeAsync())
            {
                EditorApplication.update += Poll;
                return;
            }
        }
        catch (Exception error)
        {
            Debug.LogWarning("Roadside lightmapper could not start. " + error.Message);
        }
        Finish(false, "Blender fallback after start failure");

        void Poll()
        {
            var timedOut = watch.Elapsed.TotalSeconds > BakeSeconds;
            if (Lightmapping.isRunning && !timedOut) return;
            EditorApplication.update -= Poll;
            Build.Run(() =>
            {
                if (Lightmapping.isRunning) Lightmapping.Cancel();
                var baked = !timedOut && LightmapSettings.lightmaps.Length > 0;
                Finish(baked, baked ? "Unity Shadowmask" : timedOut ? "Blender fallback after timeout" : "Blender fallback after empty bake");
            });
        }
    }

    private static T Texture<T>(string name, bool linear = false, bool clamp = false, int size = 512,
        int anisotropy = 0, bool fine = false) where T : Texture
    {
        var path = Art + name + ".png";
        if (AssetImporter.GetAtPath(path) is not TextureImporter importer)
            throw new BuildFailedException("Missing roadside texture " + path);
        importer.sRGBTexture = !linear;
        importer.wrapMode = clamp ? TextureWrapMode.Clamp : TextureWrapMode.Repeat;
        if (name == "Sky") importer.wrapModeV = TextureWrapMode.Clamp;
        if (typeof(T) == typeof(Cubemap))
        {
            importer.textureShape = TextureImporterShape.TextureCube;
            importer.generateCubemap = TextureImporterGenerateCubemap.AutoCubemap;
        }
        Configure(importer, size, anisotropy, fine);
        return AssetDatabase.LoadAssetAtPath<T>(path) ?? throw new BuildFailedException("Could not import " + path);
    }

    private static void Configure(TextureImporter importer, int size, int anisotropy = 0, bool fine = false)
    {
        importer.mipmapEnabled = true;
        importer.maxTextureSize = size;
        if (anisotropy > 0)
        {
            importer.filterMode = FilterMode.Trilinear;
            importer.anisoLevel = anisotropy;
        }
        var quest = importer.GetPlatformTextureSettings("Android");
        quest.overridden = true;
        quest.maxTextureSize = size;
        quest.format = fine ? TextureImporterFormat.ASTC_5x5 : TextureImporterFormat.ASTC_6x6;
        importer.SetPlatformTextureSettings(quest);
        importer.SaveAndReimport();
    }

    private static Material Material(Shader shader, string name, int mode)
    {
        var file = ProofScene.Generated + "/" + name + ".mat";
        var material = AssetDatabase.LoadAssetAtPath<Material>(file);
        if (material == null)
        {
            material = new Material(shader);
            AssetDatabase.CreateAsset(material, file);
        }
        material.SetFloat("_Mode", mode);
        EditorUtility.SetDirty(material);
        return material;
    }

    private static void Transparent(Material material, BlendMode destination)
    {
        material.SetFloat("_Cull", (float)CullMode.Off);
        material.SetFloat("_Depth", 0);
        material.SetFloat("_Src", (float)BlendMode.SrcAlpha);
        material.SetFloat("_Dst", (float)destination);
        material.renderQueue = (int)RenderQueue.Transparent;
    }

    private static Transform Cards(Transform root, string name, Material material, params Vector3[] cards)
    {
        var points = new List<Vector3>();
        var uv = new List<Vector2>();
        var ix = new List<int>();
        for (var i = 0; i < cards.Length; i += 4)
        {
            var index = points.Count;
            points.AddRange(new[] { cards[i] - cards[i + 2], cards[i] + cards[i + 2],
                cards[i + 1] - cards[i + 3], cards[i + 1] + cards[i + 3] });
            uv.AddRange(new[] { Vector2.zero, Vector2.right, Vector2.up, Vector2.one });
            ix.AddRange(new[] { index, index + 1, index + 2, index + 2, index + 1, index + 3 });
        }
        var mesh = ProofScene.Asset(name, () => new Mesh());
        mesh.SetVertices(points);
        mesh.SetUVs(0, uv);
        mesh.SetTriangles(ix, 0);
        mesh.RecalculateNormals();
        EditorUtility.SetDirty(mesh);
        var obj = new GameObject(name);
        obj.transform.SetParent(root, false);
        obj.AddComponent<MeshFilter>().sharedMesh = mesh;
        var renderer = obj.AddComponent<MeshRenderer>();
        renderer.sharedMaterial = material;
        renderer.shadowCastingMode = ShadowCastingMode.Off;
        return obj.transform;
    }
}

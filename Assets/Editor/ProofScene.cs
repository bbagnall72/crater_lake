using System.IO;
using CraterLake;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.XR;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

internal static class ProofScene
{
    internal const string Generated = "Assets/Engine/Generated";
    internal const string ScenePath = Generated + "/CraterLake.unity";
    private static readonly Vector3 Eye = new(0, 1.65f, -4.5f);

    internal static (Camera camera, Renderer left, Renderer right) Create()
    {
        if (!AssetDatabase.IsValidFolder(Generated))
            AssetDatabase.CreateFolder("Assets/Engine", "Generated");

        var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene);
        var renderer = Asset<UniversalRendererData>("Forward", ScriptableObject.CreateInstance<UniversalRendererData>);
        ResourceReloader.ReloadAllNullIn(renderer, UniversalRenderPipelineAsset.packagePath);
        EditorUtility.SetDirty(renderer);
        var pipeline = Asset("Quest", () => UniversalRenderPipelineAsset.Create(renderer));
        pipeline.msaaSampleCount = 4;
        pipeline.supportsHDR = false;
        pipeline.supportsMainLightShadows = true;
        pipeline.mainLightShadowmapResolution = 1024;
        pipeline.shadowCascadeCount = 1;
        pipeline.shadowDistance = 25f;
        pipeline.maxAdditionalLightsCount = 0;
        EditorUtility.SetDirty(pipeline);
        GraphicsSettings.defaultRenderPipeline = pipeline;
        QualitySettings.renderPipeline = pipeline;

        Box("Floor", new Vector3(0, -0.1f, 0), new Vector3(22, 0.2f, 22),
            Material("Floor", "Universal Render Pipeline/Lit", new Color32(130, 145, 133, 255)));
        Box("Cube", new Vector3(0, 0.5f, 0), Vector3.one,
            Material("Cube", "Universal Render Pipeline/Lit", new Color32(205, 145, 82, 255)));

        var sun = new GameObject("Sun").AddComponent<Light>();
        sun.type = LightType.Directional;
        sun.intensity = 1.1f;
        sun.color = new Color32(255, 240, 216, 255);
        sun.shadows = LightShadows.Hard;
        sun.transform.rotation = Quaternion.Euler(44, -36, 0);
        RenderSettings.sun = sun;
        RenderSettings.skybox = Material("Sky", "Skybox/Procedural", new Color32(122, 159, 191, 255), "_SkyTint");
        RenderSettings.ambientMode = AmbientMode.Flat;
        RenderSettings.ambientLight = new Color32(142, 155, 175, 255);

        var player = new GameObject("Player");
        player.transform.position = new Vector3(Eye.x, 0, Eye.z);
        var body = player.AddComponent<CharacterController>();
        body.center = new Vector3(0, 0.85f, 0);
        body.height = 1.7f;
        body.radius = 0.2f;
        body.minMoveDistance = 0;
        var trackingSpace = new GameObject("Tracking Space").transform;
        trackingSpace.SetParent(player.transform, false);

        var camera = new GameObject("Main Camera").AddComponent<Camera>();
        camera.tag = "MainCamera";
        camera.transform.SetParent(trackingSpace, false);
        camera.transform.localPosition = new Vector3(0, Eye.y, 0);
        camera.clearFlags = CameraClearFlags.Skybox;
        camera.nearClipPlane = 0.05f;
        camera.farClipPlane = 65f;
        camera.allowHDR = false;
        camera.gameObject.AddComponent<AudioListener>();
        BindPose(camera.transform, "<XRHMD>", "centerEyePosition", "centerEyeRotation");

        var left = Hand(trackingSpace, "LeftHand", new Color32(165, 86, 66, 255));
        var right = Hand(trackingSpace, "RightHand", new Color32(69, 103, 120, 255));
        var fps = new GameObject("Frame Rate").AddComponent<TextMesh>();
        fps.font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
        fps.GetComponent<MeshRenderer>().sharedMaterial = fps.font.material;
        fps.transform.SetPositionAndRotation(new Vector3(-0.95f, 1.04f, 0), Quaternion.identity);
        fps.text = "-- FPS";
        fps.anchor = TextAnchor.MiddleRight;
        fps.fontSize = 64;
        fps.characterSize = 0.035f;

        player.AddComponent<QuestProof>().Setup(body, trackingSpace, camera.transform, left, right, fps);
        if (!EditorSceneManager.SaveScene(scene, ScenePath))
            throw new BuildFailedException("Could not save the proof scene.");
        EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
        AssetDatabase.SaveAssets();
        return (camera, left, right);
    }

    internal static void TakePictures(Camera camera, Renderer left, Renderer right, string output)
    {
        Directory.CreateDirectory(output);
        var target = new RenderTexture(960, 540, 24, RenderTextureFormat.ARGB32);
        var pixels = new Texture2D(target.width, target.height, TextureFormat.RGB24, false);
        var previous = RenderTexture.active;
        var request = new UniversalRenderPipeline.SingleCameraRequest { destination = target };
        try
        {
            if (!RenderPipeline.SupportsRenderRequest(camera, request))
                throw new BuildFailedException("URP did not start for picture capture.");
            PoseHand(left, -0.22f);
            PoseHand(right, 0.22f);
            Capture("player-view", Eye, new Vector3(0, 0.85f, 0));
            left.enabled = false;
            right.enabled = false;
            Capture("shadow-view", new Vector3(3.5f, 2.5f, -2.3f), new Vector3(0, 0.4f, 0));
        }
        finally
        {
            RenderTexture.active = previous;
            Object.DestroyImmediate(pixels);
            Object.DestroyImmediate(target);
        }

        void Capture(string name, Vector3 position, Vector3 lookAt)
        {
            camera.transform.SetPositionAndRotation(position, Quaternion.LookRotation(lookAt - position));
            RenderPipeline.SubmitRenderRequest(camera, request);
            RenderTexture.active = target;
            pixels.ReadPixels(new Rect(0, 0, target.width, target.height), 0, 0);
            pixels.Apply();
            File.WriteAllBytes(Path.Combine(output, name + ".png"), pixels.EncodeToPNG());
        }
    }

    private static void PoseHand(Renderer palm, float x)
    {
        var hand = palm.transform.parent;
        hand.localPosition = new Vector3(x, 1.34f, 0.65f);
        hand.localRotation = Quaternion.Euler(15, -x * 65, x * 55);
        palm.enabled = true;
    }

    private static T Asset<T>(string name, System.Func<T> create) where T : Object
    {
        var path = $"{Generated}/{name}.asset";
        var asset = AssetDatabase.LoadAssetAtPath<T>(path);
        if (asset != null)
            return asset;
        asset = create();
        AssetDatabase.CreateAsset(asset, path);
        return asset;
    }

    private static Material Material(string name, string shaderName, Color color, string property = "_BaseColor")
    {
        var shader = Shader.Find(shaderName);
        if (shader == null)
            throw new BuildFailedException($"Missing shader {shaderName}.");
        var material = Asset(name, () => new Material(shader));
        material.SetColor(property, color);
        if (material.HasProperty("_Smoothness"))
            material.SetFloat("_Smoothness", 0.12f);
        EditorUtility.SetDirty(material);
        return material;
    }

    private static GameObject Box(string name, Vector3 position, Vector3 scale, Material material)
    {
        var box = GameObject.CreatePrimitive(PrimitiveType.Cube);
        box.name = name;
        box.transform.SetPositionAndRotation(position, Quaternion.identity);
        box.transform.localScale = scale;
        box.GetComponent<Renderer>().sharedMaterial = material;
        return box;
    }

    private static Renderer Hand(Transform parent, string side, Color color)
    {
        var hand = new GameObject(side).transform;
        hand.SetParent(parent, false);
        var palm = Box(side + " Palm", new Vector3(0, 0, 0.025f),
            new Vector3(0.074f, 0.038f, 0.123f), Material(side, "Universal Render Pipeline/Lit", color));
        palm.transform.SetParent(hand, false);
        Object.DestroyImmediate(palm.GetComponent<Collider>());
        var renderer = palm.GetComponent<Renderer>();
        renderer.enabled = false;
        renderer.shadowCastingMode = ShadowCastingMode.Off;
        BindPose(hand, $"<OculusTouchController>{{{side}}}", "devicePosition", "deviceRotation");
        return renderer;
    }

    private static void BindPose(Transform tracked, string device, string position, string rotation)
    {
        var driver = tracked.gameObject.AddComponent<TrackedPoseDriver>();
        driver.positionInput = new InputActionProperty(new InputAction("Position", InputActionType.PassThrough, $"{device}/{position}"));
        driver.rotationInput = new InputActionProperty(new InputAction("Rotation", InputActionType.PassThrough, $"{device}/{rotation}"));
        driver.trackingStateInput = new InputActionProperty(new InputAction("Tracking", InputActionType.PassThrough, $"{device}/trackingState"));
    }
}

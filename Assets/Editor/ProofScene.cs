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
    internal static void Create(string proofOutput, System.Action finished)
    {
        if (!AssetDatabase.IsValidFolder(Generated))
            AssetDatabase.CreateFolder("Assets/Engine", "Generated");

        var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene);
        var renderer = Asset<UniversalRendererData>("Forward", ScriptableObject.CreateInstance<UniversalRendererData>);
        // Straight into the picture of the headset. The extra copy costs a Quest about two milliseconds.
        renderer.intermediateTextureMode = IntermediateTextureMode.Auto;
        ResourceReloader.ReloadAllNullIn(renderer, UniversalRenderPipelineAsset.packagePath);
        EditorUtility.SetDirty(renderer);
        var pipeline = Asset("Quest", () => UniversalRenderPipelineAsset.Create(renderer));
        pipeline.msaaSampleCount = 4;
        pipeline.supportsHDR = false;
        pipeline.mainLightShadowmapResolution = 1024;
        pipeline.shadowCascadeCount = 1;
        pipeline.shadowDistance = 25f;
        pipeline.maxAdditionalLightsCount = 2;
        pipeline.additionalLightsShadowmapResolution = 512;
        pipeline.supportsCameraDepthTexture = false;
        pipeline.supportsCameraOpaqueTexture = false;
        var quest = new SerializedObject(pipeline);
        foreach (var name in new[] { "m_MainLightShadowsSupported", "m_AdditionalLightShadowsSupported", "m_SoftShadowsSupported" })
            quest.FindProperty(name).boolValue = true;
        quest.FindProperty("m_SoftShadowQuality").intValue = (int)SoftShadowQuality.Low;
        quest.FindProperty("m_AdditionalLightsCookieResolution").intValue = 256;
        quest.ApplyModifiedPropertiesWithoutUndo();
        EditorUtility.SetDirty(pipeline);
        GraphicsSettings.defaultRenderPipeline = pipeline;
        QualitySettings.renderPipeline = pipeline;

        var rig = new GameObject("Tracking Space").transform;
        var camera = new GameObject("Main Camera").AddComponent<Camera>();
        camera.tag = "MainCamera";
        camera.transform.SetParent(rig, false);
        camera.transform.localPosition = new Vector3(0, 1.65f, 0);
        camera.clearFlags = CameraClearFlags.SolidColor;
        camera.backgroundColor = new Color32(199, 211, 222, 255);
        camera.fieldOfView = 70;
        camera.nearClipPlane = 0.05f;
        camera.farClipPlane = 260;
        camera.allowHDR = false;
        camera.opaqueSortMode = OpaqueSortMode.FrontToBack;
        camera.gameObject.AddComponent<AudioListener>();
        if (proofOutput == null)
            BindPose(camera.transform, "<XRHMD>", "centerEyePosition", "centerEyeRotation");

        var shaders = new[]
        {
            Shader.Find("Crater Lake/Surface"),
            Shader.Find("Universal Render Pipeline/Lit"),
            Shader.Find("Universal Render Pipeline/Simple Lit"),
            Shader.Find("Universal Render Pipeline/Unlit"),
            Shader.Find("Crater Lake/Roadside"),
        };
        foreach (var shader in shaders)
            if (shader == null) throw new BuildFailedException("A Crater Lake bridge shader is missing.");
        if (ShaderUtil.ShaderHasError(shaders[^1]))
            throw new BuildFailedException("Roadside surface shader import failed.");
        if (ShaderUtil.ShaderHasError(shaders[0]))
            throw new BuildFailedException("Bridge surface shader import failed.");
        // Both surface shaders receive their local keywords at runtime. Keep their variants in the player.
        var settings = new SerializedObject(GraphicsSettings.GetGraphicsSettings());
        var included = settings.FindProperty("m_AlwaysIncludedShaders");
        foreach (var shader in shaders)
        {
            var found = false;
            for (var i = 0; i < included.arraySize; i++)
                found |= included.GetArrayElementAtIndex(i).objectReferenceValue == shader;
            if (found) continue;
            var index = included.arraySize++;
            included.GetArrayElementAtIndex(index).objectReferenceValue = shader;
        }
        // The other areas switch their fog on while playing, which Unity cannot know when it leaves shaders out.
        settings.FindProperty("m_FogStripping").intValue = 1;
        foreach (var keep in new[] { "m_FogKeepLinear", "m_FogKeepExp2" }) settings.FindProperty(keep).boolValue = true;
        settings.ApplyModifiedPropertiesWithoutUndo();

        rig.gameObject.AddComponent<UnityBridge>().Setup(camera, rig, shaders, proofOutput, RoadsideScene.ImportPictures());
        CampgroundScene.Create(rig.gameObject);
        var (roadside, sun) = RoadsideScene.Create(rig.gameObject, shaders[^1]);
        EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
        Save();
        RoadsideScene.Bake(sun, () =>
        {
            roadside.SetActive(false);
            Save();
            finished();
        });

        void Save()
        {
            if (!EditorSceneManager.SaveScene(scene, ScenePath))
                throw new BuildFailedException("Could not save the proof scene.");
            AssetDatabase.SaveAssets();
        }
    }

    internal static T Asset<T>(string name, System.Func<T> create) where T : Object
    {
        var path = $"{Generated}/{name}.asset";
        var asset = AssetDatabase.LoadAssetAtPath<T>(path);
        if (asset != null)
            return asset;
        asset = create();
        AssetDatabase.CreateAsset(asset, path);
        return asset;
    }

    private static void BindPose(Transform tracked, string device, string position, string rotation)
    {
        var driver = tracked.gameObject.AddComponent<TrackedPoseDriver>();
        driver.positionInput = new InputActionProperty(new InputAction("Position", InputActionType.PassThrough, $"{device}/{position}"));
        driver.rotationInput = new InputActionProperty(new InputAction("Rotation", InputActionType.PassThrough, $"{device}/{rotation}"));
        driver.trackingStateInput = new InputActionProperty(new InputAction("Tracking", InputActionType.PassThrough, $"{device}/trackingState"));
    }
}

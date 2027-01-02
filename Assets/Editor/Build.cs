using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using CraterLake;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.Build.Reporting;
using UnityEditor.XR.Management;
using UnityEditor.XR.Management.Metadata;
using UnityEditor.XR.OpenXR;
using UnityEditor.XR.OpenXR.Features;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.XR.Management;
using UnityEngine.XR.OpenXR;
using UnityEngine.XR.OpenXR.Features;
using UnityEngine.XR.OpenXR.Features.Interactions;
using UnityEngine.XR.OpenXR.Features.Meta;
using UnityEngine.XR.OpenXR.Features.MetaQuestSupport;

public static class Build
{
    public static void Android() => Run(() =>
    {
        if (EditorUserBuildSettings.activeBuildTarget != BuildTarget.Android)
            throw new BuildFailedException("Start Unity with -buildTarget Android.");

        PlayerSettings.companyName = "Bagnall";
        PlayerSettings.productName = "Crater Lake";
        PlayerSettings.SetApplicationIdentifier(NamedBuildTarget.Android, "com.bagnall.craterlake");
        PlayerSettings.colorSpace = ColorSpace.Linear;
        PlayerSettings.enableFrameTimingStats = true;
        PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel32;
        PlayerSettings.Android.targetSdkVersion = AndroidSdkVersions.AndroidApiLevel34; // the Meta store takes no newer one
        PlayerSettings.Android.preferredInstallLocation = AndroidPreferredInstallLocation.Auto;
        PlayerSettings.defaultInterfaceOrientation = UIOrientation.LandscapeLeft;
        PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;
        PlayerSettings.Android.applicationEntry = AndroidApplicationEntry.GameActivity;
        PlayerSettings.SetScriptingBackend(NamedBuildTarget.Android, ScriptingImplementation.IL2CPP);
        PlayerSettings.SetUseDefaultGraphicsAPIs(BuildTarget.Android, false);
        PlayerSettings.SetGraphicsAPIs(BuildTarget.Android, new[] { GraphicsDeviceType.Vulkan });
        EditorUserBuildSettings.buildAppBundle = false;
        EditorUserBuildSettings.exportAsGoogleAndroidProject = false;

        var versionCode = int.Parse(Argument("-androidVersionCode"), CultureInfo.InvariantCulture);
        if (versionCode < 1 || versionCode > 2100000000)
            throw new BuildFailedException("The Android version code is out of range.");

        PlayerSettings.bundleVersion = $"0.1.{versionCode}";
        PlayerSettings.Android.bundleVersionCode = versionCode;
        PlayerSettings.Android.useCustomKeystore = true;
        PlayerSettings.Android.keystoreName = Path.GetFullPath(Argument("-androidKeystoreName"));
        if (!File.Exists(PlayerSettings.Android.keystoreName))
            throw new BuildFailedException("The Crater Lake signing keystore is missing.");
        PlayerSettings.Android.keystorePass = Argument("-androidKeystorePass");
        PlayerSettings.Android.keyaliasName = Argument("-androidKeyaliasName");
        PlayerSettings.Android.keyaliasPass = Argument("-androidKeyaliasPass");

        StageAssets(false);
        ProofScene.Create(null, () => Run(BuildApk, true));
    });

    private static void BuildApk()
    {
        ConfigureOpenXR();
        BridgeToV8();
        AssetDatabase.SaveAssets();

        var output = Path.Combine(Argument("-craterOutput"), "CraterLake.apk");
        Directory.CreateDirectory(Path.GetDirectoryName(output));
        var report = BuildPipeline.BuildPlayer(new BuildPlayerOptions
        {
            scenes = new[] { ProofScene.ScenePath },
            locationPathName = output,
            target = BuildTarget.Android,
            options = BuildOptions.StrictMode,
        });

        if (report.summary.result != BuildResult.Succeeded)
        {
            var errors = report.steps.SelectMany(step => step.messages)
                .Where(message => message.type == LogType.Error || message.type == LogType.Exception)
                .Select(message => message.content);
            throw new BuildFailedException($"Android build {report.summary.result}.\n{string.Join("\n", errors.TakeLast(10))}");
        }
        if (!File.Exists(output))
            throw new BuildFailedException("Unity returned success without producing CraterLake.apk.");
        CheckContents(output);
    }

    public static void Pictures() => Run(() =>
    {
        if (SystemInfo.graphicsDeviceType == GraphicsDeviceType.Null)
            throw new BuildFailedException("Pictures need a graphics device. Run under Xvfb without -nographics.");

        var output = Path.GetFullPath(Argument("-craterOutput"));
        Directory.CreateDirectory(output);
        StageAssets(true);
        ProofScene.Create(output, () => Run(() =>
        {
            SessionState.SetString("CraterLake.Proof", output);
            SessionState.SetFloat("CraterLake.ProofDeadline", (float)EditorApplication.timeSinceStartup + 2400);
            EditorApplication.EnterPlaymode();
        }));
    });

    /// <summary>Android packaging may rename or leave out files without a word; the app then can't start.</summary>
    private static void CheckContents(string apk)
    {
        const string staged = "Assets/StreamingAssets";
        using var stream = File.OpenRead(apk);
        using var archive = new System.IO.Compression.ZipArchive(stream, System.IO.Compression.ZipArchiveMode.Read);
        var inside = new System.Collections.Generic.Dictionary<string, long>();
        foreach (var entry in archive.Entries) inside[entry.FullName] = entry.Length;
        foreach (var file in Directory.EnumerateFiles(staged, "*", SearchOption.AllDirectories))
        {
            if (file.EndsWith(".meta")) continue;
            var name = "assets/" + Path.GetRelativePath(staged, file).Replace('\\', '/');
            if (!inside.TryGetValue(name, out var length) || length != new FileInfo(file).Length)
                throw new BuildFailedException($"{name} is missing from the app or was changed by the packaging.");
        }
    }

    private static void StageAssets(bool proof)
    {
        const string source = "web/dist-unity";
        const string target = "Assets/StreamingAssets/CraterLake";
        if (!Directory.Exists(Path.Combine(source, "files")))
            throw new BuildFailedException("Unity assets have not been staged by web/unity/stage.mjs.");
        if (Directory.Exists(target)) Directory.Delete(target, true);
        Directory.CreateDirectory(target);
        foreach (var script in new[] { "native.js", "rapier.js.gz.bytes", "rapier-LICENSE.txt", proof ? "unity-test.js" : "game.js" })
            File.Copy(Path.Combine(source, script), Path.Combine(target, script));
        foreach (var file in Directory.EnumerateFiles(Path.Combine(source, "files"), "*", SearchOption.AllDirectories))
        {
            if (Path.GetExtension(file) is ".webp" or ".avif" or ".png" or ".jpg" or ".jpeg") continue;
            var destination = Path.Combine(target, Path.GetRelativePath(source, file));
            Directory.CreateDirectory(Path.GetDirectoryName(destination));
            File.Copy(file, destination);
        }
        AssetDatabase.Refresh(ImportAssetOptions.ForceSynchronousImport);
    }

    [Serializable] private sealed class StoryResult { public string leftFor; public string[] flags; }

    [InitializeOnLoadMethod]
    private static void WatchProof() => EditorApplication.update += PollProof;

    private static void PollProof()
    {
        var output = SessionState.GetString("CraterLake.Proof", "");
        if (output.Length == 0) return;
        try
        {
            if (EditorApplication.timeSinceStartup > SessionState.GetFloat("CraterLake.ProofDeadline", 0))
                throw new BuildFailedException("Scene 1 proof timed out.");
            if (!EditorApplication.isPlaying) return;
            var bridge = UnityEngine.Object.FindFirstObjectByType<UnityBridge>();
            if (bridge == null) return;
            if (bridge.Result == null)
            {
                if (bridge.Error != null) throw new BuildFailedException(bridge.Error);
                return;
            }
            const string OptionalDeadlineKey = "CraterLake.ScenePicturesDeadline";
            var deadline = SessionState.GetFloat(OptionalDeadlineKey, 0);
            if (deadline == 0)
            {
                deadline = (float)EditorApplication.timeSinceStartup + 120;
                SessionState.SetFloat(OptionalDeadlineKey, deadline);
                SessionState.SetFloat("CraterLake.ProofDeadline", deadline + 5);
            }
            if (!bridge.ScenePicturesDone && bridge.Error == null && EditorApplication.timeSinceStartup < deadline) return;
            SessionState.EraseFloat(OptionalDeadlineKey);

            bridge.FlushLogs();
            File.WriteAllText(Path.Combine(output, "unity-result.json"), bridge.Result);
            var expected = JsonUtility.FromJson<StoryResult>(File.ReadAllText(Path.Combine(output, "browser-result.json")));
            var actual = JsonUtility.FromJson<StoryResult>(bridge.Result);
            if (actual.leftFor != expected.leftFor || !actual.flags.SequenceEqual(expected.flags))
                throw new BuildFailedException("Unity and browser story results differ. " + bridge.Result);
            if (Directory.GetFiles(output, "unity-*.png").Count(file => !IsExtraScenePicture(Path.GetFileName(file))) != 11)
                throw new BuildFailedException("Expected eleven scene 1 captures.");
            if (bridge.PicturesOverBudget != 0)
                throw new BuildFailedException($"{bridge.PicturesOverBudget} scene 1 captures exceeded or could not verify the drawing budget. See unity-budget.csv.");
            Debug.Log("Scene 1 playthrough matched the browser. " + bridge.Result);
            SessionState.EraseString("CraterLake.Proof");
            EditorApplication.Exit(0);
        }
        catch (Exception error)
        {
            SessionState.EraseString("CraterLake.Proof");
            Debug.LogError(error);
            EditorApplication.Exit(1);
        }
    }

    private static bool IsExtraScenePicture(string file) => file.StartsWith("unity-lake-road-", StringComparison.Ordinal) ||
        file.StartsWith("unity-campground-", StringComparison.Ordinal) || file.StartsWith("unity-dream-", StringComparison.Ordinal) ||
        file.StartsWith("unity-morning-", StringComparison.Ordinal);

    /// <summary>PuerTS calls C# from V8 through C++ that it writes for this project; IL2CPP compiles it along.</summary>
    private static void BridgeToV8()
    {
        var folder = Puerts.Editor.Generator.PathHelper.GetIl2cppPluginPath();
        Directory.CreateDirectory(folder);
        Puerts.Editor.Generator.CSharpFileExporter.GenAll(folder, false, true);
        AssetDatabase.Refresh(ImportAssetOptions.ForceSynchronousImport);
    }

    private static void ConfigureOpenXR()
    {
        const BuildTargetGroup target = BuildTargetGroup.Android;
        var path = ProofScene.Generated + "/XR.asset";
        var xr = AssetDatabase.LoadAssetAtPath<XRGeneralSettingsPerBuildTarget>(path);
        if (xr == null)
        {
            xr = ScriptableObject.CreateInstance<XRGeneralSettingsPerBuildTarget>();
            AssetDatabase.CreateAsset(xr, path);
        }
        EditorBuildSettings.AddConfigObject(XRGeneralSettings.k_SettingsKey, xr, true);
        if (!xr.HasManagerSettingsForBuildTarget(target))
            xr.CreateDefaultManagerSettingsForBuildTarget(target);
        var general = xr.SettingsForBuildTarget(target);
        general.InitManagerOnStart = true;
        if (!general.Manager.activeLoaders.Any(loader => loader is OpenXRLoader) &&
            !XRPackageMetadataStore.AssignLoader(general.Manager, typeof(OpenXRLoader).FullName, target))
            throw new BuildFailedException("Could not assign the Android OpenXR loader.");
        EditorUtility.SetDirty(xr);
        EditorUtility.SetDirty(general);
        EditorUtility.SetDirty(general.Manager);

        FeatureHelpers.RefreshFeatures(target);
        var settings = OpenXRSettings.GetSettingsForBuildTargetGroup(target);
        settings.renderMode = OpenXRSettings.RenderMode.SinglePassInstanced;
        settings.foveatedRenderingApi = OpenXRSettings.BackendFovationApi.SRPFoveation;
        EditorUtility.SetDirty(settings);

        var quest = Enable<MetaQuestFeature>(settings);
        Enable<OculusTouchControllerProfile>(settings);
        Enable<FoveatedRenderingFeature>(settings);
        Enable<DisplayUtilitiesFeature>(settings);

        // OpenXR 1.16 copies the Quest feature's override to the settings during Android builds.
        var serialized = new SerializedObject(quest);
        var api = serialized.FindProperty("m_foveatedRenderingApi")
            ?? throw new BuildFailedException("OpenXR's Quest foveation setting has changed.");
        const string quest2 = "quest2";
        quest.AddTargetDevice(quest2, "Quest 2", true);
        serialized.Update();
        api.intValue = (int)OpenXRSettings.BackendFovationApi.SRPFoveation;
        // Depth and the samples of MSAA are not needed after a picture; storing them costs the graphics chip time.
        var discards = serialized.FindProperty("m_optimizeBufferDiscards") ?? serialized.FindProperty("optimizeBufferDiscards");
        if (discards == null) Debug.LogWarning("OpenXR's buffer discards setting has changed.");
        else discards.boolValue = true;
        var devices = serialized.FindProperty("targetDevices");
        for (var i = 0; i < devices.arraySize; i++)
        {
            var device = devices.GetArrayElementAtIndex(i);
            if (device.FindPropertyRelative("manifestName").stringValue == quest2)
                device.FindPropertyRelative("enabled").boolValue = true;
        }
        serialized.ApplyModifiedPropertiesWithoutUndo();
        AssetDatabase.SaveAssets();
        RepairOpenXR(target);
    }

    /// <summary>The packages know what blocks a build and how to put it right.</summary>
    private static void RepairOpenXR(BuildTargetGroup target)
    {
        var issues = new List<OpenXRFeature.ValidationRule>();
        for (var round = 0; round < 3; round++)
        {
            OpenXRProjectValidation.GetCurrentValidationIssues(issues, target);
            var blocking = issues.Where(issue => issue.error).ToList();
            if (blocking.Count == 0)
                return;
            foreach (var issue in blocking)
            {
                Debug.Log($"OpenXR, repairing: {issue.message}");
                issue.fixIt?.Invoke();
            }
            var settings = OpenXRSettings.GetSettingsForBuildTargetGroup(target);
            EditorUtility.SetDirty(settings);
            foreach (var feature in settings.GetFeatures())
                EditorUtility.SetDirty(feature);
            AssetDatabase.SaveAssets();
        }
        OpenXRProjectValidation.GetCurrentValidationIssues(issues, target);
        var left = issues.Where(issue => issue.error).Select(issue => issue.message).ToList();
        if (left.Count > 0)
            throw new BuildFailedException("OpenXR still refuses to build:\n" + string.Join("\n", left));
    }

    private static T Enable<T>(OpenXRSettings settings) where T : OpenXRFeature
    {
        var feature = settings.GetFeature<T>();
        if (feature == null)
            throw new BuildFailedException($"Missing OpenXR feature {typeof(T).Name}.");
        feature.enabled = true;
        EditorUtility.SetDirty(feature);
        return feature;
    }

    private static string Argument(string name)
    {
        var args = Environment.GetCommandLineArgs();
        var index = Array.IndexOf(args, name);
        if (index < 0 || index + 1 == args.Length || string.IsNullOrWhiteSpace(args[index + 1]))
            throw new BuildFailedException($"Missing Unity argument {name}.");
        return args[index + 1];
    }

    internal static void Run(Action action, bool exitWhenDone = false)
    {
        string lastError = null;
        Application.LogCallback capture = (message, stack, type) =>
        {
            if (type == LogType.Error || type == LogType.Exception || type == LogType.Assert)
                lastError = message;
        };

        try
        {
            Application.logMessageReceived += capture;
            action();
            if (lastError != null)
                throw new BuildFailedException(lastError);
            if (exitWhenDone)
                EditorApplication.Exit(0);
        }
        catch (Exception error)
        {
            Application.logMessageReceived -= capture;
            Debug.LogError(error);
            EditorApplication.Exit(1);
        }
        finally
        {
            Application.logMessageReceived -= capture;
        }
    }
}

#if UNITY_ANDROID
internal sealed class QuestManifest : UnityEditor.Android.IPostGenerateGradleAndroidProject
{
    public int callbackOrder => int.MaxValue;

    public void OnPostGenerateGradleAndroidProject(string path)
    {
        Strip(Path.Combine(path, "src/main/AndroidManifest.xml"), false);
        Strip(Path.Combine(path, "../launcher/src/main/AndroidManifest.xml"), true);
    }

    // The app reads no eyes, and the Meta store has wishes of its own. A library asks for it too, which only a removal note in the app's own manifest stops.
    private static void Strip(string path, bool note)
    {
        if (!File.Exists(path)) return;
        var manifest = System.Xml.Linq.XDocument.Load(path);
        System.Xml.Linq.XNamespace android = "http://schemas.android.com/apk/res/android";
        System.Xml.Linq.XNamespace tools = "http://schemas.android.com/tools";
        foreach (var (kind, name) in new[]
        {
            ("uses-permission", "com.oculus.permission.EYE_TRACKING"),
            ("uses-feature", "oculus.software.eye_tracking")
        })
        {
            foreach (var entry in manifest.Root.Elements(kind).Where(element =>
                (string)element.Attribute(android + "name") == name).ToArray()) entry.Remove();
            if (note) manifest.Root.Add(new System.Xml.Linq.XElement(kind,
                new System.Xml.Linq.XAttribute(android + "name", name),
                new System.Xml.Linq.XAttribute(tools + "node", "remove")));
        }
        // What the Meta store asks for.
        manifest.Root.SetAttributeValue(android + "installLocation", "auto");
        foreach (var activity in manifest.Descendants("activity")) activity.SetAttributeValue(android + "screenOrientation", "landscape");
        manifest.Save(path);
    }
}
#endif

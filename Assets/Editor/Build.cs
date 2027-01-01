using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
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
        PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel32;
        PlayerSettings.Android.targetSdkVersion = AndroidSdkVersions.AndroidApiLevel35;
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

        ProofScene.Create();
        ConfigureOpenXR();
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
    });

    public static void Pictures() => Run(() =>
    {
        if (SystemInfo.graphicsDeviceType == GraphicsDeviceType.Null)
            throw new BuildFailedException("Pictures need a graphics device. Run under Xvfb without -nographics.");

        var (camera, left, right) = ProofScene.Create();
        ProofScene.TakePictures(camera, left, right, Argument("-craterOutput"));
    });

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
        api.intValue = (int)OpenXRSettings.BackendFovationApi.SRPFoveation;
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

    private static void Run(Action action)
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

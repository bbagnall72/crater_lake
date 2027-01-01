using System;
using System.Collections.Generic;
using Unity.Collections;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using UnityEngine.XR;
using UnityEngine.XR.OpenXR.Features.Meta;

namespace CraterLake
{
    internal sealed class BridgeGraphics
    {
        private enum Option { Look, Sun, Flashlight, Dust, Steam, Reflections, Wind, Plants, Msaa, Sharpness, Foveation, Display, Preset, Reset }
        private static readonly string[] Titles =
        {
            "Look", "Sun shadows", "Flashlight shadows", "Dust and light shafts", "Steam", "Reflections",
            "Wind in wheat and grass", "Grass and wheat", "Edge smoothing (MSAA)", "Sharpness", "Fixed foveation",
            "Display", "For", "Back to normal"
        };
        private static readonly string[] OffOn = { "off", "on" };
        private const string Key = "crater.graphics.v1";

        [Serializable] private sealed class Values { public int[] values; }
        [Serializable] private sealed class Row { public string id, title; public string[] choices; public int value; }
        [Serializable] private sealed class Rows { public Row[] rows; }

        private readonly BridgeScene scene;
        private readonly RoadsideArt art;
        private readonly UniversalRenderPipelineAsset pipeline;
        private readonly float shadowDistance;
        private readonly List<int> rates = new();
        private readonly bool proof;
        private int[] values;
        private bool chosen;
        private XRDisplaySubsystem display;
        private int requestedRate;
        private float nextPoll;

        internal BridgeGraphics(BridgeScene scene, RoadsideArt art, bool proof)
        {
            this.scene = scene;
            this.art = art;
            this.proof = proof;
            pipeline = GraphicsSettings.currentRenderPipeline as UniversalRenderPipelineAsset;
            shadowDistance = pipeline != null ? pipeline.shadowDistance : 25;
            if (proof) return;
            if (PlayerPrefs.HasKey(Key))
            {
                try { values = JsonUtility.FromJson<Values>(PlayerPrefs.GetString(Key))?.values; }
                catch (ArgumentException) { }
                chosen = values?.Length == Titles.Length;
            }
            if (!chosen) values = Defaults(IsQuest2(SystemInfo.deviceModel));
            Apply();
        }

        private static bool IsQuest2(string model) => model?.IndexOf("Quest 2", StringComparison.OrdinalIgnoreCase) >= 0;
        private static int[] Defaults(bool quest2) => quest2
            ? new[] { 0, 1, 0, 0, 0, 0, 0, 0, 1, 85, 2, 72, 1, 0 }
            : new[] { 0, 2, 1, 1, 1, 1, 1, 1, 2, 100, 1, 72, 0, 0 };

        private int Get(Option option) => values[(int)option];
        private bool On(Option option) => Get(option) != 0;

        private string[] Choices(Option option) => option switch
        {
            Option.Look => new[] { "Unity", "browser" },
            Option.Sun => new[] { "off", "hard", "soft" },
            Option.Steam => new[] { "off", "soft" },
            Option.Plants => new[] { "sparse", "full" },
            Option.Msaa => new[] { "off", "2x", "4x" },
            Option.Sharpness => Get(option) == 85 ? new[] { "80%", "100%", "120%", "85%" } : new[] { "80%", "100%", "120%" },
            Option.Foveation => new[] { "off", "low", "high" },
            Option.Display => rates.ConvertAll(rate => $"{rate} Hz").ToArray(),
            Option.Preset => new[] { "Quest 3", "Quest 2" },
            Option.Reset => new[] { "" },
            _ => OffOn
        };

        private int EffectiveRate() => rates.Contains(Get(Option.Display)) ? Get(Option.Display) : rates.Count > 0 ? rates[0] : 0;

        internal string Options()
        {
            if (proof) return "{\"rows\":[]}";
            var rows = new Row[Titles.Length];
            for (var i = 0; i < rows.Length; i++)
            {
                var option = (Option)i;
                var value = option switch
                {
                    Option.Display => rates.IndexOf(EffectiveRate()),
                    Option.Sharpness => Get(option) switch { 80 => 0, 120 => 2, 85 => 3, _ => 1 },
                    _ => values[i]
                };
                rows[i] = new Row
                {
                    id = option.ToString().ToLowerInvariant(),
                    title = option == Option.Display && rates.Count == 0 ? "Display unavailable" : Titles[i],
                    choices = Choices(option), value = value
                };
            }
            return JsonUtility.ToJson(new Rows { rows = rows });
        }

        internal void Set(string id, int index)
        {
            if (proof || !Enum.TryParse<Option>(id, true, out var option) || (int)option < 0 ||
                (int)option >= Titles.Length || index < 0 || index >= Choices(option).Length) return;
            if (option == Option.Preset || option == Option.Reset)
                values = Defaults(option == Option.Preset ? index == 1 : On(Option.Preset));
            else
                values[(int)option] = option switch
                {
                    Option.Display => rates[index],
                    Option.Sharpness => index switch { 0 => 80, 2 => 120, 3 => 85, _ => 100 },
                    _ => index
                };
            chosen = true;
            PlayerPrefs.SetString(Key, JsonUtility.ToJson(new Values { values = values }));
            PlayerPrefs.Save();
            Apply();
        }

        /// <summary>Draws the test pictures as the app would with these settings.</summary>
        internal void Show(string setting)
        {
            values = Defaults(setting == "quest2");
            if (setting == "browser") values[(int)Option.Look] = 1;
            Apply();
        }

        internal void Update(XRDisplaySubsystem active)
        {
            if (proof || Time.unscaledTime < nextPoll) return;
            nextPoll = Time.unscaledTime + 0.5f;
            if (!chosen && !On(Option.Preset) && IsQuest2(InputDevices.GetDeviceAtXRNode(XRNode.Head).name))
            {
                values = Defaults(true);
                Apply();
            }
            if (display != active)
            {
                display = active;
                rates.Clear();
                requestedRate = 0;
                ApplyDisplay();
            }
            if (display == null) return;
            if (rates.Count == 0 && MetaOpenXRDisplaySubsystemExtensions.TryGetSupportedDisplayRefreshRates(display, Allocator.Temp, out var offered))
            {
                using (offered)
                    foreach (var target in new[] { 72, 90, 120 })
                        foreach (var rate in offered)
                            if (Mathf.Abs(rate - target) < 0.1f) { rates.Add(target); break; }
            }
            ApplyDisplay();
        }

        private void Apply()
        {
            var quest2 = On(Option.Preset);
            var shadows = (LightShadows)Get(Option.Sun);
            if (pipeline != null)
            {
                pipeline.renderScale = Get(Option.Sharpness) / 100f;
                pipeline.msaaSampleCount = 1 << Get(Option.Msaa);
                pipeline.shadowDistance = quest2 ? Mathf.Min(12, shadowDistance) : shadowDistance;
            }
            QualitySettings.globalTextureMipmapLimit = quest2 ? 1 : 0;
            Shader.SetGlobalFloat("_RoadsideNoWind", On(Option.Wind) ? 0 : 1);
            Shader.SetGlobalFloat("_RoadsideNoReflections", On(Option.Reflections) ? 0 : 1);
            Shader.SetGlobalFloat("_RoadsideHeldNormals", quest2 ? 1 : 0);
            Shader.SetGlobalFloat("_RoadsideBakedShadows", quest2 && shadows == LightShadows.Hard ? 1 : 0);
            art?.Graphics(shadows, On(Option.Flashlight), On(Option.Dust));
            scene.Graphics(On(Option.Look), shadows, On(Option.Flashlight), On(Option.Dust), On(Option.Steam),
                On(Option.Reflections), On(Option.Plants), quest2);
            ApplyDisplay();
        }

        private void ApplyDisplay()
        {
            if (display == null) return;
            display.foveatedRenderingLevel = Get(Option.Foveation) switch { 0 => 0, 2 => 1, _ => .5f };
            var rate = EffectiveRate();
            if (rate > 0 && rate != requestedRate &&
                MetaOpenXRDisplaySubsystemExtensions.TryRequestDisplayRefreshRate(display, rate))
            {
                requestedRate = rate;
                Application.targetFrameRate = rate;
            }
        }
    }
}

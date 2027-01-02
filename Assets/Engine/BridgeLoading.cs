using System;
using UnityEngine;
using UnityEngine.Rendering;
using Object = UnityEngine.Object;

namespace CraterLake
{
    /// <summary>What the player sees until scene 1 runs: what is going on, a bar, and dots that keep moving. Or what went wrong.</summary>
    internal sealed class BridgeLoading
    {
        private const float Distance = 1.7f, BarWide = 0.62f, BarHigh = 0.022f;
        private const int Dots = 3;
        /// <summary>Files that scene 1 asks for; the last start counts them anew.</summary>
        private const string CountKey = "craterLake.files";

        private readonly Transform eye, board;
        private readonly float began = Time.realtimeSinceStartup;
        private readonly Shader shader;
        private readonly BridgeCanvas canvas = new();
        private readonly Transform bar;
        private readonly Material[] dots = new Material[Dots];
        private readonly Renderer title;
        private readonly Renderer problem;
        private readonly int expected;
        private string said;
        private float shown, stage;
        private int asked, done;
        private bool placed, failed;

        internal BridgeLoading(Transform eye, Transform rig, Shader shader)
        {
            this.eye = eye;
            this.shader = shader;
            expected = PlayerPrefs.GetInt(CountKey, 260);
            board = new GameObject("Loading").transform;
            board.SetParent(rig, false);
            title = Quad("Words", new Vector3(0, 0.1f, 0), new Vector2(1.1f, 0.1375f), Color.white);
            problem = Quad("Problem", new Vector3(0, -0.02f, 0), new Vector2(1.4f, 0.7f), Color.white);
            problem.gameObject.SetActive(false);
            Quad("Track", Vector3.zero, new Vector2(BarWide + 0.012f, BarHigh + 0.012f), new Color(0.22f, 0.24f, 0.27f));
            bar = Quad("Bar", Vector3.zero, new Vector2(1, BarHigh), new Color(0.96f, 0.76f, 0.34f), 1).transform;
            for (var i = 0; i < Dots; i++)
                dots[i] = Quad("Dot", new Vector3((i - 1) * 0.04f, -0.06f, 0), new Vector2(0.014f, 0.014f), Color.white).sharedMaterial;
            Say("Starting", 0.03f);
            Update();
        }

        /// <summary>The next step, and how full the bar is at its start.</summary>
        internal void Say(string words, float from)
        {
            stage = Mathf.Max(stage, from);
            if (said == words || failed) return;
            said = words;
            Write(title, words, 1024, 128, 0.055f, 0.1375f, true);
        }

        internal void Asked() => asked++;
        internal void Loaded() => done++;

        internal void Ready()
        {
            PlayerPrefs.SetInt(CountKey, Mathf.Max(1, asked));
            PlayerPrefs.Save();
            Debug.Log($"Crater Lake started: {Time.realtimeSinceStartup - began:F1} s, {done} of {asked} files");
            foreach (var renderer in board.GetComponentsInChildren<Renderer>(true))
            {
                var picture = renderer.sharedMaterial.GetTexture("_BaseMap");
                if (picture != null) Object.Destroy(picture);
                Object.Destroy(renderer.sharedMaterial);
            }
            Object.Destroy(board.gameObject);
        }

        internal void Fail(string message)
        {
            if (failed) return;
            failed = true;
            foreach (Transform part in board) part.gameObject.SetActive(part == problem.transform);
            var words = "Crater Lake could not start. Please send a picture of this.\n\n" + message;
            Write(problem, words.Length > 700 ? words.Substring(0, 700) : words, 1400, 700, 0.034f, 0.7f, false);
            placed = false;
            Place();
        }

        internal void Update()
        {
            Place();
            if (failed) return;
            // Scene 1 asks for most of its files in between, so the bar follows them from a quarter on.
            var files = Mathf.Clamp01((float)done / Mathf.Max(expected, asked));
            var goal = stage < 0.25f ? stage : Mathf.Max(stage, 0.25f + 0.7f * files);
            shown = Mathf.Max(shown, Mathf.MoveTowards(shown, goal, Mathf.Max(0.05f, (goal - shown) * 4) * Time.unscaledDeltaTime));
            bar.localScale = new Vector3(Mathf.Max(0.001f, BarWide * shown), BarHigh, 1);
            bar.localPosition = new Vector3(-BarWide * (1 - shown) / 2, 0, -0.001f);
            for (var i = 0; i < Dots; i++)
            {
                var bright = 0.25f + 0.75f * Mathf.Max(0, Mathf.Sin(Time.unscaledTime * 4 - i * 0.9f));
                dots[i].SetColor("_BaseColor", new Color(bright, bright, bright));
            }
        }

        /// <summary>It hangs in front of the head and comes along slowly when one turns away.</summary>
        private void Place()
        {
            var ahead = Vector3.ProjectOnPlane(eye.forward, Vector3.up);
            if (ahead.sqrMagnitude < 0.01f) return;
            var turn = Quaternion.LookRotation(ahead);
            var at = eye.position + turn * new Vector3(0, -0.05f, Distance);
            // The pose of the head arrives a little after the start.
            var away = Vector3.Distance(board.position, at);
            var part = !placed || away > 1.2f ? 1 : away > 0.35f ? 1 - Mathf.Exp(-3 * Time.unscaledDeltaTime) : 0;
            placed = true;
            board.SetPositionAndRotation(Vector3.Lerp(board.position, at, part), Quaternion.Slerp(board.rotation, turn, part));
        }

        private Renderer Quad(string name, Vector3 at, Vector2 size, Color color, int order = 0)
        {
            var quad = GameObject.CreatePrimitive(PrimitiveType.Quad);
            quad.name = name;
            Object.Destroy(quad.GetComponent<Collider>());
            quad.transform.SetParent(board, false);
            quad.transform.localPosition = at;
            quad.transform.localScale = new Vector3(size.x, size.y, 1);
            // After the black in front of the eyes.
            var material = new Material(shader) { renderQueue = 5000 + order };
            material.SetColor("_BaseColor", color);
            material.SetFloat("_Cull", 0);
            material.SetFloat("_Depth", 0);
            material.SetFloat("_Test", (float)CompareFunction.Always);
            material.SetFloat("_Src", (float)BlendMode.SrcAlpha);
            material.SetFloat("_Dst", (float)BlendMode.OneMinusSrcAlpha);
            var renderer = quad.GetComponent<Renderer>();
            renderer.sharedMaterial = material;
            return renderer;
        }

        private void Write(Renderer on, string words, int width, int height, float line, float high, bool centred)
        {
            var material = on.sharedMaterial;
            try
            {
                var texture = material.GetTexture("_BaseMap") as Texture2D;
                if (texture == null || texture.width != width || texture.height != height)
                    texture = new Texture2D(width, height, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp };
                texture.SetPixels32(canvas.Draw(new PictureData
                {
                    width = width, height = height,
                    text = new PanelData { text = words, look = new PanelStyle { paper = "transparent", ink = "#f3f1e4", line = line, height = high, centred = centred } },
                }));
                texture.Apply(false);
                material.SetTexture("_BaseMap", texture);
            }
            catch (Exception error) { Debug.LogException(error); }
        }
    }
}

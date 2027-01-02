using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Runtime.InteropServices;
using Puerts;
using Unity.Profiling;
using UnityEngine;
using UnityEngine.Networking;
using UnityEngine.Rendering;
using Timer = System.Diagnostics.Stopwatch;

namespace CraterLake
{
    public sealed class UnityBridge : MonoBehaviour
    {
        private const double Step = 1.0 / 72, Early = 0.3;
        private const int MaxStepsPerPicture = 2;
        private const int PacketSize = 72 + 18 * 16384;
        [SerializeField] private Camera eye;
        [SerializeField] private Transform rig;
        [SerializeField] private Shader[] shaders;
        [SerializeField] private string proofOutput;
        [SerializeField] private ScenePicture[] importedPictures;

        [Serializable]
        public sealed class ScenePicture
        {
            public string path;
            public string resource;
            public int width, height;
        }

        private sealed class V8 : BackendV8
        {
            private IntPtr reference;
            public override IntPtr CreateEnvRef() => reference = base.CreateEnvRef();

            [DllImport("PuertsCore", EntryPoint = "pesapi_create_binary", CallingConvention = CallingConvention.Cdecl)]
            private static extern IntPtr CreateBinary(IntPtr api, IntPtr env, IntPtr bytes, UIntPtr length);

            internal void Share(GCHandle handle)
            {
                var api = GetApi();
                var scope = PuertsNative.pesapi_open_scope(api, reference);
                try
                {
                    var env = PuertsNative.pesapi_get_env_from_ref(api, reference);
                    var global = PuertsNative.pesapi_global(api, env);
                    var bytes = CreateBinary(api, env, handle.AddrOfPinnedObject(), (UIntPtr)(PacketSize * sizeof(double)));
                    PuertsNative.pesapi_set_property(api, env, global, "craterShared", bytes);
                }
                finally { PuertsNative.pesapi_close_scope(api, scope); }
            }
        }

        private readonly double[] packet = new double[PacketSize];
        private readonly List<byte[]> blobs = new();
        private readonly Dictionary<string, ScenePicture> files = new();
        private readonly Dictionary<string, string> saves = new();
        private readonly Queue<string> captures = new();
        private readonly Timer scriptTime = new();
        private GCHandle pinned;
        private ScriptEnv env;
        private BridgeInput input;
        private BridgeLook look;
        private BridgeScene scene;
        private BridgeGraphics graphics;
        private BridgeLoading loading;
        private readonly FrameTiming[] timings = new FrameTiming[1];
        private float sampleUntil;
        internal BridgeAudio Audio { get; private set; }
        private Action step, captured, test;
        private Action<int, ArrayBuffer, string> resolveBytes;
        private Action<int, string, string> resolveText;
        private Action<int, double, string> resolveNumber;
        private GameObject fadeQuad;
        private Material fadeMaterial;
        private StreamWriter log, frameLog, budgetLog;
        private ProfilerRecorder draws, triangles;
        private double accumulator, reportTime, reportScript;
        private const int PictureWidth = 960, PictureDrawLimit = 120, PictureTriangleLimit = 350000;
        private int reportFrames, reportSteps, captureFrame;
        private float worstFrame;
        private bool ready, proofStarted;
        private string capturePending;
        private RenderTexture captureTexture;
        public string Result { get; internal set; }
        public bool ScenePicturesDone { get; internal set; }
        public string Error { get; internal set; }
        public int PicturesOverBudget { get; private set; }
        public void FlushLogs() { frameLog?.Flush(); budgetLog?.Flush(); log?.Flush(); }
        private bool Proof => !string.IsNullOrEmpty(proofOutput);

        public void Setup(Camera camera, Transform trackingRig, Shader[] included, string output, ScenePicture[] pictures)
        {
            eye = camera;
            rig = trackingRig;
            shaders = included;
            proofOutput = output;
            importedPictures = pictures;
        }

        private IEnumerator Start()
        {
            Application.targetFrameRate = 72;
            QualitySettings.vSyncCount = 0;
            foreach (var picture in importedPictures)
                files.Add(picture.path, picture);
            UnityCalls.Bridge = this;
            var roadside = GetComponent<RoadsideArt>();
            look = new BridgeLook(shaders, roadside);
            scene = new BridgeScene(eye, rig, look, Proof, roadside, GetComponentsInChildren<AreaLook>(true));
            graphics = new BridgeGraphics(scene, roadside, Proof);
            Audio = new BridgeAudio(scene);
            if (!Proof) input = new BridgeInput();
            if (Proof) Space.Check();
            SetupFade();
            if (!Proof) loading = new BridgeLoading(eye.transform, rig, shaders[0]);
            var folder = Proof ? proofOutput : Application.persistentDataPath;
            Directory.CreateDirectory(folder);
            log = new StreamWriter(Path.Combine(folder, "crater-frame.log"), false) { AutoFlush = true };
            if (Proof)
            {
                frameLog = new StreamWriter(Path.Combine(folder, "frame-times.csv"), false);
                frameLog.WriteLine("frame,frame_ms,script_ms,draws");
                budgetLog = new StreamWriter(Path.Combine(folder, "unity-budget.csv"), false) { AutoFlush = true };
                budgetLog.WriteLine("view,draws,triangles,within_budget");
            }
            triangles = ProfilerRecorder.StartNew(ProfilerCategory.Render, "Triangles Count", 1);
            draws = ProfilerRecorder.StartNew(ProfilerCategory.Render, "Draw Calls Count", 1);

            loading?.Say("Loading the game", 0.06f);
            using var game = UnityWebRequest.Get(UriFor(Proof ? "unity-test.js" : "game.js"));
            using var adapter = UnityWebRequest.Get(UriFor("native.js"));
            // Called .bytes because Android packaging unpacks and renames a file that ends in .gz.
            using var rapier = UnityWebRequest.Get(UriFor("rapier.js.gz.bytes"));
            yield return game.SendWebRequest();
            yield return adapter.SendWebRequest();
            yield return rapier.SendWebRequest();
            if (game.result != UnityWebRequest.Result.Success || adapter.result != UnityWebRequest.Result.Success ||
                rapier.result != UnityWebRequest.Result.Success)
            {
                Fail($"Could not read the game scripts (game: {game.error}, native: {adapter.error}, rapier: {rapier.error})");
                yield break;
            }
            var gameText = game.downloadHandler.text;
            var adapterText = adapter.downloadHandler.text;
            var packed = rapier.downloadHandler.data;
            var physics = System.Threading.Tasks.Task.Run(() =>
            {
                using var compressed = new MemoryStream(packed);
                using var decoded = new GZipStream(compressed, CompressionMode.Decompress);
                using var script = new StreamReader(decoded);
                return script.ReadToEnd();
            });
            while (!physics.IsCompleted) yield return null;

            // Each step holds up the picture for a moment, so what comes next is shown before it begins.
            var steps = new (string words, float from, Action work)[]
            {
                ("Starting the engine", 0.1f, StartScripts),
                ("Loading physics", 0.14f, () =>
                {
                    if (!env.Eval<bool>("typeof WebAssembly === 'object'")) env.Eval(physics.Result, "rapier.js");
                }),
                ("Loading the game", 0.2f, () => env.Eval(gameText, Proof ? "unity-test.js" : "game.js")),
                ("Building scene 1", 0.25f, () => StartGame(adapterText)),
            };
            foreach (var (words, from, work) in steps)
            {
                loading?.Say(words, from);
                yield return null;
                yield return null;
                var time = Timer.StartNew();
                try { work(); }
                catch (Exception error) { Fail(error); }
                if (Error != null) yield break;
                Debug.Log($"Crater Lake: {words}, {time.ElapsedMilliseconds} ms");
            }
        }

        private void StartScripts()
        {
            var backend = new V8();
            env = new ScriptEnv(backend);
            pinned = GCHandle.Alloc(packet, GCHandleType.Pinned);
            backend.Share(pinned);
        }

        private void StartGame(string adapter)
        {
            env.Eval(adapter, "native.js");
            step = env.Eval<Action>("craterFrame");
            resolveBytes = env.Eval<Action<int, ArrayBuffer, string>>("craterResolve");
            resolveText = env.Eval<Action<int, string, string>>("craterResolve");
            resolveNumber = env.Eval<Action<int, double, string>>("craterResolve");
            if (Proof)
            {
                test = env.Eval<Action>("craterTest");
                captured = env.Eval<Action>("() => craterCaptured()");
            }
            env.Eval(Proof ? "craterStart(true)" : "craterStart(false)");
        }

        private void SetupFade()
        {
            fadeQuad = GameObject.CreatePrimitive(PrimitiveType.Quad);
            fadeQuad.name = "Eye fade";
            Destroy(fadeQuad.GetComponent<Collider>());
            fadeQuad.transform.SetParent(eye.transform, false);
            fadeQuad.transform.localPosition = new Vector3(0, 0, 0.15f);
            fadeQuad.transform.localScale = new Vector3(4, 4, 1);
            fadeMaterial = new Material(shaders[0]) { renderQueue = 4999 };
            fadeMaterial.SetFloat("_Cull", 0);
            fadeMaterial.SetFloat("_Depth", 0);
            fadeMaterial.SetFloat("_Test", (float)CompareFunction.Always);
            fadeMaterial.SetFloat("_Src", (float)BlendMode.SrcAlpha);
            fadeMaterial.SetFloat("_Dst", (float)BlendMode.OneMinusSrcAlpha);
            fadeQuad.GetComponent<Renderer>().sharedMaterial = fadeMaterial;
            Fade(1);
        }

        internal void Fade(float opacity)
        {
            fadeQuad.SetActive(opacity > 0);
            fadeMaterial.SetColor("_BaseColor", new Color(0, 0, 0, opacity));
        }

        internal void Ready()
        {
            ready = true;
            loading?.Ready();
            loading = null;
        }

        internal string Options() => graphics.Options();
        internal void SetOption(string id, int value) => graphics.Set(id, value);

        internal string Stats()
        {
            sampleUntil = Time.unscaledTime + .75f;
            var fields = new List<string>(4);
            if (FrameTimingManager.GetLatestTimings(1, timings) > 0)
            {
                if (timings[0].cpuFrameTime > 0)
                    fields.Add(FormattableString.Invariant($"CPU {timings[0].cpuFrameTime:F1} ms"));
                if (timings[0].gpuFrameTime > 0)
                    fields.Add(FormattableString.Invariant($"GPU {timings[0].gpuFrameTime:F1} ms"));
            }
            if (draws.Valid && draws.Count > 0) fields.Add($"{draws.LastValue} draws");
            if (triangles.Valid && triangles.Count > 0) fields.Add($"{triangles.LastValue} tris");
            return string.Join("   ", fields);
        }

        private static string UriFor(string file)
        {
            var path = Application.streamingAssetsPath;
            path = path.Contains("://") ? path : new Uri(path).AbsoluteUri;
            return path.TrimEnd('/') + "/CraterLake/" + string.Join("/", Array.ConvertAll(file.Split('/'), Uri.EscapeDataString));
        }

        internal void Request(int id, int kind, string path, ArrayBuffer bytes)
        {
            if (kind == 2) Audio.Keep(path);
            StartCoroutine(Counted(Load(id, kind, path, bytes?.Bytes)));
        }

        private IEnumerator Counted(IEnumerator load)
        {
            loading?.Asked();
            yield return load;
            loading?.Loaded();
        }

        private IEnumerator Load(int id, int kind, string path, byte[] bytes)
        {
            // Even a cache hit resolves after the calling JavaScript stack has unwound.
            yield return null;
            if (kind == 1 && path != null && files.TryGetValue(path, out var picture))
            {
                resolveText(id, $"{picture.width},{picture.height}", null);
                yield break;
            }
            if (kind == 2)
            {
                if (!Audio.Clips.TryGetValue(path, out var clip))
                {
                    using var audio = UnityWebRequestMultimedia.GetAudioClip(UriFor("files/" + path), AudioType.OGGVORBIS);
                    yield return audio.SendWebRequest();
                    if (audio.result == UnityWebRequest.Result.Success)
                        clip = DownloadHandlerAudioClip.GetContent(audio);
                    if (Audio.Clips.TryGetValue(path, out var loaded) && loaded != null)
                    {
                        if (clip != null) Destroy(clip);
                        clip = loaded;
                    }
                    else Audio.Clips[path] = clip;
                    if (clip == null) Debug.LogWarning($"Audio {path}: {audio.error}");
                }
                if (clip != null && path.Contains("/voice/"))
                {
                    var channels = clip.channels;
                    var samples = clip.samples;
                    var interleaved = new float[samples * channels];
                    var voice = new float[samples + 2];
                    voice[0] = clip.length;
                    voice[1] = clip.frequency;
                    if (clip.GetData(interleaved, 0))
                        for (var i = 0; i < samples; i++) voice[i + 2] = interleaved[i * channels];
                    var buffer = new byte[voice.Length * sizeof(float)];
                    System.Buffer.BlockCopy(voice, 0, buffer, 0, buffer.Length);
                    resolveBytes(id, new ArrayBuffer(buffer), null);
                }
                else resolveNumber(id, clip != null ? clip.length : 0, null);
                yield break;
            }
            if (bytes == null)
            {
                using var file = UnityWebRequest.Get(UriFor("files/" + path));
                yield return file.SendWebRequest();
                if (file.result != UnityWebRequest.Result.Success)
                {
                    resolveText(id, null, $"Asset {path}: {file.error}");
                    yield break;
                }
                bytes = file.downloadHandler.data;
            }
            if (kind == 0) { resolveBytes(id, new ArrayBuffer(bytes), null); yield break; }
            var image = BridgeLook.Decode(bytes);
            if (image == null) { resolveText(id, null, $"Unsupported image {path}"); yield break; }
            resolveText(id, $"{image.width},{image.height}", null);
            Destroy(image);
        }

        internal void Blob(byte[] bytes) => blobs.Add(bytes);

        internal void Resource(int kind, int id, string json)
        {
            try
            {
                switch (kind)
                {
                    case 0: scene.Shape(id, Json.Read<ShapeData>(json), blobs); break;
                    case 1: look.SetSurface(id, Json.Read<SurfaceData>(json)); break;
                    case 2:
                        var data = Json.Read<PictureData>(json);
                        var resource = !string.IsNullOrEmpty(data.path) ? files.GetValueOrDefault(data.path)?.resource : null;
                        look.SetPicture(id, data, blobs, resource != null ? Resources.Load<Texture2D>(resource) : null);
                        break;
                    case 3: scene.Change(Json.Read<SceneChanges>(json), blobs); break;
                    case 4: Audio.Start(id, Json.Read<SoundData>(json)); break;
                    case 5: scene.Environment(Json.Read<EnvironmentData>(json)); break;
                    case 6:
                        var released = Json.Read<ReleasedData>(json);
                        scene.Release(released.shapes);
                        look.Release(released.materials, released.pictures);
                        break;
                    case 7: Audio.Forget(Json.Read<SoundData>(json).file); break;
                    case 9: look.Night(Json.Read<NightData>(json)); break;
                    case 8: scene.QueuePicture(id, Json.Read<PictureView>(json)); break;
                }
            }
            finally { blobs.Clear(); }
        }

        internal void Commit(int count, int end) => scene.Commit(packet, count, end, packet[0] != 0);

        internal string Read(string key) => Proof ? saves.GetValueOrDefault(key) :
            PlayerPrefs.HasKey(key) ? PlayerPrefs.GetString(key) : null;

        internal void Save(string key, string value)
        {
            if (Proof) { saves[key] = value; return; }
            if (value == null) PlayerPrefs.DeleteKey(key);
            else PlayerPrefs.SetString(key, value);
            PlayerPrefs.Save();
        }

        internal void QueueCapture(string view) => captures.Enqueue(view);

        private void Update()
        {
            loading?.Update();
            if (env == null || Error != null) return;
            try
            {
                scriptTime.Restart();
                env.Tick();
                if (ready && Proof && !proofStarted) { proofStarted = true; test(); }
                if (ready && !Proof)
                {
                    input.Configure();
                    graphics.Update(input.Display);
                    input.Read(packet, eye.transform);
                    var dt = Time.unscaledDeltaTime;
                    // A step may come a little early, so that an even frame rate gives exactly one step for each picture.
                    // Drop excess time after a hitch so catch-up work cannot cause another hitch.
                    accumulator = Math.Min(accumulator + dt, Step * MaxStepsPerPicture);
                    packet[68] += dt;
                    packet[69]++;
                    while (accumulator >= Step * (1 - Early))
                    {
                        packet[70] = accumulator - Step < Step * (1 - Early) ? 1 : 0; // the scene is handed over once for each picture
                        step();
                        reportSteps++;
                        packet[68] = packet[69] = 0;
                        accumulator -= Step;
                    }
                }
                scriptTime.Stop();
                Audio.Update();
                Report();
            }
            catch (Exception error) { Fail(error); }
        }

        private void LateUpdate()
        {
            if (!ready || Error != null) return;
            try
            {
                // Give the regular camera a frame to draw after moving it, including GPU instances.
                if (capturePending != null && Time.frameCount >= captureFrame)
                {
                    var view = JsonUtility.FromJson<ProofView>(capturePending);
                    try { SaveCapture(view); }
                    catch (Exception error) when (view.optional) { Debug.LogWarning(error); }
                    capturePending = null;
                    captured();
                }
                if (capturePending == null && captures.Count > 0)
                {
                    capturePending = captures.Dequeue();
                    var v = JsonUtility.FromJson<ProofView>(capturePending);
                    // After a picture with other switches the next ones show the app as it starts.
                    if (!string.IsNullOrEmpty(v.setting)) graphics.Show(v.setting);
                    else if (settingShown) graphics.Show("quest3");
                    settingShown = !string.IsNullOrEmpty(v.setting);
                    eye.transform.position = Space.Point(v.x, v.y, v.z);
                    eye.transform.rotation = Quaternion.Euler(-v.pitch, -v.yaw, 0);
                    eye.fieldOfView = v.fov;
                    eye.aspect = (float)PictureWidth / v.height;
                    if (captureTexture == null || captureTexture.height != v.height)
                    {
                        eye.targetTexture = null;
                        if (captureTexture != null) Destroy(captureTexture);
                        captureTexture = new RenderTexture(PictureWidth, v.height, 24, RenderTextureFormat.ARGB32);
                        eye.targetTexture = captureTexture;
                    }
                    captureFrame = Time.frameCount + 3;
                    fadeQuad.SetActive(false);
                }
                scene.DrawPictures();
                scene.Draw(eye);
            }
            catch (Exception error) { Fail(error); }
        }

        private bool settingShown;

        [Serializable] private sealed class ProofView
        {
            public string name, setting;
            public float x, y, z, yaw, pitch, fov;
            public int height;
            public bool optional;
        }

        private void SaveCapture(ProofView view)
        {
            var drawCount = draws.Valid ? draws.LastValue : -1;
            var triangleCount = triangles.Valid ? triangles.LastValue : -1;
            var triangleLimit = view.name == "shack-reference" ? 200000 : PictureTriangleLimit;
            var withinBudget = drawCount > 0 && drawCount <= PictureDrawLimit &&
                triangleCount > 0 && triangleCount <= triangleLimit;
            var setting = !string.IsNullOrEmpty(view.setting);
            var title = setting ? $"{view.name}-{view.setting}" : view.name;
            if (!withinBudget && !view.optional) PicturesOverBudget++;
            budgetLog.WriteLine(FormattableString.Invariant($"{title},{drawCount},{triangleCount},{withinBudget}"));
            Debug.Log($"Scene picture {view.name} {drawCount} draws, {triangleCount} triangles");
            if (view.name is "campground-campsite" or "morning-campsite") Debug.Log(scene.Describe());
            var previous = RenderTexture.active;
            var bitmap = new Texture2D(PictureWidth, view.height, TextureFormat.RGB24, false);
            try
            {
                RenderTexture.active = captureTexture;
                bitmap.ReadPixels(new Rect(0, 0, PictureWidth, view.height), 0, 0);
                File.WriteAllBytes(Path.Combine(proofOutput, $"{(setting ? "setting" : "unity")}-{title}.png"), bitmap.EncodeToPNG());
            }
            finally
            {
                RenderTexture.active = previous;
                Destroy(bitmap);
            }
        }

        private void Report()
        {
            var frame = Time.unscaledDeltaTime;
            var js = scriptTime.Elapsed.TotalMilliseconds;
            var draw = draws.Valid ? draws.LastValue : -1;
            if (frameLog != null)
                frameLog.WriteLine(FormattableString.Invariant($"{Time.frameCount},{frame * 1000:F3},{js:F3},{draw}"));
            reportTime += frame;
            reportScript += js;
            reportFrames++;
            worstFrame = Mathf.Max(worstFrame, frame);
            if (!Proof) FrameTimingManager.CaptureFrameTimings();
            if (reportTime < 1) return;
            var message = string.Format(CultureInfo.InvariantCulture, "Crater Lake {0:F2} ms/frame, {1:F2} ms script, {2} draws",
                reportTime * 1000 / reportFrames, reportScript / reportFrames, draw);
            if (!Proof)
            {
                var gpu = FrameTimingManager.GetLatestTimings(1, timings) > 0 ? timings[0].gpuFrameTime : 0;
                var at = eye.transform.position;
                message += FormattableString.Invariant(
                    $", worst {worstFrame * 1000:F0} ms, {(double)reportSteps / reportFrames:F2} steps, GPU {gpu:F1} ms, at {at.x:F1} {at.y:F1} {at.z:F1} looking {eye.transform.eulerAngles.y:F0}");
            }
            reportSteps = 0;
            worstFrame = 0;
            Debug.Log(message);
            log.WriteLine(message);
            frameLog?.Flush();
            reportTime = reportScript = 0;
            reportFrames = 0;
        }

        private void Fail(Exception error) => Fail(error.ToString());

        internal void Fail(string message)
        {
            if (Error != null) return;
            Error = message;
            Debug.LogError(Error);
            log?.WriteLine(Error);
            if (Proof) return;
            Fade(1);
            loading ??= new BridgeLoading(eye.transform, rig, shaders[0]);
            loading.Fail(message);
        }

        private void OnDestroy()
        {
            StopAllCoroutines();
            input?.Dispose();
            env?.Dispose();
            scene?.ClosePictures();
            if (pinned.IsAllocated) pinned.Free();
            if (draws.Valid) draws.Dispose();
            if (triangles.Valid) triangles.Dispose();
            budgetLog?.Dispose();
            frameLog?.Dispose();
            log?.Dispose();
            if (captureTexture != null) Destroy(captureTexture);
            if (UnityCalls.Bridge == this) UnityCalls.Bridge = null;
        }
    }
}

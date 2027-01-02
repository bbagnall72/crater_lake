using Puerts;
using UnityEngine.Scripting;

namespace CraterLake
{
    [Preserve]
    public static class UnityCalls
    {
        internal static UnityBridge Bridge;
        public static double Now() => UnityEngine.Time.realtimeSinceStartupAsDouble * 1000;
        public static void Request(int id, int kind, string path, ArrayBuffer bytes) => Bridge.Request(id, kind, path, bytes);
        public static void Blob(ArrayBuffer bytes) => Bridge.Blob(bytes.Bytes);
        public static void Resource(int kind, int id, string json) => Bridge.Resource(kind, id, json);
        public static void Commit(int count, int end) => Bridge.Commit(count, end);
        public static string Read(string key) => Bridge.Read(key);
        public static void Save(string key, string value) => Bridge.Save(key, value);
        public static void AudioSet(int id, float loud, float pitch, float wall) => Bridge.Audio.Set(id, loud, pitch, wall);
        public static void AudioStop(int id, float fade) => Bridge.Audio.Stop(id, fade);
        public static void AudioRelease(int id) => Bridge.Audio.Release(id);
        public static void AudioShelter(float part, float quiet) => Bridge.Audio.Shelter(part, quiet);
        public static void Buzz(bool left, float strength, float ms) => BridgeInput.Buzz(left, strength, ms);
        public static void Fade(float opacity) => Bridge.Fade(opacity);
        public static void Ready() => Bridge.Ready();
        public static string Options() => Bridge.Options();
        public static void SetOption(string id, int value) => Bridge.SetOption(id, value);
        public static string Stats() => Bridge.Stats();
        public static void Quit() => UnityEngine.Application.Quit();
        public static void Failed(string message) => Bridge.Fail(message);
        public static void Capture(string view) => Bridge.QueueCapture(view);
        public static void TestResult(string result) => Bridge.Result = result;
        public static void PictureWarning(string message) => UnityEngine.Debug.LogWarning(message);
        public static void ScenePicturesFinished() => Bridge.ScenePicturesDone = true;
    }
}

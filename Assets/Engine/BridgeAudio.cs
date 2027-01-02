using System.Collections.Generic;
using UnityEngine;

namespace CraterLake
{
    internal sealed class BridgeAudio
    {
        private sealed class Voice
        {
            internal AudioSource source;
            internal AudioLowPassFilter filter;
            internal SoundData data;
            internal float volume, wall, fadeStart, fadeEnd;
            internal float appliedVolume = -1, appliedMuffle = -1;
            internal Vector3? position;
            internal bool finishRegion;
        }

        internal readonly Dictionary<string, AudioClip> Clips = new();
        private readonly Dictionary<int, Voice> voices = new();
        private readonly Dictionary<string, AudioClip> synths = new();
        private readonly List<int> ended = new();
        private readonly HashSet<string> forgotten = new();
        private readonly List<string> unused = new();

        internal void Keep(string file) => forgotten.Remove(file);
        internal void Forget(string file) => forgotten.Add(file);

        private readonly BridgeScene scene;
        private float shelter, quiet;

        internal BridgeAudio(BridgeScene scene) => this.scene = scene;

        internal void Start(int id, SoundData data)
        {
            Stop(id, 0);
            var clip = string.IsNullOrEmpty(data.file) ? Synthesize(data) : Clips.GetValueOrDefault(data.file);
            if (clip == null) return;
            var game = new GameObject(data.effect ?? data.kind);
            var source = game.AddComponent<AudioSource>();
            var voice = new Voice { source = source, filter = game.AddComponent<AudioLowPassFilter>(), data = data };
            voices.Add(id, voice);
            source.clip = clip;
            var offset = data.region?.Length == 2 ? data.region[0] : data.offset;
            source.time = Mathf.Clamp(offset, 0, Mathf.Max(0, clip.length - 0.01f));
            source.loop = data.kind == "ambience" || (data.kind == "loop" && data.region?.Length != 2);
            source.spatialBlend = data.position?.Length == 3 || data.follow != 0 ? 1 : 0;
            source.rolloffMode = AudioRolloffMode.Logarithmic;
            source.minDistance = Mathf.Max(0.05f, data.reach);
            source.maxDistance = Mathf.Max(source.minDistance * 2, source.minDistance * 15 / Mathf.Max(0.1f, data.rolloff));
            source.dopplerLevel = 0;
            if (data.position?.Length == 3) game.transform.position = Space.Point(data.position);
            Move(voice);
            Set(id, data.loud, data.pitch, data.wall);
            source.Play();
        }

        private AudioClip Synthesize(SoundData data)
        {
            var key = data.effect ?? data.kind;
            if (synths.TryGetValue(key, out var found)) return found;
            const int rate = 22050;
            var seconds = data.synth?.seconds ?? (data.kind == "ambience" ? 4f : Mathf.Max(0.06f, data.duration));
            var wave = new float[Mathf.CeilToInt(seconds * rate)];
            var random = new System.Random(784);
            var phase = 0f;
            var smooth = 0f;
            for (var i = 0; i < wave.Length; i++)
            {
                var t = i / (float)wave.Length;
                var noise = (float)(random.NextDouble() * 2 - 1);
                if (data.ambience != null)
                {
                    smooth = Mathf.Lerp(smooth, noise, Mathf.Clamp01(data.ambience.filter / rate));
                    wave[i] = smooth * (0.7f + 0.25f * Mathf.Sin(t * Mathf.PI * 4)) +
                        Mathf.Sin(i * data.ambience.tone * Mathf.PI * 2 / rate) * 0.035f;
                }
                else
                {
                    var tone = data.synth?.tone ?? 40;
                    phase += Mathf.Lerp(tone, data.synth?.end ?? tone, t) * Mathf.PI * 2 / rate;
                    var envelope = Mathf.Min(t * 60, 1) * (1 - t) * (1 - t);
                    wave[i] = envelope * (Mathf.Sin(phase) * (data.synth == null ? 0.05f : 0.65f) +
                        noise * (data.synth?.noise ?? 0.3f));
                }
            }
            var clip = AudioClip.Create(key, wave.Length, 1, rate, false);
            clip.SetData(wave, 0);
            synths.Add(key, clip);
            return clip;
        }

        internal void Set(int id, float loud, float pitch, float wall)
        {
            if (!voices.TryGetValue(id, out var voice)) return;
            voice.volume = loud;
            voice.wall = wall;
            voice.source.pitch = Mathf.Clamp(pitch, 0.01f, 3);
            Volume(voice, 1);
        }

        internal void Shelter(float part, float dim) { shelter = part; quiet = dim; }

        private void Volume(Voice voice, float fade)
        {
            var outdoors = voice.data.outdoors || voice.data.kind == "ambience";
            var muffle = Mathf.Clamp01(Mathf.Max(voice.wall, outdoors ? shelter : 0));
            var volume = Mathf.Clamp01(voice.volume * fade * (outdoors ? 1 - quiet * shelter : 1));
            if (volume != voice.appliedVolume) voice.source.volume = voice.appliedVolume = volume;
            if (muffle == voice.appliedMuffle) return;
            voice.appliedMuffle = muffle;
            var enabled = muffle > 0.001f;
            voice.filter.enabled = enabled;
            if (enabled) voice.filter.cutoffFrequency = Mathf.Lerp(22000, 500, muffle);
        }

        internal void Release(int id)
        {
            if (voices.TryGetValue(id, out var voice)) { voice.finishRegion = true; voice.source.loop = false; }
        }

        internal void Stop(int id, float fade)
        {
            if (!voices.TryGetValue(id, out var voice)) return;
            if (fade > 0)
            {
                voice.fadeStart = Time.unscaledTime;
                voice.fadeEnd = voice.fadeStart + fade;
                return;
            }
            Object.Destroy(voice.source.gameObject);
            voices.Remove(id);
        }

        private void Move(Voice voice)
        {
            if (voice.data.follow != 0 && scene.Position(voice.data.follow, out var position) &&
                (!voice.position.HasValue || !voice.position.Value.Equals(position)))
            {
                voice.position = position;
                voice.source.transform.position = position;
            }
        }

        internal void Update()
        {
            unused.Clear();
            foreach (var file in forgotten)
            {
                if (!Clips.TryGetValue(file, out var clip)) continue;
                var active = false;
                foreach (var voice in voices.Values) if (voice.source.clip == clip) { active = true; break; }
                if (active && clip != null) continue;
                if (clip != null) Object.Destroy(clip);
                Clips.Remove(file);
                unused.Add(file);
            }
            foreach (var file in unused) forgotten.Remove(file);
            ended.Clear();
            foreach (var pair in voices)
            {
                var voice = pair.Value;
                if (!voice.source.isPlaying || (voice.fadeEnd > 0 && Time.unscaledTime >= voice.fadeEnd))
                {
                    ended.Add(pair.Key);
                    continue;
                }
                Move(voice);
                var region = voice.data.region;
                if (!voice.finishRegion && region?.Length == 2 && voice.source.time >= region[1]) voice.source.time = region[0];
                Volume(voice, voice.fadeEnd > 0 ? Mathf.InverseLerp(voice.fadeEnd, voice.fadeStart, Time.unscaledTime) : 1);
            }
            foreach (var id in ended) Stop(id, 0);
        }
    }
}

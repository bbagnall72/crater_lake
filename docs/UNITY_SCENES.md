# Unity scenes through the morning

The Unity app uses the shared story and physics. The Scenes page starts each chapter at its story checkpoint. The drive carries the live truck and the prewarmed campground through the handoff. `AreaLook` is the Unity entry point for future area art. `RoadsideArt` owns the authored shack and roadside lighting while that area is active. The other areas draw the shared meshes and use their own camera limits, lights, background and fog.

## Host audit

| Browser capability | Used by | Unity counterpart and remaining differences |
| --- | --- | --- |
| DOM canvas and text | HUD, signs, instruments, fire and moon textures, campground props and dream | The JS canvas records drawing commands. `BridgeCanvas` draws them into native textures. Font metrics and soft shadows can differ. |
| Images and file loading | All areas. GLB images are used by the truck, office, tents and dream props. | `UnityHost.image` / `fetch` load Resources or StreamingAssets and decode embedded images. The build stages AVIF and WebP as PNG, including WebP images in GLBs. |
| Video textures | No instances in these areas | No video asset or native decoder required for this story. |
| Skin, bones and morphs | Shared people and animated models | Existing skinned renderer, bind poses, bone transforms and morph weights are streamed with the scene. OpenGame/Mixamo downloads are omitted and the shared fallback people are used. |
| Points and lines | Campground particles and dream details | Native mesh topology. Points use the platform point size. |
| Sprites | Lights and ambience | Native plane, with camera-facing billboard in the bridge. |
| Instanced geometry | Wheat, trees, distant scenery, moon, tent details and particles | Native shared shapes and instance batches. Fire and smoke carry their own offset, size and age data. |
| BatchedMesh | No instances in these areas | No new path required. Static geometry already comes through merged meshes, groups and index ranges. |
| Custom shaders and material hooks | Road ground, wheat, dust and water. Campground windows, night lighting, fire, smoke, moon and eyelids. Dream tent, sky, meadow, shadows, reveal and parade. | `Bridge.shader` draws camp fire and smoke, the moon, bedtime eyelids, dream dome and reveal veil. The other effects use their shared geometry, colors or textures with plain bridge shading. Their gradients, blends and animation can differ. |
| Fog, sky and background | Drive, campground night and morning, and dream | Native linear and exponential fog and solid background clear. Shared sky meshes and their camera callbacks render through the bridge. Roadside sky, sun and bake are scoped to its look. |
| Render targets and prewarming | Parked truck mirrors, campground terrain and dream warmup | Parked mirrors use a Unity render texture drawn from the game's mirror camera. Tiny warmup targets upload geometry and textures to the native cache. Moving reflections still use approximation. |
| Workers, events and WASM | Drive terrain, shared physics, radio, dream prop decimation | The unavailable-worker event lets the shared drive code construct terrain on the main thread. The radio forwards its event through the host. The build uses wasm2js Rapier and the dream keeps full prop geometry where Meshopt simplification is unavailable. |
| Audio | Engine, radio, positional ambience, voices and music | Staged OGG clips play through the shared audio host. Native voice PCM feeds the existing lip animation. Native sources and unused clips are released after a handoff. |

Inactive bridge renderers and their unused geometry, material and texture resources are released, except during the scripted preload and handoff. The persistent truck and crossfading audio are retained while in use. Imported roadside art still has serialized references in the Unity scene. Shared JS caches may retain source assets in V8.

## Package and measurements

The staged asset count rose from 269 to 726. Asset payload rose from 34,605,760 to 116,992,191 bytes, adding 82,386,431 bytes (78.57 MiB) before APK compression. The bundled scripts and the APK itself are measured separately. The final compressed APK size requires a Unity build.

`node tests/unity-areas.mjs` runs the shared story in the host with neither DOM nor WebAssembly. Its output lists wall time for each named wait, in milliseconds. It samples scene submissions and indexed triangles every 24 simulation frames and at area entry. These counts exclude native culling, shadows, shaders, and authored roadside art. They cannot verify the 72 Hz headset target. JSON goes to `web/tests/out/unity-areas.json` on success and `web/tests/out/unity-areas-failure.json` if a story step fails.

## Picture review

The browser is the reference for the new scenes. First review, at the cabin, parking turn and tent openings. The windshield frames a narrow road between ochre verges (`#bf9e69`) and a pale sky (`#d0d8e1`), with a charcoal dashboard (`#404043`). The low campground office has a broad muted green roof (`#314f37`), warmly lit walls and pines that nearly disappear into the night (`#0a1001`). Diagonal seams and webbing distinguish the blue dream fabric (`#1e293f`, `#25324c`) from the morning's taupe fabric (`#aba28b`). Geometry outside these views comes from the shared scenes.

The second review adds the player-height meadow and morning campsite views. The tent views alone could hide a missing sky or a roadside sun leaking into the dream. The bridge now carries each camera's clip range, calls the road sky's camera hook and switches to the current area's fog and clear color. Unity cannot be run in this workspace. CI captures the paired poses and adds `scenes.jpg` to the release when pairs are available. Extra proof failures do not gate publishing.

The resulting browser meadow frame shows the moon centered above the green field with the tilted sky and the treeline visible. The morning campsite frame shows the tent roof in direct sunlight with the thin tree shadows crossing the path. Those frames give CI two checks for how the lighting and depth differ from the enclosed tent views.

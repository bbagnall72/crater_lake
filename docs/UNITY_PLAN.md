# The Unity version

Brian, 2027-01-01: "I would like to start making two versions of the game that coexist. … hopefully they share a fair amount of code, and they should basically play identical. … I want to have that Unity version that I can upload to the headset and see what it's actually going to look like for the final game." Scene 1 only, until it looks good (since 2027-01-02 also the drive, the campground, the dream and the morning: `UNITY_SCENES.md`). The Blender shack (`web/tools/art/kept/shack/`), good lighting, Unity's effects. The browser version stays: puzzles, recordings and hands are worked out there first.

## One game, two pictures
The TypeScript in `web/src` is the game in both versions. Unity runs the same code; only the drawing, the sound and the headset come from Unity.

| Part | Browser | Unity |
|---|---|---|
| Story, puzzles, hands, parts, physics (Rapier), timing | `web/src` | the same `web/src`, built as one file, running in V8 through PuerTS |
| Where everything is | three.js scene graph | the same scene graph; each frame the changes go to Unity objects of the same name |
| Look | three.js materials, baked light | URP: Blender models, physically based materials, real lights and shadows, fog, particles |
| Sound | Web Audio | AudioSources at the same places, the same recordings |
| Headset, controllers, buzz | WebXR | OpenXR, handed to the game as the same kind of input |

So a puzzle fixed in the browser is fixed in Unity with the next build. What Unity adds is a look for a thing, never a rule. Instead of the Lua, Yarn and C# game logic of `ENGINE_SPEC.md` (written before the prototype existed).

## Places
- `web/src/host/`: what the game asks of the machine it runs on. `web/unity/`: the entry for Unity and its build.
- `Assets/Engine/`: C# of the bridge. `Assets/Game/CraterLake/Roadside/`: models, materials, light of scene 1. `Assets/Editor/`: building by script; nobody has to open the editor.
- `.github/workflows/unity.yml`: GitHub builds the app and takes pictures. Needs the secrets `UNITY_LICENSE`, `UNITY_EMAIL`, `UNITY_PASSWORD`. The app is attached to a release, for the headset to download.

## Steps
1. The game without a browser: `web/src` runs in plain V8 (tested in Node) and plays scene 1 to the end.
2. Unity project, build on GitHub, an app that starts on the Quest 3.
3. Bridge: shapes, movements, pictures, text, sound, hands. Scene 1 plays in Unity with the browser's look.
4. The look: Blender shack, truck, wheat, road, sky, light from outside through the cracks, flashlight with shadows, dust in the beam, steam.
5. 72 frames a second on the Quest 3, measured by Brian.

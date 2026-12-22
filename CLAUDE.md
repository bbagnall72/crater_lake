# Mystery of Crater Lake — VR Adventure Engine

Unity 6 LTS · URP · OpenXR · XR Interaction Toolkit 3 · MoonSharp Lua · Yarn Spinner · Quest 3 (ARM64, IL2CPP)
Repo root is the Unity project root. Design docs in `docs/`. Full spec: `docs/ENGINE_SPEC.md`. Schedule: `docs/MILESTONES.md`.

## Rules
- Engine code lives in `Packages/com.bagnall.vradventure`. Game content lives in `Assets/Game`. Never mix them.
- Game logic is Lua + JSON + Yarn under `Assets/Game/CraterLake`. No puzzle logic in C#. Engine C# only adds generic verbs.
- Ron Gilbert rule: no assets under `Assets/Game/Art` for a room until its `room.json` has `"stage": "proven"`.
- Cutscenes lock locomotion and show the letterbox. Head tracking is never disabled. Rig moves only by fade-teleport.
- Desktop-mode playtest (XRI Device Simulator) before any headset build. Batch headset builds; they are slow on this CPU.
- Machine: Intel iGPU, 12 GB RAM, no Quest Link. Keep editor scenes light. Unity Editor is installed on D:.
- Every finished task moves from this file to `docs/HISTORY.md`. Ideas not for this week go to `docs/ROADMAP.md`. Keep this file under 60 lines.

## Coding standards
- C#: namespace `VRAdventure.<Area>`, one class per file, one asmdef per Runtime/Editor folder, no static singletons except `GameDirector.Instance`.
- Lua: snake_case; one `room.lua` per room; handlers registered with `on(event, id, fn)`; no globals except the engine API.
- IDs: dotted lowercase, room-scoped: `truck.hood`, `truck.plug_socket`, `house.drawer_2`.
- Audio filenames: `VO_<char>_<node>_<nn>`, `MUS_<name>`, `AMB_<name>`, `SFX_<name>`. Models: `MDL_<name>`. Concepts: `CON_<room>_<nn>`.
- Commits at the end of each milestone day, message `Day N: <what>`.

## Active tasks (Week 1: Foundation)
- [ ] Day 1: Unity Hub + Unity 6 LTS (Android, OpenJDK, SDK/NDK) on D:. ffmpeg, git-lfs. Quest 3 dev mode. Unity project created here (URP, Android, ARM64, IL2CPP, Vulkan).
- [ ] Day 2: OpenXR + XRI 3 + Starter Assets + Device Simulator. Boot scene with XR Origin. Grab a cube in desktop mode.
- [ ] Day 3: First APK on headset via `Tools/deploy.ps1`. Verify 72/90 Hz, hands, grab. Record build time in HISTORY.md.
- [ ] Day 4: Engine package skeleton + asmdefs + folder layout. ProBuilder. Greybox kit (floor, wall, crate, table, door frame, ramp).
- [ ] Day 5: Docs pass. Commit "Day 5: foundation".

## Read when needed
`docs/ENGINE_SPEC.md` · `docs/MILESTONES.md` · `docs/ROADMAP.md` · `docs/HISTORY.md` · `docs/*.txt` (story, puzzles, design rules)

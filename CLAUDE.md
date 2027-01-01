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
- Git: `main` is the only branch. Commit and push straight to it; no feature branches or pull requests.

## Active tasks (browser prototype first)
Order of work (Brian, 2026-12-22): prototype all 17 areas in the browser as playable grey rooms until they are right. Graphics and sound come after that. Since 2027-01-01 scene 1 is also made in Unity from the same TypeScript game code: `docs/UNITY_PLAN.md` (it replaces the Lua and C# game logic rules above); the browser version stays.
The plan, the story and the status of each area: `docs/PROTOTYPE_PLAN.md`. How to build one: `web/BUILDING_AREAS.md`. Read both before working on an area.
The prototype is the WebXR page in `web/` (three.js, Rapier physics, TypeScript, Vite). The Unity, C# and Lua rules above do not apply there.
- One area is one folder, `web/src/areas/<id>/`. Sessions work at the same time: stay in your folder.
- `web/src/story.ts` fixes the order, flags, items and exits. `web/src/engine` is shared by all areas.
- Hand 3D models and larger coding tasks to GPT to save Claude usage, one at a time, cheapest model first (Brian, 2026-12-26: never run the 5-hour allowance dry): `web/tools/gpt/README.md`. Look its work over critically and send it back until the quality is high enough (Brian, 2026-12-26). Log what it did well and badly in `docs/GPT_NOTES.md`.
- Before pushing, run `npm run build` and `npm run test:area <id>` in `web/`; after a change in `engine`, `npm test`.
- Before changing how hands or things behave, look at Brian's recordings: `web/tools/play/README.md` (`play-logs/` on `main`; main moves while you work, fetch before pushing).
Page: https://bbagnall72.github.io/crater_lake/ , published by `.github/workflows/pages.yml` on every push to `main`. `?area=<id>` opens an area.
- [ ] Brian plays each area on the Quest 3 (area 1: 72 FPS everywhere, 2026-12-24). Record the frame rate (Y menu, top line) in `docs/HISTORY.md`.

## Read when needed
`docs/PROTOTYPE_PLAN.md` · `web/BUILDING_AREAS.md` · `docs/ENGINE_SPEC.md` · `docs/MILESTONES.md` · `docs/ROADMAP.md` · `docs/HISTORY.md` · `docs/*.txt` (story, puzzles, design rules)

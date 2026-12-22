# MILESTONES — 30-day engine and prototype schedule

## Current order: browser prototype first

1. **Browser test room**: done.
2. **Shared systems** (`web/src/engine`): areas, menu, saved progress, notepad, sack, voices, characters, puzzle parts.
3. **Area 1**, roadside and abandoned house, as the worked example.
4. **Areas 2 to 17** in parallel, one folder each, as plain grey rooms. The list and status are in `docs/PROTOTYPE_PLAN.md`.
5. **Play and change** every area on the Quest 3 until Brian calls it proven.
6. **Graphics and sound**, only for proven areas.

Still open: whether the finished game stays in the browser or is built in Unity. The Unity days below are on hold until that is decided.

One focused session per day. Days are sequential, not calendar-bound. Each day has a "done when" test. Move each finished day's line to `HISTORY.md`.

Execution model: Claude Opus 5 does the coding; the developer installs software, wears the headset, and judges fun.

## Week 1: Foundation

**Day 1 — Environment.** Install Unity Hub to D:, Unity 6 LTS with Android Build Support, OpenJDK, Android SDK/NDK. Install ffmpeg and git-lfs. Enable developer mode on the Quest 3. `git init`, `.gitignore`, LFS patterns for `.png .jpg .ogg .wav .glb .fbx .psd`. Create the Unity project in this folder: URP template, Android platform, ARM64, IL2CPP, Vulkan, Quest 3 in XR settings.
Done when: the project opens, the platform is Android, and `adb devices` lists the headset.

**Day 2 — XR baseline.** Add OpenXR plugin, XR Interaction Toolkit 3, Starter Assets sample, XR Device Simulator. Create `Boot.unity` with XR Origin, hands, a floor and a cube.
Done when: the cube can be grabbed and thrown in Play mode with the simulator.

**Day 3 — First headset build.** Write `Tools/deploy.ps1` (batch build, install, launch, logcat). Build and run on the Quest 3.
Done when: the cube demo runs on the headset at 72 Hz or better, and the build time is recorded in `HISTORY.md`.

**Day 4 — Engine skeleton.** Create `Packages/com.bagnall.vradventure` with `package.json`, Runtime and Editor asmdefs, the folder layout from the spec. Add ProBuilder. Build the greybox kit prefabs and three flat materials.
Done when: the package shows in Package Manager and a greybox room can be assembled from the palette in five minutes.

**Day 5 — Docs and commit.** Reconcile spec and schedule with what Days 1–4 taught. Set Week 2 tasks in `CLAUDE.md`.
Done when: commit "Day 5: foundation" exists and `CLAUDE.md` is under 60 lines.

## Week 2: Engine core

**Day 6 — Lua host.** Add MoonSharp. `LuaHost` with sandbox, `UserData` registration, `link.xml`. Run `log("hello")` from a file on the headset.
Done when: a Lua file logs on the headset in an IL2CPP build.

**Day 7 — Scheduler.** `ScriptScheduler` coroutines: `wait`, `wait_for`, `wait_until`, `run`, `on/off/emit`. Editor hot reload.
Done when: a script that waits 2 s then logs works, and editing the file in Play mode re-runs it.

**Day 8 — State and saves.** `GameState` store, `state.*` and `inventory.*` API, `SaveSystem` with autosave and three slots.
Done when: a flag set in Lua survives quit and reload.

**Day 9 — Rooms.** `RoomManager` additive loading, `SpawnPoint`, `Exit`, `FadeOverlay`, `room.on_enter/on_exit`. Two greybox rooms joined by a door.
Done when: walking through the door fades, switches rooms, and runs both hooks.

**Day 10 — Manifest and events.** `room.json` loader, `ObjectId`, `EventBus`, manifest props applied at load, object state restore. Validator v0: id cross-check between Lua, manifest and scene.
Done when: a manifest typo is reported by the validator and a correct one loads. Commit "Day 10: core".

## Week 3: Interaction verbs

**Day 11 — Grab and socket.** `Grabbable`, `SocketSlot` with tag filter, snap SFX + haptic, `lock/unlock`, `initial` item.
Done when: the wrong plug is refused, the right plug clicks in, and `socket_filled` reaches Lua.

**Day 12 — Hinges and mechanisms.** `HingePart` (door, hood, drawer slide), `Lever`, `Button`, `Dial`.
Done when: a hood opens with a latch, a lever reports notches, a drawer slides.

**Day 13 — Pads, breakables, zones.** `PressurePad` modes, `Breakable` with fractured swap, `ZoneTrigger`. Greybox boulder-through-wall test.
Done when: a rolling boulder breaks the wall and `broken` fires.

**Day 14 — Inventory and inspect.** `InventorySack` (left trigger, stick cycle, one-item rule), `Inspectable` card.
Done when: an item can be stored, cycled, retrieved and dropped; inspect text shows.

**Day 15 — Notepad and recovery.** `Notepad` with handwritten font, add/check, page flip. `ItemRecovery` anchor return.
Done when: objectives appear and check off; an item thrown off-map returns. Commit "Day 15: verbs".

## Week 4: Cutscenes and dialogue

**Day 16 — Cutscene director.** State machine, `Letterbox`, `LocomotionGate`, fade-teleport to `DirectorMark`.
Done when: bars slide in, locomotion is dead, head tracking works, bars slide out.

**Day 17 — Cutscene scripting.** `cutscene.define/play/begin/finish`, `skippable` hold-to-skip, `on_skip`.
Done when: a Lua cutscene plays and can be skipped, leaving the correct end state.

**Day 18 — Dialogue.** Yarn Spinner, `YarnBridge`, `SubtitlePanel`, `say()`, `VoiceBank` line-id mapping.
Done when: a Yarn node runs with subtitles and a placeholder VO clip, and a missing clip falls back cleanly.

**Day 19 — Audio systems.** `AmbienceZone`, `WindSystem`, `MusicController` layered states, `SfxPlayer`.
Done when: walking between two zones crossfades beds and `play_music("tension")` swaps layers.

**Day 20 — Bow test.** `Bow`, `Projectile`, river `ItemRecovery` path, lever target.
Done when: an arrow hits the lever to drop a bridge and a missed arrow floats back. Commit "Day 20: cutscene+dialogue".

## Week 5: Tools

**Day 21 — Room Builder.** Editor window: new room from template, manifest sync with component drop, greybox palette, play from here.
Done when: a new room with three manifest objects is playable in under ten minutes without touching the Project window.

**Day 22 — Cutscene Composer + free-tier research.** Editor window listing and playing cutscenes, Timeline creation. Verify current free tiers for image, 3D, voice, music APIs; record in `ROADMAP.md`.
Done when: a cutscene is launched from the window, and the roadmap lists working free tiers with limits.

**Day 23 — Asset ingest.** `Tools/ingest.py` audio pipeline (ffmpeg, loudnorm, trim), Unity `AssetPostprocessor` presets, GLB normalize + prefab.
Done when: an MP3 and a GLB dropped in `Incoming/` appear in Unity correctly configured.

**Day 24 — AI helpers.** `gen_concepts.py` with HTML contact sheet; `gen_vo.py` from Yarn diff.
Done when: a room brief yields a contact sheet, and a new Yarn line yields a named MP3 in `Incoming/`.

**Day 25 — Validator v1.** All spec rules, editor menu and CLI, pre-commit hook.
Done when: each rule has a failing fixture that is reported. Commit "Day 25: tools".

## Week 6: First proven room

**Day 26 — Roadside brief to content.** Claude writes `room.json`, `room.lua`, `dialogue.yarn`, objectives for the breakdown room. Greybox with Room Builder.
Done when: the room loads and passes the validator.

**Day 27 — Roadside puzzle.** Hood hinge, fouled plug removal, house search (drawers, shelf, porch), new plug install, engine rumble. Alternate solution path noted (gas can). Desktop playtest.
Done when: the puzzle is completable flat in the intended order and in at least one unintended order.

**Day 28 — Headset playtest.** Build, play, fix comfort and reach issues. Sky-pulse cutscene at the end.
Done when: the developer completes the room in VR without soft-locks and the cutscene locks and releases correctly.

**Day 29 — External playtest.** One friend plays blind. Observe with the design doc's criteria: exploration, curiosity, "one more room".
Done when: notes are in `HISTORY.md` measurements with three concrete changes.

**Day 30 — Retrospective.** Apply changes, decide `proven` or iterate. Move Weeks 1–6 to `HISTORY.md`. Write Week 7 into `CLAUDE.md`.
Done when: `room.json` stage is decided and `CLAUDE.md` shows only the next five days.

## After Day 30
See `ROADMAP.md` section 1 for the room order and section 3 for the art pipeline that starts with the first proven room.

# VR Adventure Engine — Specification

Reusable, data-driven VR adventure engine for Quest 3, built on Unity 6. The engine is generic; a game is a folder of rooms, scripts, dialogue and assets. First game: *The Mystery of Crater Lake*.

Design lineage: SCUMM. Engine provides verbs, rooms, objects, a script scheduler and a cutscene director. Content provides everything else.

---

## 0. Stack

| Layer | Choice |
|---|---|
| Engine | Unity 6 LTS, Universal Render Pipeline, Vulkan, ARM64, IL2CPP |
| XR | OpenXR plugin + XR Interaction Toolkit 3.x (grab, sockets, locomotion, climb, Device Simulator) |
| Meta-specific | Meta XR Core SDK added only when a feature needs it (passthrough, hand tracking, spatial audio) |
| Scripting | Lua 5.2 via MoonSharp (pure C#, MIT) |
| Dialogue | Yarn Spinner for Unity |
| Greybox | ProBuilder + greybox prefab kit |
| Data | JSON manifests, JSON saves |
| Tools | Unity editor windows (C#) + Python 3 CLIs + ffmpeg |

Target: 72 Hz minimum on Quest 3, 90 Hz goal. Foveated rendering on. Fixed physics step 1/72.

## 1. Folder layout

```
<repo root>                       Unity project root, git root
  CLAUDE.md  ROADMAP.md  HISTORY.md
  docs/                           design docs, this spec, MILESTONES.md
  Packages/com.bagnall.vradventure/
    package.json
    Runtime/
      Core/         GameDirector, GameState, SaveSystem, EventBus, FadeOverlay
      Scripting/    LuaHost, ScriptScheduler, LuaApi.*, LuaHotReload (editor only)
      Interaction/  ObjectId, Grabbable, SocketSlot, HingePart, Lever, Button, Dial,
                    PressurePad, Breakable, Ignitable, Bow, Projectile, ItemRecovery,
                    Inspectable, ZoneTrigger
      Player/       PlayerRig, LocomotionGate, InventorySack, Notepad, DesktopInput
      Cutscene/     CutsceneDirector, Letterbox, DirectorMark, TimelineBridge
      Dialogue/     YarnBridge, SubtitlePanel, VoiceBank
      Audio/        AmbienceZone, WindSystem, MusicController, SfxPlayer
      Rooms/        RoomManager, RoomManifest, SpawnPoint, Exit
    Editor/
      RoomBuilder/  CutsceneComposer/  AssetImport/  Validator/  GreyboxKit/
  Assets/
    Boot.unity                    persistent scene
    Game/CraterLake/
      game.json                   game-wide manifest (start room, characters, objectives)
      game.lua                    global hooks
      Rooms/<RoomId>/             room.unity  room.json  room.lua  dialogue.yarn
      Audio/VO  Audio/Music  Audio/Ambience  Audio/SFX
      Art/                        empty until rooms are proven
    Greybox/                      prefabs + flat materials
  Tools/                          ingest.py gen_concepts.py gen_vo.py gen_model.py validate.py deploy.ps1
  Incoming/                       drop folder (gitignored)
```

## 2. Core runtime

### 2.1 Boot scene
Always loaded. Holds the player rig, `GameDirector`, `LuaHost`, `RoomManager`, `SaveSystem`, `EventBus`, `CutsceneDirector`, audio managers, `FadeOverlay`, `Letterbox`. Rooms load additively on top.

### 2.2 GameDirector
Top-level state machine: `Boot → Title → Loading → Playing ↔ Cutscene`, with `Paused` reachable from `Playing` and `Cutscene`. Ticks the `ScriptScheduler` once per frame. Exposes `GameDirector.Instance` (the one allowed singleton).

### 2.3 GameState
Flat store serialized to JSON:
```json
{ "room": "roadside", "spawn": "start",
  "flags": { "hood_open": true }, "vars": { "arrows_fired": 3 },
  "inventory": ["item.sparkplug_new"], "notepad": { "what_was_that": false },
  "objects": { "truck.plug_socket": { "filled": "item.sparkplug_old" } } }
```
Object states are written by interaction components on change and restored on room load. Autosave on room exit. Manual slots 1–3.

### 2.4 EventBus
Typed C# events, each carrying the source `ObjectId` and a payload. Lua subscribes by `(event, id)`.

| Event | Source | Payload |
|---|---|---|
| `grabbed`, `released` | Grabbable | hand |
| `socket_filled`, `socket_emptied` | SocketSlot | item id |
| `hinge_opened`, `hinge_closed`, `hinge_angle` | HingePart | angle |
| `lever_changed`, `button_pressed`, `dial_changed` | mechanisms | value |
| `pad_pressed`, `pad_released` | PressurePad | item id, mass |
| `broken` | Breakable | impact |
| `ignited`, `burned_out` | Ignitable | source id |
| `hit` | Projectile | target id |
| `recovered` | ItemRecovery | anchor id |
| `inspected` | Inspectable | — |
| `zone_entered`, `zone_exited` | ZoneTrigger | who (player or item id) |
| `room_entered`, `room_exited` | RoomManager | room id |
| `cutscene_started`, `cutscene_ended`, `cutscene_skipped` | CutsceneDirector | cutscene id |
| `dialogue_started`, `dialogue_ended`, `line_shown` | YarnBridge | node, line id |
| `objective_added`, `objective_checked` | Notepad | objective id |

## 3. Scripting layer

### 3.1 LuaHost
One MoonSharp `Script` per game session. Sandboxed (no `io`, `os`, `debug`). All engine types exposed via `UserData.RegisterType<T>()` and listed in `link.xml` so IL2CPP stripping cannot remove them. `game.lua` loads first, then the current room's `room.lua` on entry. Room scripts are unloaded on exit (their handlers are dropped).

### 3.2 ScriptScheduler
Every handler runs as a Lua coroutine stepped once per frame. Blocking calls yield a wait condition. Coroutines are cancelled on room exit unless marked `persist`. Errors are caught, logged with room, object id and line, shown in an editor overlay, and never crash a build.

### 3.3 Lua API reference (engine-provided globals)

```lua
-- events
on(event, id, fn)              -- subscribe; fn(payload) runs as a coroutine
off(event, id)
emit(event, id, payload)        -- script-raised custom event

-- time and flow
wait(seconds)
wait_for(event, id)             -- blocks until event fires; returns payload
wait_until(fn)                  -- blocks until fn() is true
run(fn)                         -- start a parallel coroutine

-- state
state.get(key) / state.set(key, value) / state.inc(key, n) / state.flag(key)
inventory.has(id) / inventory.add(id) / inventory.remove(id) / inventory.list()

-- objects (by dotted id)
obj(id).show() / .hide() / .enable() / .disable()
obj(id).lock() / .unlock()      -- SocketSlot, HingePart, Lever
obj(id).set(prop, value)        -- generic property on the component
obj(id).move_to(mark, seconds)  -- non-physics move (NPCs, props)
obj(id).fx(name)                -- play a named particle/sound FX child

-- actors (NPCs)
actor(id).walk_to(mark)         -- blocking
actor(id).look_at(id_or_mark)
actor(id).play(anim)

-- dialogue
say(actor_id, line_id)          -- blocking; plays VO + subtitle
dialogue.start(node)            -- blocking; runs a Yarn node
dialogue.set(var, value) / dialogue.get(var)

-- notepad
notepad.add(id, text) / notepad.check(id) / notepad.is_checked(id)

-- audio
play_sfx(name, at_id) / play_music(state) / stop_music(fade)
ambience.set(zone_id, bed, volume)

-- rooms
room.go(room_id, spawn_id)      -- fade out, switch, fade in
room.current()

-- cutscene
cutscene.define(id, fn, opts)   -- opts: { skippable = true, mark = "mark.hood_view" }
cutscene.play(id)               -- blocking
cutscene.begin(opts) / cutscene.finish()   -- inline form
fade_out(seconds) / fade_in(seconds)
play_timeline(asset_name)       -- blocking

-- misc
log(msg)
rand(min, max)
```

### 3.4 Example: roadside room script
```lua
-- Assets/Game/CraterLake/Rooms/roadside/room.lua
local R = {}

function R.on_enter(spawn)
  if not state.flag("intro_seen") then
    cutscene.play("truck_dies")
    state.set("intro_seen", true)
    notepad.add("fix_truck", "Truck died. Find out why.")
  end
  play_music("calm")
end

on("hinge_opened", "truck.hood", function()
  notepad.add("plug_looks_bad", "That spark plug is fouled. Need a fresh one.")
end)

on("socket_filled", "truck.plug_socket", function(item)
  if item == "item.sparkplug_new" then
    obj("truck.engine").fx("rumble")
    notepad.check("plug_looks_bad")
    notepad.check("fix_truck")
    obj("truck.plug_socket").lock()
    wait(1.5)
    cutscene.play("sky_pulse")
    obj("road.exit_gate").unlock()
  else
    say("player", "player.roadside.wrong_plug")
  end
end)

cutscene.define("sky_pulse", function()
  play_sfx("SFX_low_boom", "sky.source")
  obj("sky.pulse").fx("pulse")
  wait(4)
  say("player", "player.roadside.what_was_that")
  notepad.add("what_was_that", "What was that light over the lake?")
end, { skippable = true, mark = "mark.hood_view" })

return R
```

### 3.5 Hot reload (editor only)
A file watcher on `Assets/Game/**/*.lua` re-runs the current room script in Play mode. Handlers are re-registered; running coroutines are cancelled.

## 4. Room manifest

`room.json` is the declarative half of a room. Example:
```json
{
  "id": "roadside",
  "title": "Roadside breakdown",
  "stage": "greybox",
  "scene": "Rooms/roadside/room.unity",
  "spawns": { "start": "spawn.start", "from_house": "spawn.from_house" },
  "exits": [ { "id": "road.exit_gate", "to": "lake_road", "spawn": "from_roadside", "locked": true } ],
  "ambience": { "default": "AMB_dirt_road_day" },
  "objects": [
    { "id": "truck.hood", "type": "HingePart", "name": "Truck hood",
      "props": { "openAngle": 70, "latched": true } },
    { "id": "truck.plug_socket", "type": "SocketSlot", "name": "Spark plug socket",
      "props": { "acceptTag": "sparkplug", "initial": "item.sparkplug_old" } },
    { "id": "item.sparkplug_old", "type": "Grabbable", "name": "Fouled spark plug",
      "tags": ["sparkplug"], "inspect": "Black, oily. Dead." },
    { "id": "item.sparkplug_new", "type": "Grabbable", "name": "Spark plug",
      "tags": ["sparkplug"], "inspect": "Still in the box. Looks right.",
      "recovery": { "anchor": "mark.porch", "bounds": "zone.house_yard" } },
    { "id": "house.drawer_2", "type": "HingePart", "name": "Kitchen drawer",
      "props": { "kind": "slide", "travel": 0.4 } }
  ],
  "marks": ["mark.hood_view", "mark.porch"],
  "zones": ["zone.house_yard"]
}
```
Rules: every `id` here must exist as an `ObjectId` in the scene, and every id used in `room.lua` must exist here. `stage` gates art (`greybox` → `proven` → `art`).

`game.json` holds the start room, character list (id, display name, Yarn speaker, VO prefix), and the master objective list for the validator.

## 5. Interaction verbs

Every component carries an `ObjectId` (string id, set by Room Builder from the manifest) and raises EventBus events. Props are set from the manifest at load and can be changed from Lua with `obj(id).set`.

| Component | Built on | Behaviour |
|---|---|---|
| `Grabbable` | XRI `XRGrabInteractable` | One- or two-hand grab, optional attach pose, throw velocity, `heldScaleHint` for small parts |
| `SocketSlot` | XRI `XRSocketInteractor` | Accepts items by tag; snaps and "clicks" (SFX + haptic); `locked` refuses removal; `initial` item spawned at load |
| `HingePart` | HingeJoint / ConfigurableJoint | Door, hood, lid, drawer (`kind: slide`); detents, latch, open/close thresholds, optional auto-close |
| `Lever` | ConfigurableJoint, 1 DOF | Emits normalized 0–1 and discrete notches |
| `Button` | Spring collider | Press event with haptic |
| `Dial` | Hinge, unlimited | Emits angle and notch index |
| `PressurePad` | Trigger + mass sum | Modes: `any`, `tag`, `mass >= n`. Sequences are Lua's job |
| `Breakable` | Impact listener | Threshold impulse → swap to fractured prefab, spawn debris, `broken` |
| `Ignitable` | State + spread | Ignites from a source with `fire` tag, spreads to touching Ignitables, `burned_out` reveals/destroys geometry |
| `Bow` + `Projectile` | Custom | Two-hand: hold bow, pinch string, release; arrow rigidbody with `hit(target)` and stick-in |
| `ItemRecovery` | Bounds check | If item leaves `bounds` or rests unreachable for N s, animate back to `anchor` along an optional path (arrow floats downstream) |
| `Inspectable` | Proximity to head + trigger | Shows `inspect` text on a floating card; `inspected` event |
| `ZoneTrigger` | Trigger volume | `zone_entered` / `zone_exited` for player or tagged items |
| `ObjectId` | — | The id; also holds the manifest props |

Physics tuning defaults live in a `PhysicsProfile` asset in the package (mass ranges, friction, snap distances).

## 6. Player

- **Rig**: XRI XR Origin; smooth locomotion, snap turn, comfort vignette; teleport as option; crouch on left stick click for crawling mazes; climb interactor for ladders.
- **LocomotionGate**: single switch the cutscene director and dialogue use to disable move/turn/interaction without touching head tracking.
- **InventorySack**: left trigger holds the sack open under the left hand; left stick left/right cycles; one item protrudes and can be grabbed with the right hand. Items are real objects deactivated while stored. Dropping is always allowed. Capacity is configurable in `game.json`.
- **Notepad**: lives in a belt slot; grab to read. Handwritten font, page flip by swipe. Objectives from `notepad.add`; checked ones get a checkmark. Back cover: save/load and options. State persists in `GameState.notepad`.
- **DesktopInput**: keyboard/mouse profile on top of the XRI Device Simulator so every room can be played flat. Bindings documented in the Room Builder window.

## 7. Cutscene system

`CutsceneDirector` state machine: `Idle → Entering → Playing → Exiting → Idle`.

- **Entering** (~0.6 s): `Letterbox` slides two world-locked black planes into the top and bottom of view plus a mild vignette. `LocomotionGate` disables move, turn and interaction. Hands hidden. If `mark` is set, fade to black, move the rig to the mark, fade in. Head tracking always stays on.
- **Playing**: the Lua function runs. Dialogue, Timeline and audio calls are allowed.
- **Skip**: if `skippable`, hold B or Y for 1 s. The coroutine is cancelled and the script's optional `on_skip` sets the end state.
- **Exiting**: bars slide out, controls restored, `cutscene_ended`.
- Nested `cutscene.play` inside a cutscene is a no-op wrapper (already locked).
- Cutscenes defined with `cutscene.define` are discoverable by the Cutscene Composer.

## 8. Dialogue and audio

- **YarnBridge**: `dialogue.start(node)` runs a Yarn node; Yarn commands `<<lua fn>>` call back into Lua; Yarn variables mirror `dialogue.set/get`. Line IDs are `<char>.<node>.<nn>`.
- **SubtitlePanel**: head-locked at comfortable depth, speaker name, fades. Size and on/off options.
- **VoiceBank**: resolves line id → `Assets/Game/Audio/VO/VO_<char>_<node>_<nn>.ogg`. Missing clip → subtitle only + validator warning. Per-character voice settings (pitch, spatial blend).
- **AmbienceZone**: volume with foliage bed(s) and wildlife bed; crossfades on entry. `WindSystem` exposes a global wind vector + gust curve used by ambience volume, grass shader and leaf particles.
- **MusicController**: layered stems per state (`calm`, `tension`, `underground`, `sanctuary`), crossfade on `play_music(state)`.
- Audio import: VO decompress-on-load mono; music streaming stereo; ambience streaming; SFX decompress-on-load.

## 9. Rooms

`RoomManager.go(roomId, spawnId)`: fade out → `room.on_exit` → autosave → unload scene → load additive → restore object states → place rig at spawn → load `room.lua` → `room.on_enter(spawn)` → fade in. `Exit` components in the scene call this when the player crosses with the exit unlocked. Outdoor areas are separate rooms with view-blocking transitions.

## 10. Tools

### 10.1 Room Builder (Unity editor window) — the FLEM analog
- New room: creates `Rooms/<id>/room.unity` from the greybox template, `room.json`, `room.lua` stub, `dialogue.yarn` stub, adds the scene to build settings.
- Manifest sync: lists manifest objects; one click drops the right component + `ObjectId` on the selected scene object; shows missing/extra ids.
- Greybox palette: floor, wall, crate, table, door frame, ramp, stairs, ladder, boulder, socket stand.
- Play from here: loads Boot + this room in desktop mode.

### 10.2 Cutscene Composer (Unity editor window) — the BILE analog
- Lists every `cutscene.define` across the game by scanning Lua.
- Play selected cutscene in Play mode from the current room; shows elapsed time and the current blocking call.
- Creates a Timeline asset bound to named actors/marks for hand-animated beats and registers it for `play_timeline`.

### 10.3 Content Validator (editor menu + `Tools/validate.py`)
Errors: id in Lua not in manifest; manifest id not in scene; exit target room missing; objective added but never checked or checked but never added; `greybox` room referencing `Assets/Game/Art`; Yarn line without VO clip (warning); socket `initial` item not declared; room without exit; Lua syntax error. Runs on demand, before headset builds, and as a git pre-commit hook.

### 10.4 Asset Ingest (`Tools/ingest.py` + Unity import presets)
- Watches or scans `Incoming/`. Classifies by prefix: `VO_`, `MUS_`, `AMB_`, `SFX_`, `MDL_`, `CON_`.
- Audio: ffmpeg → OGG Vorbis, loudness normalize (`loudnorm`, VO −16 LUFS, music −18, ambience −22), trim silence on VO, move to `Assets/Game/Audio/<kind>/`. Unity import presets applied by an `AssetPostprocessor` per folder.
- Models: GLB → check scale (metres), recentre pivot to base, Y-up, move to `Assets/Game/Art/<room>/`, generate a prefab with `Grabbable` defaults sized from bounds.
- Concepts: `CON_` images go to `docs/concepts/<room>/`.
- Writes a log line per file to `Incoming/ingest.log`.

### 10.5 AI helpers (Python CLIs)
- `gen_concepts.py <room>`: reads `docs/briefs/<room>.md`, requests N variants per style from a cloud image API, writes an HTML contact sheet with checkboxes; approved picks are copied to `docs/concepts/<room>/approved/`.
- `gen_vo.py`: parses Yarn files, diffs against a manifest of already-generated lines, sends new/changed lines to ElevenLabs with per-character voice ids, drops MP3s into `Incoming/` named `VO_<char>_<node>_<nn>.mp3`.
- `gen_model.py <concept image>`: submits to a 3D generation API, polls, downloads GLB to `Incoming/MDL_<name>.glb`.
- API keys in `Tools/.env` (gitignored).

### 10.6 Deploy (`Tools/deploy.ps1`)
Unity batchmode build with `-buildTarget Android`, incremental when possible, then `adb install -r`, launch, and `adb logcat -s Unity`. Records build duration to `HISTORY.md` measurements section.

## 11. Workflow rules

1. A room begins as a one-paragraph brief. Claude writes `room.json`, `room.lua`, `dialogue.yarn` and objectives.
2. Room Builder greyboxes it. Desktop playtest. Headset playtest. Iterate until it is fun.
3. Mark `proven`. Only now run the art pipeline.
4. Every session ends by moving done tasks to `HISTORY.md`.
5. Engine changes happen only when a room needs a verb the engine lacks, and the verb must be generic.

## 12. Open questions (resolve when reached)
- MoonSharp vs Lua-CSharp if IL2CPP performance disappoints (Day 6 test).
- Whether Meta XR Simulator runs acceptably on the iGPU as a second desktop test path.
- Hand tracking timing.

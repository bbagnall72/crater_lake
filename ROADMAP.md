# ROADMAP — long-term goals, future features, parked ideas

Not loaded by default. Pull items into `CLAUDE.md` only when they become the active week.

## 1. Rooms after the first proven room (story order)
Each room follows the same gate: brief → Claude writes json/lua/yarn → greybox → desktop test → headset test → proven → art.

| # | Room | Act | Key puzzle families | Notes |
|---|---|---|---|---|
| 1 | Roadside breakdown + abandoned house | I | socket (spark plug), hinge (hood), search | Tutorial. Sky-pulse cutscene at the end. **Week 6.** |
| 2 | Lake perimeter road / arrival | I | driving beat, zone triggers | Short. Establishes wind, foliage, traffic ambience. |
| 3 | Campground | II | dialogue (lone camper, android campers), pressure pad intro | First android vs human contrast. |
| 4 | Motel + main street | II | dialogue, inspect, notepad clue checks | Bland-excuse androids. Golf carts in background. |
| 5 | Old Boy Scout camp + dock | II | bow-and-arrow bridge lever, torch/burn, stacking | Discarded vintage gear. |
| 6 | Fire tower | II | crawling maze (ladders), flashlight | Vantage point: sees the lake anomaly. |
| 7 | Old codger's place | II | trap puzzle, dialogue | Living-memory character. Vampire theory. |
| 8 | Observatory (optional) | II | decoding | Drake equation / Fermi paradox scene with local scientist. |
| 9 | Hidden entry point | II→III | destroy-the-wall (boulder), pads in sequence | Transition to ring complex. |
| 10 | Ring tunnel hub | III | poking-ball, totem order decode | Foreshadow simulation pods. |
| 11 | Simulation pod chamber | III | inspect, flashlight | Must be seen before the ending twist. |
| 12 | Android control core | III | multi-pad ordered puzzle, lever | Shutdown button. |
| 13 | Surface aftermath | III | none (traversal + cutscenes) | Dormant androids reveal humans vs robots. |
| 14 | Inner sanctuary | IV | choice | Ending A (simulation twist) / Ending B (starship). |

## 2. Puzzle families → engine components
From `docs/Mystery of Crater Lake Puzzles.txt`. Each family needs 5+ instances of rising difficulty.
- Decoding (glyph sheet): `Inspectable` + Lua string tables. Totem order: `SocketSlot` ×3 with ordered check in Lua.
- Bow and arrow: `Bow`, `Projectile`, `Lever`, `ItemRecovery` (arrow floats back).
- Pressure pads: `PressurePad` (any object / specific tag / mass / ordered sequence via Lua).
- Flashlight and torch: `Ignitable`, held light source, `Breakable` covering to admit light.
- Poking ball: `Grabbable` staff, physics ball, trough colliders, bucket pendulum as `HingePart` with mass trigger.
- Crawling mazes: crouch locomotion, ladders (XRI climb), breadcrumb items. Non-Euclidean maze = room portal trickery.
- Destroy the wall: `Breakable` wall with fractured prefab, boulder as heavy rigidbody, multiple triggers (dynamite, lever, vehicle).
- Stacking: physics boxes, `ZoneTrigger` on the light path, solar array lock.
- Trap: box + stick + string joint chain, NPC patrol path, `ZoneTrigger`.
- Trick vessel / poison: later, dialogue-driven.

## 3. Art pipeline (after a room is proven)
1. Room brief + reference images → `gen_concepts.py` → HTML contact sheet → pick variants (George Lucas review).
2. Approved concept → `gen_model.py` (Meshy / Tripo / Rodin free tiers) → GLB in `Incoming/`.
3. `ingest.py` normalizes scale/pivot/up-axis, writes prefab with `Grabbable` defaults, sets texture import to high quality.
4. Blender pass only when AI output needs cleanup (install on demand).
5. Set `room.json` stage to `art`; validator now allows `Assets/Game/Art` references.
Verify current free tiers on Day 22. Candidates: images (Bing Image Creator, Leonardo, Ideogram, Google AI Studio); 3D (Meshy, Tripo, Hyper3D Rodin); voice (ElevenLabs); music (Suno, Udio); SFX (Freesound, ElevenLabs SFX).

## 4. Audio and environment vision (from story doc)
- Wind through pines vs deciduous vs dry grass: per-`AmbienceZone` foliage beds driven by `WindSystem`.
- Native bird and wildlife calls by time of day.
- Local grass blades spawned near the player, normal-mapped ground.
- Falling leaves as wind-driven particles.
- Background traffic on dirt roads; locals on golf carts.
- Off-screen NPC routines (schedule table, no rendering when unloaded).
- Spatial audio via Unity/Meta XR audio plugin.

## 5. Player and comfort
- Teleport locomotion option, vignette strength slider, seated mode, height calibration.
- Hand tracking (Meta XR SDK) as an alternative to controllers.
- Left-handed swap for sack and notepad.
- Subtitles size/on-off. Colorblind-safe glyphs.

## 6. Engine growth
- Save-slot UI on the notepad's back cover.
- NPC actor system: walk-to marks, look-at, idle loops, lip flap on VO amplitude.
- Vehicle driving (truck, golf cart) as a locomotion mode.
- Timeline-driven cutscenes for the two endings.
- Localization via Yarn Spinner string tables.
- PC VR and PSVR2 ports (OpenXR keeps this open).

## 7. Production
- Replace AI voices with actors if the game proves out.
- Music from AI tools until a composer is affordable.
- Meta Quest store submission checklist (72 Hz min, comfort rating, privacy policy, app-lab first).
- Playtest protocol from `docs/Game Design Rules.txt`: measure exploration, "one more room", emotional beats per N minutes.

# HISTORY — decisions, completed milestones, change log

Archive. Not loaded by default. Append only; newest entries at the bottom of each section.

## Decisions log
- **2026-09-17 · Unity over Godot.** The PC (i5-9400, Intel UHD 630, 12 GB) would build to Quest much faster with Godot, but Unity was chosen for XR Interaction Toolkit, Yarn Spinner, ProBuilder and the asset store. Revisit only if build times block iteration.
- **2026-09-17 · Lua (MoonSharp) over visual scripting or C# for content.** SCUMM's one-coroutine-per-script model maps directly onto Lua coroutines. Text files are what Claude writes best. MoonSharp is pure C#, MIT, and runs under IL2CPP with type registration and `link.xml`.
- **2026-09-17 · JSON manifest per room for static data, Lua for behaviour.** Validation tools need declarative data; behaviour needs a language.
- **2026-09-17 · Yarn Spinner for dialogue.** Free, line IDs map 1:1 to voice files, works with Unity 6.
- **2026-09-17 · Engine as an embedded Unity package** (`Packages/com.bagnall.vradventure`). Reusable by copying or git-referencing into the next game.
- **2026-09-17 · Additive scene per room, not open world.** Matches the design doc's call for graphical quality over open-world scale.
- **2026-09-17 · Desktop-first testing.** No Quest Link on an iGPU, so every room is played flat with the XRI Device Simulator first, and headset builds are batched.
- **2026-09-17 · Unity Editor on D:, repo root on C: as the Unity project root.** If the Android build ever fails on the space in the folder name, rename to `MysteryCraterLake`.
- **2026-09-17 · Three-file context strategy.** `CLAUDE.md` (lean, active), `docs/ROADMAP.md` (future), `docs/HISTORY.md` (archive).
- **2026-12-22 · Browser playtesting first.** Brian asked to deploy and test the way Colosseum Fighter does: a WebXR page on GitHub Pages, opened in the Quest browser. It lives in `web/`, separate from Unity. The Unity schedule is on hold until this works.
- **2026-12-22 · Prototype in the browser, then graphics and sound.** Brian wants concepts, puzzles and areas honed in the browser first. Browser or Unity for the finished game is still open.
- **2026-12-22 · One branch.** Brian wants all work on `main`, without feature branches.
- **2026-12-22 · Rapier for browser physics.** Free (Apache-2.0), runs as WebAssembly. Held objects stay solid and are steered toward the hand, so they push things and are stopped by the bench.

- **2026-12-22 · Gameplay of all 17 areas first.** Brian approved the area list and Wally's flaw (he exaggerates, so nobody believes him). See `docs/PROTOTYPE_PLAN.md`.
- **2026-12-22 · Kokoro for stand-in voices.** Free (Apache-2.0), runs on the computer that builds the game, no account. `npm run voices`.
- **2026-12-22 · Own walking code instead of Rapier's character controller for steps.** The controller got stuck on low edges. The body now floats above step height and rays find the floor.
- **2026-12-22 · Hands-on puzzles.** Brian played area 1 ("gameplay is VERY compelling") and wants every puzzle worked with the real movement of the hand, with parts that snap on and sound and buzz as they move. Shared parts: screw, crank, pry, tie, rub, strike.
- **2026-12-22 · Less turning than in real life.** Brian played the hands-on version: "WAY too many turns by hand", clumsy and fiddly. Threads now take two pulls and about two twists and then run by themselves, tools snap from further away, and hands reach further and light up near things.
- **2026-12-22 · Backpack, continuity and plausible tools.** Brian: "This is an inventory item game after all", "CONTINUITY!", and nobody pries boards off by hand "unless they are the Incredible Hulk". So: a backpack over the shoulder, things stay where they are put, the truck with its toolbox is there on arrival, and nailed boards need a crowbar. Puzzles that are half done still start again when the page is reloaded.
- **2026-12-24 · Graphics of area 1 after the reference art, ahead of the other areas.** Brian asked for the roadside to look as close to `docs/art_reference` as the Quest 3 allows. Light is worked out while the area is built and kept in the colours, so nothing is lit or shadowed at run time outdoors. The afternoon light of the art replaces dusk. The truck carries a plain badge instead of its maker's name.
- **2026-12-24 · Play log on Cloudflare's free plan.** Brian wants to see who plays, from where, for how long and which areas. GitHub Pages cannot store anything, so a small Cloudflare Worker does. It checks a passphrase itself, because the log holds internet addresses. Players see a notice. See `web/log-service/README.md`.

## Completed milestones
- 2026-12-22 · Browser playtesting works. Brian entered the test room on the Quest 3: "It works and seems good." Frame rate not recorded.

## Change log
- 2026-09-17 · Repo initialized. Design docs, CLAUDE.md, ROADMAP.md, HISTORY.md, docs/ENGINE_SPEC.md, docs/MILESTONES.md, Tools/README.md added.
- 2026-12-22 · Added `web/` (WebXR test room, simulated Quest 3 test) and the GitHub Pages workflow.
- 2026-12-22 · Test room: real physics, a button that drops boxes and a button that resets.
- 2026-12-22 · Shared systems for areas in `web/src/engine`, with a debug menu, a test that every area reuses and a guide.
- 2026-12-22 · Area 1, roadside and abandoned house, is playable with stand-in voices. Brian played it on 2026-12-22: "gameplay is VERY compelling".
- 2026-12-22 · Area 1 reworked by hand movement: wrench strokes, plugs spun out and in, planks that creak loose, a key to turn.
- 2026-12-22 · "Quit the game" in the Y menu leaves VR.
- 2026-12-22 · Backpack over the shoulder, truck and toolbox in seven areas, saved places of things, crowbar in area 1 and area 11, `tests/continuity.mjs`.
- 2026-12-24 · Area 1 has its artwork: road, fields, sky, truck, shack, interior, engine. The house is turned so that its door faces south.

## Measurements
(record headset build times, frame rates, and playtest results here with dates)
- **2026-12-22 · All 17 areas playable.** The whole story plays in the simulated Quest 3 from the roadside to both endings (`npm run test:story`). Not yet played through on the headset.
- **2026-12-24 · Area 1, cost per eye before and after the artwork**, widest 100 degree view at five spots: draws 100, 149, 97, 101, 81 became 72, 109, 71, 73, 69; triangles about 11,000 became 97,000 at most; about 31 MB of pictures on the headset, 1.6 MB to download. Not yet measured on the Quest 3.
- 2026-12-24 · Play log: `web/log-service`, `web/src/playLog.ts`, `web/log.html`. Off until two secrets are added on GitHub.

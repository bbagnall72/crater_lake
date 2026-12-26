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
- **2026-12-24 · Words always hang in front of what is behind them.** Brian became cross-eyed when a message came up near the truck or a wall. The words were drawn over the thing but stood behind it, so the eyes were told two distances at once (known as a depth or occlusion-stereopsis conflict). `engine/messages.ts` now measures the room in front of the eyes and brings the words nearer, and smaller, so that they look the same size. Hands pass in front of them.
- **2026-12-24 · Small objects wear their own reference picture.** The wrench, crowbar, flashlight, spark plug, picnic frame, oil can, gas can, vice, hose, bulb, generator, toolbox and V8 are simple shapes with Brian's photographs laid on (`tools/art/objects.py`, `src/objects`). The adjustable wrench and the others look the same in every area.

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
- 2026-12-24 · After Brian's look at area 1: real hands whose fingers follow the trigger and grip, no third hand before the face, Wally refuses to walk to the lake or home, a recorded mobile phone ring that is heard before he speaks, 13 objects remade from the new pictures, an axe behind the house. Recordings and models from elsewhere are listed in `web/src/sounds/CREDITS.md`.
- 2026-12-24 · Brian's second list for area 1: truck doors, a hood handle that is pulled, the starter key by the driver, axe and crowbar that sound like what they hit, boards that can be chopped off, firewood to split, cans to pick up, a light string, a plain black toolbox inside, an axe with bare and rusty metal, and 18 objects remade from his new pictures. Fixed: a loose thing taken out of the backpack was in the hand but not drawn. Eleven recordings, all CC0.
- 2026-12-24 · Brian's third list for area 1: a grip under the hood, a dipstick with oil on it, a radiator cap to unscrew, rounded mirrors that show what is behind them, words no longer pushed into the face by the unseen walls at the end of the road, a wire and a wind chime that move in the wind, a dashboard without a gap, a longer light string, oil cans with a bottom, sounds for everything that falls or bumps, a workbench drawer with a second wrench, and raised letters on the wrench. Ten recordings, all CC0.
- 2026-12-25 · Brian's fourth list for area 1: gusts of wind at random moments in three strengths, which drive the wind chime (ten sounds, chosen by the strength of the gust, and a wild clatter when a head, a hand or an object runs into it), the wire to the house and a black weather vane on the roof. Crickets in the fields and now and then a bird. New rear corners for the truck with see-through coloured glass over silver bowls and bulbs, hazard lights that blink until the button on the dashboard is pressed, an axe that stays stuck in the block, porch boards that tumble when something hits them, caps to unscrew on the generator and the washer bottle, and the cracked plug one place further forward. New shared parts: `area.button`, `area.bite`. 28 sounds, all made from CC0 recordings.
- 2026-12-25 · Area 1: the telephone poles go on behind the truck as far as in front of it.
- 2026-12-25 · Area 2, the lake road, has its artwork: road, forest, fence with crows, the truck of area 1, the boulder, the branch, a cliff and a river. The levered trunk now goes over the cliff. Recorded wind, river, engine, tyres and 14 kinds of animal calls, all CC0. New shared part: `area.loop`, a recording that goes on.
- 2026-12-25 · Area 1: Wally says that he has been travelling all day, first an early flight and then a long drive, and is tired and hungry. The truck belongs to the show and was waiting at the airport.
- 2026-12-25 · Area 2 after Brian's second list: a road five times as long, driven twice as fast, from recycled pieces, something strange on every stretch, a steering wheel that works, dusk after the tree, the lake after Brian's picture, the log floats downstream, and a waving man with bones made from one picture with four views.
- 2026-12-25 · The front of the truck, in every area that has it: headlamps with clear glass over a round reflector and bulbs, amber glass at the side and below, a thick grille frame with mesh, a bumper with pads, round fog lamps and tow hooks. Paint, lamps, bumper and hood follow one curve (`nose` in `web/src/truckLook.ts`), and the gaps are closed, also under the open hood and in the wheel wells.
- 2026-12-26 · One drive from the shack to Crater Lake: getting into the repaired truck changes areas 1 and 2 behind the short blackout, and area 2 starts at the shack as it was left. The key, the pulse and 430 m of wheat are now part of area 2.

## Measurements
(record headset build times, frame rates, and playtest results here with dates)
- **2026-12-22 · All 17 areas playable.** The whole story plays in the simulated Quest 3 from the roadside to both endings (`npm run test:story`). Not yet played through on the headset.
- **2026-12-24 · Area 1, cost per eye before and after the artwork**, widest 100 degree view at five spots: draws 100, 149, 97, 101, 81 became 72, 109, 71, 73, 69; triangles about 11,000 became 97,000 at most; about 31 MB of pictures on the headset, 1.6 MB to download. Not yet measured on the Quest 3.
- **2026-12-24 · The same after the new objects and hands:** draws 56, 79, 55, 57, 55; triangles 110,000 at most, plus 5,000 for the hands; about 41 MB of pictures.
- **2026-12-24 · The same after the second list:** draws 78, 107, 75, 79, 65; triangles 124,000 at the widest view; one more set of three pictures of 512 by 1024 for the axe. More draws because the doors, cans and logs are loose things of their own. Still not measured on the Quest 3.
- **2026-12-24 · Measured on the Quest 3 by Brian: 72 frames a second everywhere in area 1** with commit 73ebc4c (107 draws, 124,000 triangles at the widest view), "no slowdown either".
- **2026-12-24 · Area 1 after the third list:** draws 85, 118, 82, 86, 71; triangles 129,000 at the widest view. Not yet measured on the Quest 3.
- **2026-12-25 · Brian on the Quest 3 after the third list:** the frame rate dipped to about 68 near the mirrors and came back up. Not reproduced in the simulated headset. Since then the mirror works its reflection out for each corner instead of each point, its picture is smaller, and the two pictures are taken in different frames.
- **2026-12-25 · Area 1 after the fourth list:** draws 92, 128, 87, 93, 77; triangles 135,000 at the widest view. Not yet measured on the Quest 3.
- **2026-12-25 · Area 2 with its artwork**, widest of twelve 95 degree views at 13 places along the road: at most 82 draws and 125,000 triangles; about 36 MB of pictures, 2.4 MB to download. Not yet measured on the Quest 3.
- **2026-12-25 · Area 3 rebuilt after Brian's map and pictures**, widest of eight 124 degree views at ten places: at most 114 draws and 122,000 triangles; about 25 pictures in memory, 1.8 MB of pictures and 2.5 MB of sounds to download. It takes about three times as long to build on arrival as area 1. Not yet measured on the Quest 3. People in all areas are drawn as persons instead of boxes since then.
- **2026-12-25 · Area 3 at night**, widest of eight views at ten places: at most 143 draws and 120,000 triangles. Leaves get their night light at their corners, because they lie in many layers. Not yet measured on the Quest 3.
- **2026-12-25 · Area 2 after the second list**, 60 to 75 degree views from the driver's seat along the road: at most 71 draws and 125,000 triangles, at the lake 37 draws and 71,000. The drive takes about 3 minutes with the gas fully open, without the tree. Not yet measured on the Quest 3.
- **2026-12-25 · Area 1 with the new front of the truck:** draws 92, 129, 87, 94, 78; triangles 148,000 at the widest view. Not yet measured on the Quest 3.
- **2026-12-26 · Area 2 with the shack and the wheat**, 100 degree views from the driver's seat on the way to the forest: at most 132 draws and 140,000 triangles, at the shack; at the edge of the forest at most about 90 draws and 122,000 (75 degrees). Loading behind the blackout: 0.6 s on the computer that builds the game. Not yet measured on the Quest 3.
- **2026-12-26 · Area 3 after the second list**, widest of six 70 degree views at six places at night: at most 122 draws and 167,000 triangles. Loose things further than 24 m away are no longer drawn. All checks pass. Not yet measured on the Quest 3; the sounds have not been judged by ear.

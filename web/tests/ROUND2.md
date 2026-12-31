# Round 2 driving profiles

Headless Chromium, ANGLE SwiftShader. Own update time is wall-clock time minus the measured time inside wrapped WebGL calls. It includes V8 garbage collection. Each row is an update over 8 ms, ranked by its measured wall-clock duration after subtracting WebGL time. Function times are V8 sampling estimates for the highest-cost leaf stacks, and can include time waiting inside browser calls. An unsampled interval remains unattributed. Line numbers refer to the modules served by Vite.

Stations are metres along the route from the lookout fork. X and Z are the truck location in the road world. Negative stations before the fork include the shack and gorge. After handoff the position column shows the final road position. Preparation labels name the phase reached by the update. The sampled work can include the end of the preceding phase.

The baseline AUTO run briefly overlapped a separate launch. The final two profile passes ran sequentially with no other tests launched alongside them. The runs establish what work executed and what the test measured. They do not isolate the browser or host scheduler.

## Baseline · AUTO · 104 updates

Peak preparation 31.7 ms. Peak update 94.5 ms. The frame list also covers the setup before the timed drive, which can produce a larger sample. Station peak 18,238,536 bytes and 14 links.

[Timing and positions](out/drive-round2-before-auto.json) · [CPU samples](out/drive-round2-before-auto.cpuprofile)

| Frame | Own ms | Road station · x, z | Preparation | Sampled functions and files |
| ---: | ---: | --- | --- | --- |
| 181 | 94.5 | -2265.5 · 2.6, 1748.5 | — | `(garbage collector)` 92.6 ms, `(anonymous) (tests/tester.ts:37)` 1.2 ms, `setFromAxisAngle (node_modules/.vite/deps/three.module-DtCOItd2.js:3692) via show (src/engine/parts/screw.ts:356)` 0.7 ms |
| 106 | 52.9 | -2265.5 · 2.6, 1748.5 | — | `update (src/engine/area.ts:747)` 19.7 ms, `free (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:7929) via dispose (src/engine/physics.ts:111)` 12.0 ms, `wasm-function[96] (00bc1dde:1) via update (src/engine/physics.ts:487)` 8.9 ms |
| 43200 | 45.3 | 1500.3 · 223.3, -1322.9 · on foot | — | `(program)` 8.1 ms, `tuftAt (src/areas/campground/forest.ts:617)` 4.0 ms, `(anonymous) (src/engine/parts/pad.ts:50)` 3.1 ms |
| 32526 | 32.9 | 132.3 · 112.8, -572.4 | buildings | `(garbage collector)` 29.9 ms, `(anonymous) (tests/tester.ts:37)` 1.6 ms, `expandByPoint (node_modules/.vite/deps/three.module-DtCOItd2.js:12380) via partition (src/areas/campground/batches.ts:50)` 0.7 ms |
| 9974 | 30.3 | -1491.0 · 0.0, 974.0 | — | `(anonymous) (src/areas/lake-road/omens.ts:195)` 20.3 ms, `Object3D.updateMatrix (src/engine/stillness.ts:37)` 1.7 ms, `step (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:5656) via update (src/engine/physics.ts:487)` 1.1 ms |
| 32555 | 26.4 | 136.3 · 116.2, -574.7 | tents | `addUV (node_modules/.vite/deps/three.module-DtCOItd2.js:25479) via plate (src/areas/campground/models/radio.ts:13)` 3.5 ms, `blocked (src/engine/bake.ts:48)` 2.2 ms, `add (src/engine/build.ts:30)` 2.0 ms |
| 31787 | 25.3 | 31.8 · 19.0, -537.7 | — | `decompose (node_modules/.vite/deps/three.module-DtCOItd2.js:8689) via Object3D.updateMatrixWorld (src/engine/stillness.ts:41)` 22.7 ms, `wasm-function[29] (00bc1dde:1) via update (src/engine/physics.ts:487)` 1.6 ms, `wasm-function[2664] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.2 ms |
| 43304 | 24.7 | 1500.3 · 223.3, -1322.9 · on foot | — | `fillText in (anonymous) (src/areas/campground/till.ts:99)` 3.8 ms, `fillText in (anonymous) (src/areas/campground/till.ts:331)` 2.6 ms, `add (src/engine/build.ts:30)` 1.5 ms |
| 43199 | 24.4 | 1500.3 · 223.3, -1322.9 | — | `boxesOf (src/engine/chunks.ts:16)` 2.0 ms, `distanceTo (src/engine/chunks.ts:59)` 1.9 ms, `(garbage collector)` 1.8 ms |
| 32537 | 24.3 | 133.8 · 114.1, -573.3 | cottage doors | `(garbage collector)` 2.0 ms, `wasm-function[587] (00bc1dde:1) via update (src/engine/physics.ts:487)` 1.4 ms, `blocked (src/engine/bake.ts:48)` 1.3 ms |
| 111 | 21.0 | -2265.5 · 2.6, 1748.5 | — | `wasm-function[2664] (00bc1dde:1) via update (src/engine/physics.ts:487)` 7.2 ms, `Vector3 (node_modules/.vite/deps/three.module-DtCOItd2.js:4091) via follow (src/engine/outsideWords.ts:41)` 6.8 ms, `plain (src/areas/lake-road/loop.ts:7)` 3.1 ms |
| 32539 | 20.9 | 134.1 · 114.3, -573.4 | washroom doors | `blocked (src/engine/bake.ts:48)` 7.5 ms, `addWashroom (src/areas/campground/washroom.ts:10)` 1.6 ms, `cover (src/areas/campground/models/buildings.ts:257)` 1.2 ms |
| 108 | 19.2 | -2265.5 · 2.6, 1748.5 | — | `updateWorldMatrix (node_modules/.vite/deps/three.module-DtCOItd2.js:10180) via update (src/engine/physics.ts:487)` 12.3 ms, `wasm-function[1786] (00bc1dde:1) via update (src/engine/physics.ts:487)` 4.8 ms, `mapNewSoftBodies (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:6024) via update (src/engine/physics.ts:487)` 0.3 ms |
| 171 | 19.2 | -2265.5 · 2.6, 1748.5 | — | `createPanner in PositionalAudio (node_modules/.vite/deps/three.module-DtCOItd2.js:37197)` 7.2 ms, `seamless (src/engine/sound.ts:1145)` 6.0 ms, `createBuffer in seamless (src/engine/sound.ts:1145)` 4.0 ms |
| 138 | 18.3 | -2265.5 · 2.6, 1748.5 | — | `(anonymous) (src/truck/doorControls.ts:183)` 16.2 ms, `(garbage collector)` 0.5 ms, `update (src/engine/area.ts:747)` 0.4 ms |
| 123 | 18.2 | -2265.5 · 2.6, 1748.5 | — | `update (src/areas/lake-road/wheat.ts:117)` 16.8 ms, `(program)` 1.4 ms |
| 32556 | 17.9 | 136.5 · 116.3, -574.7 | tent doors | `partition (src/areas/campground/batches.ts:50)` 2.6 ms, `(garbage collector)` 1.9 ms, `setAttribute (node_modules/.vite/deps/three.module-DtCOItd2.js:13975) via addTentFurniture (src/areas/campground/tentFurniture.ts:47)` 1.6 ms |
| 134 | 17.8 | -2265.5 · 2.6, 1748.5 | — | `updateWorldMatrix (node_modules/.vite/deps/three.module-DtCOItd2.js:10180) via followVehicle (src/engine/player.ts:424)` 16.2 ms, `(garbage collector)` 0.4 ms, `Object3D.updateMatrix (src/engine/stillness.ts:37)` 0.2 ms |
| 153 | 17.6 | -2265.5 · 2.6, 1748.5 | — | `(anonymous) (src/areas/lake-road/index.ts:247)` 9.0 ms, `__wbindgen_generic_0000000000000001 (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:4509) via update (src/engine/physics.ts:487)` 4.0 ms, `game.update in run (tests/tester.ts:28)` 3.9 ms |
| 151 | 17.3 | -2265.5 · 2.6, 1748.5 | — | `moved (src/engine/stillness.ts:10)` 15.2 ms, `(garbage collector)` 0.7 ms, `seamless (src/engine/sound.ts:1145)` 0.6 ms |
| 143 | 17.3 | -2265.5 · 2.6, 1748.5 | — | `js-to-wasm:idi: in rbTranslation (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:2314)` 17.1 ms, `(anonymous) (tests/tester.ts:37)` 0.1 ms, `Quaternion (node_modules/.vite/deps/three.module-DtCOItd2.js:3440) via follow (src/engine/outsideWords.ts:41)` 0.1 ms |
| 109 | 17.0 | -2265.5 · 2.6, 1748.5 | — | `releaseStatesOfProgram (node_modules/.vite/deps/three.module-DtCOItd2.js:44446) via disposeSteps (src/engine/area.ts:833)` 7.7 ms, `getAll (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:5055) via update (src/engine/physics.ts:487)` 4.2 ms, `linvel (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:4777) via update (src/engine/physics.ts:487)` 2.7 ms |
| 170 | 16.2 | -2265.5 · 2.6, 1748.5 | — | `seamless (src/engine/sound.ts:1145)` 10.2 ms, `(anonymous) (src/areas/lake-road/shoreScenery.ts:176)` 4.4 ms, `(garbage collector)` 0.3 ms |
| 158 | 15.9 | -2265.5 · 2.6, 1748.5 | — | `(garbage collector)` 14.8 ms, `(anonymous) (src/engine/parts/character.ts:77)` 0.2 ms, `object.<computed> in update (src/engine/game.ts:351)` 0.2 ms |
| 32538 | 15.8 | 134.0 · 114.2, -573.3 | washroom doors | `H (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:2388) via (anonymous) (src/engine/parts/swing.ts:24)` 1.2 ms, `addWorkingThings (src/areas/campground/working.ts:22)` 1.0 ms, `wasm-function[2507] (00bc1dde:1) via (anonymous) (src/engine/parts/swing.ts:24)` 1.0 ms |
| 28527 | 14.9 | -389.5 · -0.0, -127.5 | — | `set (src/engine/sound.ts:1131)` 1.2 ms, `get held (src/engine/player.ts:111)` 0.7 ms, `wasm-function[2664] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.7 ms |
| 32551 | 14.7 | 135.8 · 115.7, -574.3 | dumpster | `add (src/engine/build.ts:30)` 4.4 ms, `addBikes (src/areas/campground/bikes.ts:33)` 1.2 ms, `toArray (node_modules/.vite/deps/three.module-DtCOItd2.js:4946) via add (src/engine/build.ts:30)` 0.9 ms |
| 117 | 14.4 | -2265.5 · 2.6, 1748.5 | — | `wasm-function[2664] (00bc1dde:1) via update (src/engine/physics.ts:487)` 13.4 ms, `wasm-function[344] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.5 ms, `Object3D.updateMatrix (src/engine/stillness.ts:37)` 0.2 ms |
| 114 | 14.3 | -2265.5 · 2.6, 1748.5 | — | `updateWorldMatrix (node_modules/.vite/deps/three.module-DtCOItd2.js:10180) via followVehicle (src/engine/player.ts:424)` 12.8 ms, `object.<computed> in update (src/engine/area.ts:747)` 1.5 ms |
| 32536 | 14.1 | 133.7 · 114.0, -573.2 | truck | `(anonymous) (src/truck/rearMirror.ts:226)` 2.1 ms, `surface (src/engine/build.ts:154)` 1.1 ms, `Object3D (node_modules/.vite/deps/three.module-DtCOItd2.js:9348) via Mechanism (src/engine/parts/mechanism.ts:18)` 0.5 ms |
| 32550 | 14.0 | 135.6 · 115.6, -574.3 | bikes | `fetch in load (node_modules/.vite/deps/three.module-DtCOItd2.js:32300)` 1.3 ms, `fillText in (anonymous) (src/engine/text.ts:64)` 0.9 ms, `measureText in wrap (src/engine/text.ts:4)` 0.8 ms |
| 177 | 13.9 | -2265.5 · 2.6, 1748.5 | — | `game.update in run (tests/tester.ts:28)` 7.0 ms, `setTargetAtTime in update (src/areas/lake-road/radio.ts:140)` 4.0 ms, `update (src/areas/lake-road/loop.ts:42)` 1.8 ms |
| 32533 | 13.7 | 133.3 · 113.6, -573.0 | truck | `BufferAttribute (node_modules/.vite/deps/three.module-DtCOItd2.js:12773) via drawingGeometry (src/engine/build.ts:223)` 2.5 ms, `tree.surface.color (src/areas/campground/parking.ts:43)` 2.0 ms, `surface (src/engine/build.ts:154)` 1.3 ms |
| 107 | 13.6 | -2265.5 · 2.6, 1748.5 | — | `update (src/engine/physics.ts:487)` 10.8 ms, `disposeSteps (src/engine/area.ts:833)` 0.4 ms, `update (src/engine/area.ts:747)` 0.3 ms |
| 144 | 13.6 | -2265.5 · 2.6, 1748.5 | — | `wasm-to-js in wasm-function[1174] (00bc1dde:1)` 13.1 ms, `js-to-wasm:fff:i (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.5 ms |
| 43201 | 13.5 | 1500.3 · 223.3, -1322.9 · on foot | — | `add (src/engine/build.ts:30)` 1.7 ms, `stall (src/areas/campground/washroom.ts:281)` 1.5 ms, `toArray (node_modules/.vite/deps/three.module-DtCOItd2.js:4946) via add (src/engine/build.ts:30)` 0.6 ms |
| 125 | 13.4 | -2265.5 · 2.6, 1748.5 | — | `(anonymous) (src/areas/lake-road/nature.ts:151)` 11.7 ms, `updateWorldMatrix (node_modules/.vite/deps/three.module-DtCOItd2.js:10180) via update (src/engine/physics.ts:487)` 0.4 ms, `(garbage collector)` 0.3 ms |
| 32552 | 13.4 | 135.9 · 115.8, -574.4 | campground lights | `b.surface.color (src/areas/campground/models/bags.ts:32)` 4.1 ms, `(garbage collector)` 1.7 ms, `surface (src/engine/build.ts:154)` 1.4 ms |
| 173 | 13.3 | -2265.5 · 2.6, 1748.5 | — | `getAll (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:5055) via update (src/engine/physics.ts:487)` 12.2 ms, `wasm-function[1961] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.6 ms, `(garbage collector)` 0.3 ms |
| 155 | 13.0 | -2265.5 · 2.6, 1748.5 | — | `moved (src/engine/stillness.ts:10)` 6.9 ms, `update (src/engine/area.ts:747)` 5.3 ms, `HA (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:4323) via update (src/engine/physics.ts:487)` 0.2 ms |
| 2663 | 13.0 | -2265.5 · 2.6, 1748.5 | — | `setFromEuler (node_modules/.vite/deps/three.module-DtCOItd2.js:3633) via show (src/engine/parts/mechanism.ts:276)` 12.2 ms, `wasm-function[2664] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.2 ms, `advance (src/engine/parts/mechanism.ts:166)` 0.2 ms |
| 175 | 11.7 | -2265.5 · 2.6, 1748.5 | — | `multiplyMatrices (node_modules/.vite/deps/three.module-DtCOItd2.js:8340) via update (src/engine/physics.ts:487)` 9.5 ms, `object.<computed> in update (src/engine/area.ts:747)` 1.3 ms, `decompose (node_modules/.vite/deps/three.module-DtCOItd2.js:8689) via update (src/engine/physics.ts:487)` 0.5 ms |
| 4894 | 11.6 | -2196.5 · 0.2, 1679.5 | — | `update (src/areas/lake-road/radio.ts:140)` 10.7 ms, `wasm-function[356] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.9 ms |
| 121 | 11.5 | -2265.5 · 2.6, 1748.5 | — | `mapNewSoftBodies (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:6024) via update (src/engine/physics.ts:487)` 7.2 ms, `update (src/engine/parts/zone.ts:19)` 1.4 ms, `object.<computed> in update (src/engine/game.ts:351)` 1.1 ms |
| 4429 | 11.5 | -2243.2 · 0.9, 1726.2 | — | `setFromRotationMatrix (node_modules/.vite/deps/three.module-DtCOItd2.js:9025) via update (src/engine/physics.ts:487)` 11.1 ms, `object.<computed> in update (src/engine/game.ts:351)` 0.4 ms |
| 32562 | 11.5 | 137.3 · 117.0, -575.2 | night lighting | `setValues (node_modules/.vite/deps/three.module-DtCOItd2.js:15967) via addLitWindows (src/areas/campground/litWindows.ts:85)` 1.1 ms, `buildSteps (src/areas/campground/index.ts:47)` 1.0 ms, `blocked (src/engine/bake.ts:48)` 0.7 ms |
| 43315 | 11.1 | 1500.3 · 223.3, -1322.9 · on foot | — | `surface (src/engine/build.ts:154)` 1.0 ms, `(anonymous) (src/areas/campground/goods.ts:179)` 0.6 ms, `bend (src/objects/store.ts:31)` 0.5 ms |
| 157 | 11.0 | -2265.5 · 2.6, 1748.5 | — | `js-to-wasm:id:i (00bc1dde:1) via update (src/engine/physics.ts:487)` 6.5 ms, `(garbage collector)` 3.6 ms, `update (src/engine/physics.ts:487)` 0.2 ms |
| 3924 | 10.9 | -2259.7 · 2.3, 1742.7 | — | `(garbage collector)` 10.3 ms, `length (node_modules/.vite/deps/three.module-DtCOItd2.js:4632) via head (src/engine/player.ts:114)` 0.2 ms, `wasm-function[431] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.2 ms |
| 4734 | 10.9 | -2218.7 · -0.6, 1701.7 | — | `wasm-function[96] (00bc1dde:1) via update (src/engine/physics.ts:487)` 10.8 ms, `update (src/engine/physics.ts:487)` 0.1 ms |
| 115 | 10.8 | -2265.5 · 2.6, 1748.5 | — | `object.<computed> in update (src/engine/area.ts:747)` 10.7 ms, `game.update in run (tests/tester.ts:28)` 0.1 ms |
| 167 | 10.7 | -2265.5 · 2.6, 1748.5 | — | `(garbage collector)` 9.8 ms, `update (src/engine/area.ts:747)` 0.2 ms, `compose (node_modules/.vite/deps/three.module-DtCOItd2.js:8650) via Object3D.updateMatrix (src/engine/stillness.ts:37)` 0.2 ms |
| 112 | 10.6 | -2265.5 · 2.6, 1748.5 | — | `crossVectors (node_modules/.vite/deps/three.module-DtCOItd2.js:4711) via (anonymous) (src/areas/lake-road/omens.ts:195)` 5.4 ms, `update (src/engine/area.ts:747)` 2.0 ms, `(garbage collector)` 0.7 ms |
| 129 | 10.6 | -2265.5 · 2.6, 1748.5 | — | `(garbage collector)` 10.1 ms, `wasm-to-js in wasm-function[1210] (00bc1dde:1)` 0.3 ms, `Vector3 (node_modules/.vite/deps/three.module-DtCOItd2.js:4091) via follow (src/engine/outsideWords.ts:41)` 0.2 ms |
| 32553 | 10.4 | 136.0 · 115.9, -574.5 | campground lights | `ring (src/areas/campground/models/camper.ts:139)` 1.3 ms, `surface (src/engine/build.ts:154)` 1.0 ms, `along (src/areas/campground/models/camper.ts:80)` 0.6 ms |
| 180 | 10.3 | -2265.5 · 2.6, 1748.5 | — | `(garbage collector)` 5.0 ms, `getWorldPosition (node_modules/.vite/deps/three.module-DtCOItd2.js:10032) via update (src/engine/physics.ts:487)` 4.0 ms, `(anonymous) (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:4445) via update (src/engine/physics.ts:487)` 0.7 ms |
| 120 | 10.3 | -2265.5 · 2.6, 1748.5 | — | `ZI (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:5117) via clearDistance (src/engine/physics.ts:299)` 10.3 ms |
| 126 | 10.2 | -2265.5 · 2.6, 1748.5 | — | `object.<computed> in update (src/engine/game.ts:351)` 8.3 ms, `(garbage collector)` 0.7 ms, `getWorldPosition (node_modules/.vite/deps/three.module-DtCOItd2.js:10032) via (anonymous) (src/truck/rearMirror.ts:378)` 0.3 ms |
| 3873 | 10.2 | -2260.0 · 2.3, 1743.0 | — | `compose (node_modules/.vite/deps/three.module-DtCOItd2.js:8650) via Object3D.updateMatrix (src/engine/stillness.ts:37)` 4.8 ms, `drive (src/areas/lake-road/truck.ts:451)` 2.1 ms, `(program)` 1.7 ms |
| 32134 | 9.9 | 77.8 · 63.3, -549.8 | — | `linearRampToValueAtTime in updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:37319)` 9.0 ms, `Object3D.updateMatrix (src/engine/stillness.ts:37)` 0.2 ms, `wasm-function[757] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.2 ms |
| 43297 | 9.8 | 1500.3 · 223.3, -1322.9 · on foot | — | `add (src/engine/build.ts:30)` 0.6 ms, `keyModel (src/areas/campground/models/keys.ts:10)` 0.5 ms, `(anonymous) (src/areas/campground/keys.ts:117)` 0.4 ms |
| 4812 | 9.7 | -2207.9 · -0.7, 1690.9 | — | `updateWorldMatrix (node_modules/.vite/deps/three.module-DtCOItd2.js:33421) via head (src/engine/player.ts:114)` 5.5 ms, `(anonymous) (src/areas/lake-road/forest.ts:258)` 2.2 ms, `decompose (node_modules/.vite/deps/three.module-DtCOItd2.js:8689) via head (src/engine/player.ts:114)` 1.1 ms |
| 135 | 9.6 | -2265.5 · 2.6, 1748.5 | — | `(anonymous) (src/areas/lake-road/nature.ts:151)` 8.2 ms, `show (src/engine/parts/screw.ts:356)` 0.6 ms, `getAll (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:5055) via update (src/engine/physics.ts:487)` 0.4 ms |
| 139 | 9.6 | -2265.5 · 2.6, 1748.5 | — | `onRotationChange (node_modules/.vite/deps/three.module-DtCOItd2.js:9413) via show (src/engine/parts/mechanism.ts:276)` 8.1 ms, `(garbage collector)` 0.3 ms, `object.<computed> in update (src/engine/area.ts:747)` 0.2 ms |
| 4131 | 9.5 | -2249.8 · 1.5, 1732.8 | — | `set (src/engine/sound.ts:1131)` 8.4 ms, `update (src/engine/parts/screw.ts:266)` 0.2 ms, `updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:10157) via Object3D.updateMatrixWorld (src/engine/stillness.ts:41)` 0.2 ms |
| 32368 | 9.4 | 110.3 · 93.3, -562.4 | sky | `update (src/areas/lake-road/radio.ts:140)` 1.8 ms, `Night (src/areas/campground/night.ts:85)` 1.7 ms, `addSky (src/areas/campground/night.ts:295)` 1.5 ms |
| 2949 | 9.2 | -2265.5 · 2.6, 1748.5 | — | `fall (src/engine/player.ts:399)` 8.1 ms, `draw (src/truck/screen.ts:73)` 1.1 ms |
| 31788 | 9.2 | 31.9 · 19.1, -537.7 | — | `CampArrival.update in (anonymous) (src/areas/lake-road/index.ts:247)` 3.5 ms, `update (src/areas/lake-road/radio.ts:140)` 2.7 ms, `moved (src/engine/stillness.ts:10)` 1.9 ms |
| 31811 | 9.2 | 34.3 · 21.4, -538.2 | — | `(garbage collector)` 5.1 ms, `linearRampToValueAtTime in updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:37319)` 3.7 ms, `(anonymous) (src/areas/lake-road/blockage.ts:710)` 0.2 ms |
| 43203 | 9.2 | 1500.3 · 223.3, -1322.9 · on foot | — | `unmapRemovedColliders (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:6768) via update (src/engine/physics.ts:487)` 3.8 ms, `(garbage collector)` 3.3 ms, `evaluate (node_modules/.vite/deps/three.module-DtCOItd2.js:30536) via tick (src/objects/person.ts:61)` 1.0 ms |
| 2944 | 9.1 | -2265.5 · 2.6, 1748.5 | — | `update (src/areas/lake-road/motor.ts:47)` 8.2 ms, `fall (src/engine/player.ts:399)` 0.8 ms, `updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:10157) via Object3D.updateMatrixWorld (src/engine/stillness.ts:41)` 0.1 ms |
| 5454 | 9.1 | -2118.8 · -0.0, 1601.8 | — | `set (src/engine/sound.ts:1131)` 5.1 ms, `updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:10157) via Object3D.updateMatrixWorld (src/engine/stillness.ts:41)` 3.3 ms, `object.<computed> in update (src/engine/game.ts:351)` 0.2 ms |
| 31720 | 9.1 | 26.0 · 13.3, -536.4 | — | `update (src/engine/physics.ts:487)` 7.6 ms, `dim (src/engine/area.ts:189)` 0.9 ms, `wasm-function[2664] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.3 ms |
| 4093 | 9.0 | -2252.9 · 1.7, 1735.9 | — | `moved (src/engine/stillness.ts:10)` 8.2 ms, `(anonymous) (src/engine/parts/button.ts:37)` 0.7 ms, `setFromEuler (node_modules/.vite/deps/three.module-DtCOItd2.js:3633) via show (src/engine/parts/mechanism.ts:276)` 0.1 ms |
| 4684 | 9.0 | -2225.2 · -0.1, 1708.2 | — | `(anonymous) (src/areas/lake-road/shoreScenery.ts:236)` 7.5 ms, `update (src/areas/lake-road/loop.ts:42)` 0.6 ms, `update (src/areas/lake-road/radio.ts:140)` 0.6 ms |
| 4902 | 9.0 | -2195.4 · 0.3, 1678.4 | — | `setTargetAtTime in update (src/areas/lake-road/radio.ts:140)` 7.4 ms, `wasm-function[96] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.9 ms, `update (src/engine/physics.ts:487)` 0.2 ms |
| 32159 | 8.9 | 81.3 · 66.6, -551.1 | — | `setFromRotationMatrix (node_modules/.vite/deps/three.module-DtCOItd2.js:3707) via Object3D.updateMatrixWorld (src/engine/stillness.ts:41)` 8.3 ms, `tA (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:4326) via update (src/engine/physics.ts:487)` 0.2 ms, `wasm-function[523] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.2 ms |
| 118 | 8.9 | -2265.5 · 2.6, 1748.5 | — | `wasm-function[344] (00bc1dde:1) via update (src/engine/physics.ts:487)` 6.2 ms, `update (src/engine/physics.ts:487)` 2.2 ms, `wasm-function[2664] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.2 ms |
| 6339 | 8.9 | -1995.9 · -0.0, 1478.9 | — | `update (src/engine/area.ts:747)` 8.2 ms, `Object3D.updateMatrixWorld (src/engine/stillness.ts:41)` 0.2 ms, `wasm-function[503] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.2 ms |
| 6465 | 8.9 | -1978.4 · -0.0, 1461.4 | — | `(anonymous) (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:4445) via update (src/engine/physics.ts:487)` 8.8 ms, `update (src/engine/physics.ts:487)` 0.1 ms |
| 4872 | 8.8 | -2199.6 · -0.1, 1682.6 | — | `update (src/engine/parts/mechanism.ts:173)` 7.8 ms, `moved (src/engine/stillness.ts:10)` 0.2 ms, `wasm-function[334] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.2 ms |
| 2684 | 8.8 | -2265.5 · 2.6, 1748.5 | — | `linearRampToValueAtTime in updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:37319)` 8.2 ms, `setFromRotationMatrix (node_modules/.vite/deps/three.module-DtCOItd2.js:9025) via show (src/engine/parts/screw.ts:356)` 0.2 ms, `clone (node_modules/.vite/deps/three.module-DtCOItd2.js:4209) via containerOf (src/engine/things.ts:60)` 0.2 ms |
| 686 | 8.7 | -2265.5 · 2.6, 1748.5 | — | `copy (node_modules/.vite/deps/three.module-DtCOItd2.js:8063) via (anonymous) (src/truck/rearMirror.ts:378)` 7.5 ms, `object.<computed> in update (src/engine/area.ts:747)` 0.5 ms, `wasm-function[237] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.2 ms |
| 4057 | 8.7 | -2255.2 · 1.9, 1738.2 | — | `update (src/engine/game.ts:351)` 4.0 ms, `linearRampToValueAtTime in updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:37319)` 3.9 ms, `now in __wbg_now_e7c6795a7f81e10f (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:4466)` 0.2 ms |
| 4529 | 8.7 | -2239.1 · 0.6, 1722.1 | — | `wasm-function[1224] (00bc1dde:1) via update (src/engine/physics.ts:487)` 8.2 ms, `linearRampToValueAtTime in updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:37319)` 0.2 ms, `(anonymous) (src/areas/lake-road/blockage.ts:710)` 0.2 ms |
| 4695 | 8.7 | -2223.8 · -0.2, 1706.8 | — | `linearRampToValueAtTime in updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:37319)` 4.0 ms, `moved (src/engine/stillness.ts:10)` 2.5 ms, `updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:10157) via Object3D.updateMatrixWorld (src/engine/stillness.ts:41)` 1.6 ms |
| 32542 | 8.7 | 134.5 · 114.7, -573.6 | flags | `blocked (src/engine/bake.ts:48)` 1.0 ms, `shade (src/engine/build.ts:201)` 0.7 ms, `add (src/engine/build.ts:30)` 0.5 ms |
| 32554 | 8.7 | 136.2 · 116.0, -574.6 | campground lights | `CampLamp (src/areas/campground/lamps.ts:79)` 0.9 ms, `add (src/engine/build.ts:30)` 0.6 ms, `divideScalar (node_modules/.vite/deps/three.module-DtCOItd2.js:4477) via add (src/engine/build.ts:30)` 0.5 ms |
| 3971 | 8.7 | -2258.9 · 2.3, 1741.9 | — | `length (node_modules/.vite/deps/three.module-DtCOItd2.js:4632) via tick (src/objects/person.ts:61)` 8.4 ms, `wasm-function[356] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.2 ms, `wasm-to-js in wasm-function[1174] (00bc1dde:1)` 0.2 ms |
| 4239 | 8.7 | -2244.2 · 1.0, 1727.2 | — | `wasm-function[334] (00bc1dde:1) via update (src/engine/physics.ts:487)` 8.4 ms, `wasm-function[96] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.2 ms, `(anonymous) (tests/tester.ts:37)` 0.1 ms |
| 32583 | 8.7 | 140.2 · 119.3, -577.0 | campground voices | `fetch in load (src/engine/sound.ts:954)` 7.1 ms, `(program)` 0.3 ms, `prepare (src/areas/lake-road/campArrival.ts:119)` 0.2 ms |
| 113 | 8.6 | -2265.5 · 2.6, 1748.5 | — | `Object3D.updateMatrix (src/engine/stillness.ts:37)` 4.2 ms, `(garbage collector)` 1.9 ms, `show (src/engine/parts/mechanism.ts:276)` 0.5 ms |
| 729 | 8.6 | -2265.5 · 2.6, 1748.5 | — | `moved (src/engine/stillness.ts:10)` 8.2 ms, `now in __wbg_now_e7c6795a7f81e10f (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:4466)` 0.2 ms, `show (src/engine/parts/mechanism.ts:276)` 0.2 ms |
| 3678 | 8.6 | -2265.5 · 2.6, 1748.5 | — | `createBuffer in seamless (src/engine/sound.ts:1145)` 4.2 ms, `seamless (src/engine/sound.ts:1145)` 2.9 ms, `createGain in start (src/engine/sound.ts:1080)` 0.3 ms |
| 2888 | 8.5 | -2265.5 · 2.6, 1748.5 | — | `setTargetAtTime in set (src/engine/sound.ts:1131)` 7.8 ms, `setFromRotationMatrix (node_modules/.vite/deps/three.module-DtCOItd2.js:9025) via moveTo (src/engine/physics.ts:286)` 0.7 ms |
| 6124 | 8.5 | -2025.8 · 0.0, 1508.8 | — | `wasm-function[498] (00bc1dde:1) via update (src/engine/physics.ts:487)` 8.2 ms, `updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:36580) via Object3D.updateMatrixWorld (src/engine/stillness.ts:41)` 0.2 ms, `(program)` 0.1 ms |
| 4519 | 8.4 | -2239.7 · 0.6, 1722.7 | — | `dialAngle (src/truck/speedometer.ts:84)` 7.3 ms, `compose (node_modules/.vite/deps/three.module-DtCOItd2.js:8650) via Object3D.updateMatrix (src/engine/stillness.ts:37)` 0.4 ms, `wasm-function[498] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.2 ms |
| 2702 | 8.4 | -2265.5 · 2.6, 1748.5 | — | `update (src/engine/game.ts:351)` 8.1 ms, `sub (node_modules/.vite/deps/three.module-DtCOItd2.js:4280) via update (src/engine/parts/character.ts:110)` 0.2 ms |
| 6377 | 8.4 | -1990.6 · -0.0, 1473.6 | — | `(garbage collector)` 7.9 ms, `mA (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:4375) via update (src/engine/physics.ts:487)` 0.2 ms, `update (src/engine/parts/zone.ts:19)` 0.2 ms |
| 214 | 8.3 | -2265.5 · 2.6, 1748.5 | — | `worldToLocal (node_modules/.vite/deps/three.module-DtCOItd2.js:9844) via (anonymous) (src/truck/rearMirror.ts:378)` 6.4 ms, `(program)` 1.9 ms |
| 4645 | 8.2 | -2229.6 · 0.1, 1712.6 | — | `wasm-function[1258] (00bc1dde:1) via moveTo (src/engine/physics.ts:286)` 7.5 ms, `game.update in run (tests/tester.ts:28)` 0.2 ms, `updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:10157) via Object3D.updateMatrixWorld (src/engine/stillness.ts:41)` 0.2 ms |
| 147 | 8.1 | -2265.5 · 2.6, 1748.5 | — | `(anonymous) (src/areas/lake-road/shoreScenery.ts:176)` 7.2 ms, `moved (src/engine/stillness.ts:10)` 0.9 ms |
| 168 | 8.1 | -2265.5 · 2.6, 1748.5 | — | `now in __wbg_now_e7c6795a7f81e10f (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:4466)` 6.6 ms, `(garbage collector)` 0.5 ms, `(anonymous) (src/truck/doorLocks.ts:95)` 0.2 ms |
| 802 | 8.1 | -2265.5 · 2.6, 1748.5 | — | `update (src/engine/game.ts:351)` 5.3 ms, `(anonymous) (src/nature/wheatWind.ts:13)` 2.5 ms, `wasm-function[2402] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.2 ms |

## Baseline · Manual · 34 updates

Peak preparation 35.8 ms. Peak update 50.6 ms. The frame list also covers the setup before the timed drive, which can produce a larger sample. Station peak 15,495,582 bytes and 8 links.

[Timing and positions](out/drive-round2-before-manual.json) · [CPU samples](out/drive-round2-before-manual.cpuprofile)

| Frame | Own ms | Road station · x, z | Preparation | Sampled functions and files |
| ---: | ---: | --- | --- | --- |
| 31845 | 50.6 | 30.1 · 17.3, -537.6 | — | `(garbage collector)` 48.1 ms, `set (node_modules/.vite/deps/three.module-DtCOItd2.js:4119) via surface (src/engine/build.ts:154)` 0.8 ms, `Object3D.updateMatrix (src/engine/stillness.ts:37)` 0.3 ms |
| 44413 | 39.4 | 1498.9 · 224.7, -1322.9 · on foot | — | `update (src/engine/area.ts:747)` 4.2 ms, `(anonymous) (src/areas/campground/forest.ts:636)` 2.7 ms, `(program)` 2.0 ms |
| 32460 | 37.6 | 106.9 · 90.3, -560.9 | tents | `blocked (src/engine/bake.ts:48)` 3.7 ms, `BufferAttribute (node_modules/.vite/deps/three.module-DtCOItd2.js:12773) via plate (src/areas/campground/models/radio.ts:13)` 2.7 ms, `add (src/engine/build.ts:30)` 2.5 ms |
| 32628 | 27.3 | 130.3 · 111.1, -571.3 | decoding textures | `(garbage collector)` 22.3 ms, `(program)` 3.2 ms, `updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:10157) via Object3D.updateMatrixWorld (src/engine/stillness.ts:41)` 0.3 ms |
| 44412 | 26.0 | 1498.9 · 224.7, -1322.9 | — | `distanceTo (src/engine/chunks.ts:59)` 2.8 ms, `boxesOf (src/engine/chunks.ts:16)` 2.3 ms, `fromBufferAttribute (node_modules/.vite/deps/three.module-DtCOItd2.js:4959) via ahead (src/engine/clearance.ts:20)` 1.6 ms |
| 32461 | 24.6 | 107.1 · 90.4, -561.0 | tent doors | `partition (src/areas/campground/batches.ts:50)` 3.3 ms, `copy (node_modules/.vite/deps/three.module-DtCOItd2.js:12923) via addTentFurniture (src/areas/campground/tentFurniture.ts:47)` 1.6 ms, `fromBufferAttribute (node_modules/.vite/deps/three.module-DtCOItd2.js:4959) via addTentFurniture (src/areas/campground/tentFurniture.ts:47)` 1.5 ms |
| 44517 | 21.9 | 1498.9 · 224.7, -1322.9 · on foot | — | `fillText in (anonymous) (src/areas/campground/till.ts:99)` 3.2 ms, `(anonymous) (src/areas/campground/till.ts:90)` 1.5 ms, `fillText in (anonymous) (src/areas/campground/till.ts:349)` 1.2 ms |
| 44510 | 21.8 | 1498.9 · 224.7, -1322.9 · on foot | — | `add (src/engine/build.ts:30)` 6.0 ms, `(garbage collector)` 3.8 ms, `Vector2 (node_modules/.vite/deps/three.module-DtCOItd2.js:2811) via keyModel (src/areas/campground/models/keys.ts:10)` 1.6 ms |
| 32444 | 20.7 | 104.7 · 88.2, -560.0 | washroom doors | `blocked (src/engine/bake.ts:48)` 9.5 ms, `add (src/engine/build.ts:30)` 1.7 ms, `washroom (src/areas/campground/models/washroom.ts:8)` 0.9 ms |
| 25940 | 20.5 | -517.4 · -0.0, 0.4 | — | `(program)` 10.7 ms, `distanceTo (src/engine/chunks.ts:59)` 1.3 ms, `ahead (src/engine/clearance.ts:20)` 0.9 ms |
| 31633 | 20.2 | 16.7 · 5.1, -532.3 | — | `wasm-function[498] (00bc1dde:1) via update (src/engine/physics.ts:487)` 16.6 ms, `getAll (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:5055) via update (src/engine/physics.ts:487)` 3.4 ms, `locate in run (tests/tester.ts:28)` 0.1 ms |
| 32441 | 19.3 | 104.3 · 87.9, -559.8 | truck | `(garbage collector)` 2.7 ms, `uvAt (src/truck/rearMirror.ts:249)` 1.9 ms, `(anonymous) (src/truck/rearMirror.ts:226)` 1.6 ms |
| 32443 | 18.3 | 104.6 · 88.1, -559.9 | washroom doors | `free (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:2380) via (anonymous) (src/engine/parts/swing.ts:24)` 2.5 ms, `js-to-wasm:i:i (0001ec7e:1) via (anonymous) (src/engine/parts/swing.ts:24)` 1.4 ms, `wasm-function[352] (00bc1dde:1) via (anonymous) (src/engine/parts/swing.ts:24)` 0.9 ms |
| 32456 | 17.8 | 106.4 · 89.8, -560.7 | dumpster | `buildPlane (node_modules/.vite/deps/three.module-DtCOItd2.js:21721) via box (src/engine/build.ts:100)` 4.2 ms, `Float32BufferAttribute (node_modules/.vite/deps/three.module-DtCOItd2.js:13444) via box (src/engine/build.ts:100)` 1.7 ms, `(garbage collector)` 1.6 ms |
| 19457 | 17.0 | -517.4 · -0.0, 0.4 | — | `boxesOf (src/engine/chunks.ts:16)` 3.6 ms, `distanceTo (src/engine/chunks.ts:59)` 3.5 ms, `ahead (src/engine/clearance.ts:20)` 1.8 ms |
| 32442 | 15.8 | 104.4 · 88.0, -559.9 | cottage doors | `wasm-function[431] (00bc1dde:1) via update (src/engine/physics.ts:487)` 1.4 ms, `modelSteps (src/areas/campground/models/prepare.ts:22)` 1.1 ms, `getWorldPosition (node_modules/.vite/deps/three.module-DtCOItd2.js:10032) via lost (src/engine/sound.ts:1111)` 0.7 ms |
| 32455 | 15.3 | 106.2 · 89.6, -560.6 | bikes | `lockerDoor (src/areas/campground/models/camping.ts:2314)` 2.5 ms, `clearRect in write (src/engine/text.ts:41)` 1.6 ms, `fillText in (anonymous) (src/engine/text.ts:64)` 0.8 ms |
| 1953 | 15.1 | -2265.5 · 2.6, 1748.5 | — | `seamless (src/engine/sound.ts:1145)` 9.6 ms, `start (src/engine/sound.ts:1080)` 1.3 ms, `PositionalAudio (node_modules/.vite/deps/three.module-DtCOItd2.js:37197) via placed (src/engine/sound.ts:930)` 0.5 ms |
| 44414 | 14.9 | 1498.9 · 224.7, -1322.9 · on foot | — | `position (src/engine/parts/socket.ts:70)` 2.5 ms, `stall (src/areas/campground/washroom.ts:281)` 1.1 ms, `toArray (node_modules/.vite/deps/three.module-DtCOItd2.js:4946) via add (src/engine/build.ts:30)` 0.6 ms |
| 44528 | 14.7 | 1498.9 · 224.7, -1322.9 · on foot | — | `bend (src/objects/store.ts:31)` 1.0 ms, `prop (src/engine/area.ts:376)` 1.0 ms, `dress (src/looks.ts:78)` 0.8 ms |
| 32484 | 14.2 | 110.3 · 93.3, -562.3 | campground voices | `(garbage collector)` 7.9 ms, `updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:37319) via Object3D.updateMatrixWorld (src/engine/stillness.ts:41)` 4.7 ms, `roadPoint (src/areas/lake-road/shoreRoute.ts:102)` 0.5 ms |
| 3130 | 13.8 | -2265.5 · 2.6, 1748.5 | — | `linearRampToValueAtTime in updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:37319)` 6.5 ms, `place (src/areas/lake-road/truck.ts:608)` 0.7 ms, `Object3D.updateMatrix (src/engine/stillness.ts:37)` 0.7 ms |
| 31634 | 12.9 | 16.8 · 5.2, -532.3 | — | `update (node_modules/.vite/deps/three.module-DtCOItd2.js:36442) via Object3D.updateMatrixWorld (src/engine/stillness.ts:41)` 4.5 ms, `setTargetAtTime in set (src/engine/sound.ts:1131)` 4.0 ms, `update (src/areas/lake-road/headlights.ts:172)` 1.4 ms |
| 32467 | 12.6 | 107.9 · 91.1, -561.3 | night lighting | `(anonymous) (src/objects/campGear.ts:252)` 0.9 ms, `BufferAttribute (node_modules/.vite/deps/three.module-DtCOItd2.js:12773) via quads (src/areas/campground/litWindows.ts:152)` 0.8 ms, `place (src/engine/area.ts:247)` 0.5 ms |
| 32457 | 12.1 | 106.5 · 89.9, -560.7 | campground lights | `b.surface.color (src/areas/campground/models/bags.ts:32)` 3.7 ms, `surface (src/engine/build.ts:154)` 1.2 ms, `buildSteps (src/areas/campground/index.ts:47)` 0.6 ms |
| 32458 | 10.9 | 106.7 · 90.0, -560.8 | campground lights | `ring (src/areas/campground/models/camper.ts:139)` 1.3 ms, `along (src/areas/campground/models/camper.ts:80)` 0.8 ms, `surface (src/engine/build.ts:154)` 0.7 ms |
| 31288 | 9.8 | -5.3 · 0.0, -511.7 | — | `(anonymous) (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:6761) via update (src/engine/physics.ts:487)` 9.6 ms, `record in update (src/engine/area.ts:747)` 0.1 ms, `wasm-to-js in forEachColliderHandle (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:560)` 0.1 ms |
| 32459 | 9.8 | 106.8 · 90.1, -560.8 | campground lights | `surface (src/engine/build.ts:154)` 0.9 ms, `CampLamp (src/areas/campground/lamps.ts:79)` 0.7 ms, `draw (src/objects/lantern.ts:14)` 0.7 ms |
| 32448 | 8.9 | 105.3 · 88.7, -560.2 | flags | `shade (src/engine/build.ts:201)` 0.9 ms, `toArray (node_modules/.vite/deps/three.module-DtCOItd2.js:4946) via (anonymous) (src/engine/build.ts:144)` 0.7 ms, `blocked (src/engine/bake.ts:48)` 0.5 ms |
| 3127 | 8.8 | -2265.5 · 2.6, 1748.5 | — | `linearRampToValueAtTime in updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:37319)` 5.5 ms, `wasm-function[2411] (00bc1dde:1) via update (src/engine/area.ts:747)` 0.6 ms, `updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:10157) via Object3D.updateMatrixWorld (src/engine/stillness.ts:41)` 0.3 ms |
| 7379 | 8.8 | -1836.8 · 0.0, 1319.8 | — | `seamless (src/engine/sound.ts:1145)` 7.6 ms, `getChannelData in seamless (src/engine/sound.ts:1145)` 0.3 ms, `createGain in start (src/engine/sound.ts:1080)` 0.2 ms |
| 32462 | 8.7 | 107.2 · 90.5, -561.0 | tent doors | `surface (src/engine/build.ts:154)` 1.1 ms, `place (src/objects/canvasTent.ts:465)` 1.1 ms, `mix (src/objects/campGear.ts:369)` 1.0 ms |
| 31635 | 8.5 | 16.8 · 5.2, -532.4 | — | `decompose (node_modules/.vite/deps/three.module-DtCOItd2.js:8689) via yawOf (src/engine/player.ts:437)` 6.7 ms, `update (src/engine/parts/mechanism.ts:173)` 0.3 ms, `moved (src/engine/stillness.ts:10)` 0.3 ms |
| 32454 | 8.3 | 106.1 · 89.5, -560.6 | campsites | `measureText in wrap (src/engine/text.ts:4)` 2.3 ms, `step (src/engine/cloth.ts:73)` 1.4 ms, `clearRect in write (src/engine/text.ts:41)` 0.8 ms |

## Before cot and sign pass · AUTO · 36 updates

Peak preparation 34.9 ms. Peak update 44.2 ms. The frame list also covers the setup before the timed drive, which can produce a larger sample. Station peak 7,546,176 bytes and 4 links.

[Timing and positions](out/drive-round2-complete-auto.json) · [CPU samples](out/drive-round2-complete-auto.cpuprofile)

| Frame | Own ms | Road station · x, z | Preparation | Sampled functions and files |
| ---: | ---: | --- | --- | --- |
| 43171 | 44.2 | 1500.3 · 223.3, -1322.9 · on foot | — | `(program)` 8.7 ms, `(anonymous) (src/areas/campground/layout.ts:46)` 5.6 ms, `update (src/engine/area.ts:754)` 2.6 ms |
| 32333 | 36.1 | 109.5 · 92.6, -562.0 | tents | `blocked (src/engine/bake.ts:49)` 3.7 ms, `turnOf (src/engine/shapes.ts:3)` 3.6 ms, `bedCover (src/objects/canvasFurniture.ts:195)` 3.4 ms |
| 43170 | 30.1 | 1500.3 · 223.3, -1322.9 | — | `copy (node_modules/.vite/deps/three.module-DtCOItd2.js:13523) via ahead (src/engine/clearance.ts:20)` 3.9 ms, `(garbage collector)` 2.4 ms, `getX (node_modules/.vite/deps/three.module-DtCOItd2.js:13067) via ahead (src/engine/clearance.ts:20)` 1.9 ms |
| 32324 | 25.2 | 108.3 · 91.4, -561.5 | bikes | `measureText in wrap (src/engine/text.ts:4)` 2.2 ms, `fetch in load (node_modules/.vite/deps/three.module-DtCOItd2.js:32300)` 1.7 ms, `fillText in (anonymous) (src/engine/text.ts:64)` 1.7 ms |
| 43268 | 19.4 | 1500.3 · 223.3, -1322.9 · on foot | — | `shade (src/engine/build.ts:203)` 5.4 ms, `generateUUID (node_modules/.vite/deps/three.module-DtCOItd2.js:2214) via box (src/engine/build.ts:102)` 2.4 ms, `addKeys (src/areas/campground/keys.ts:8)` 1.9 ms |
| 32309 | 17.4 | 106.2 · 89.5, -560.7 | truck | `(garbage collector)` 2.3 ms, `(anonymous) (src/truck/rearMirror.ts:226)` 1.7 ms, `drawDie (src/truck/rearMirror.ts:216)` 1.6 ms |
| 32310 | 14.9 | 106.3 · 89.6, -560.7 | cottage doors | `uv (src/areas/campground/models/buildings.ts:350)` 2.0 ms, `getX (node_modules/.vite/deps/three.module-DtCOItd2.js:13067) via track (src/engine/rooms.ts:124)` 1.2 ms, `linearRampToValueAtTime in updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:37319)` 1.0 ms |
| 32328 | 14.8 | 108.8 · 91.9, -561.8 | campground lights | `b.surface.color (src/areas/campground/models/bags.ts:32)` 4.2 ms, `surface (src/engine/build.ts:156)` 1.4 ms, `bag (src/areas/campground/models/bags.ts:2)` 1.2 ms |
| 43172 | 14.6 | 1500.3 · 223.3, -1322.9 · on foot | — | `stall (src/areas/campground/washroom.ts:285)` 1.1 ms, `add (src/areas/campground/washroom.ts:226)` 0.8 ms, `lost (src/engine/sound.ts:1112)` 0.6 ms |
| 43275 | 13.9 | 1500.3 · 223.3, -1322.9 · on foot | — | `BufferAttribute (node_modules/.vite/deps/three.module-DtCOItd2.js:12773) via drawingGeometry (src/engine/build.ts:225)` 1.7 ms, `(garbage collector)` 1.4 ms, `addTill (src/areas/campground/till.ts:348)` 0.9 ms |
| 10092 | 13.8 | -1478.7 · 0.0, 961.7 | — | `rbSetTranslation (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:2288) via moveTo (src/engine/physics.ts:286)` 1.4 ms, `linearRampToValueAtTime in updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:36580)` 1.3 ms, `update (src/areas/lake-road/loop.ts:42)` 1.2 ms |
| 10090 | 13.0 | -1479.0 · 0.0, 962.0 | — | `wasm-function[447] (00bc1dde:1) via update (src/engine/physics.ts:487)` 2.6 ms, `js-to-wasm:ii: (00bc1dde:1) via update (src/engine/physics.ts:487)` 1.3 ms, `compose (node_modules/.vite/deps/three.module-DtCOItd2.js:8650) via Object3D.updateMatrix (src/engine/stillness.ts:37)` 0.9 ms |
| 43286 | 12.7 | 1500.3 · 223.3, -1322.9 · on foot | — | `b.surface.gloss.gloss (src/objects/store.ts:33)` 1.2 ms, `surface (src/engine/build.ts:156)` 1.0 ms, `multiplyMatrices (node_modules/.vite/deps/three.module-DtCOItd2.js:8340) via update (src/engine/physics.ts:487)` 0.7 ms |
| 10269 | 12.5 | -1454.1 · -0.0, 937.1 | — | `(garbage collector)` 11.5 ms, `(anonymous) (src/areas/lake-road/wheat.ts:106)` 0.3 ms, `update (src/engine/physics.ts:487)` 0.2 ms |
| 32329 | 12.1 | 109.0 · 92.1, -561.8 | campground lights | `addSocks (src/areas/campground/camper.ts:19)` 1.4 ms, `surface (src/engine/build.ts:156)` 1.4 ms, `ring (src/areas/campground/models/camper.ts:139)` 1.2 ms |
| 32332 | 11.6 | 109.4 · 92.4, -562.0 | tent cot | `(garbage collector)` 2.5 ms, `multiplyMatrices (node_modules/.vite/deps/three.module-DtCOItd2.js:8340) via Object3D.updateMatrixWorld (src/engine/stillness.ts:41)` 2.4 ms, `add (src/engine/build.ts:30)` 0.5 ms |
| 32346 | 11.5 | 111.3 · 94.2, -562.8 | night lighting | `blocked (src/engine/bake.ts:49)` 1.6 ms, `(anonymous) (src/areas/campground/models/buildings.ts:637)` 1.0 ms, `buildSteps (src/areas/campground/index.ts:47)` 0.8 ms |
| 33424 | 11.4 | 261.0 · 157.7, -685.1 | compiling shaders | `(garbage collector)` 5.3 ms, `replaceLightNums (node_modules/.vite/deps/three.module-DtCOItd2.js:46473) via compile (src/areas/lake-road/campArrival.ts:202)` 4.0 ms, `wasm-function[356] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.6 ms |
| 32368 | 11.3 | 114.4 · 97.0, -564.0 | campground voices | `fetch in load (src/engine/sound.ts:954)` 9.7 ms, `wasm-function[2664] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.2 ms, `(anonymous) (src/areas/lake-road/truck.ts:612)` 0.2 ms |
| 32482 | 11.1 | 130.2 · 111.0, -571.3 | decoding textures | `(garbage collector)` 7.0 ms, `unmapRemovedColliders (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:6768) via update (src/engine/physics.ts:487)` 1.2 ms, `updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:37319) via Object3D.updateMatrixWorld (src/engine/stillness.ts:41)` 1.0 ms |
| 10089 | 11.0 | -1479.1 · 0.0, 962.1 | — | `Object3D.updateMatrix (src/engine/stillness.ts:37)` 3.2 ms, `moved (src/engine/stillness.ts:10)` 1.1 ms, `_onChangeCallback (node_modules/.vite/deps/three.module-DtCOItd2.js:4040) via Object3D.updateMatrixWorld (src/engine/stillness.ts:41)` 1.1 ms |
| 31358 | 11.0 | 0.5 · 0.0, -517.5 | — | `updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:10157) via Object3D.updateMatrixWorld (src/engine/stillness.ts:41)` 5.8 ms, `linearRampToValueAtTime in updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:36580)` 2.8 ms, `Object3D.updateMatrixWorld (src/engine/stillness.ts:41)` 1.3 ms |
| 43173 | 10.9 | 1500.3 · 223.3, -1322.9 · on foot | — | `(garbage collector)` 5.9 ms, `releaseStatesOfProgram (node_modules/.vite/deps/three.module-DtCOItd2.js:44446) via disposeSteps (src/engine/area.ts:856)` 0.4 ms, `updateMatrix (node_modules/.vite/deps/three.module-DtCOItd2.js:10134) via Object3D.updateMatrix (src/engine/stillness.ts:37)` 0.3 ms |
| 32339 | 10.8 | 110.3 · 93.3, -562.4 | tent doors | `shade (src/engine/build.ts:203)` 1.9 ms, `(anonymous) (src/objects/campGear.ts:382)` 1.0 ms, `place (src/objects/canvasTent.ts:465)` 0.7 ms |
| 19591 | 10.3 | -517.3 · 0.0, 0.3 | — | `boxesOf (src/engine/chunks.ts:16)` 2.7 ms, `getY (node_modules/.vite/deps/three.module-DtCOItd2.js:13090) via boxesOf (src/engine/chunks.ts:16)` 2.1 ms, `fromBufferAttribute (node_modules/.vite/deps/three.module-DtCOItd2.js:4959) via ahead (src/engine/clearance.ts:20)` 0.7 ms |
| 11666 | 10.1 | -1260.1 · 0.0, 743.1 | — | `linearRampToValueAtTime in updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:37319)` 2.0 ms, `update (node_modules/.vite/deps/three.module-DtCOItd2.js:36442) via Object3D.updateMatrixWorld (src/engine/stillness.ts:41)` 1.5 ms, `linearRampToValueAtTime in updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:36580)` 1.1 ms |
| 8659 | 9.5 | -1677.7 · 0.0, 1160.7 | — | `multiplyMatrices (node_modules/.vite/deps/three.module-DtCOItd2.js:8340) via Object3D.updateMatrixWorld (src/engine/stillness.ts:41)` 4.0 ms, `linearRampToValueAtTime in updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:37319)` 3.0 ms, `setTargetAtTime in update (src/areas/lake-road/radio.ts:140)` 0.6 ms |
| 32369 | 9.5 | 114.5 · 97.1, -564.1 | campground voices | `wasm-function[334] (00bc1dde:1) via update (src/engine/physics.ts:487)` 5.1 ms, `fetch in load (src/engine/sound.ts:954)` 1.9 ms, `remember (src/truck/driving.ts:48)` 0.8 ms |
| 43234 | 9.3 | 1500.3 · 223.3, -1322.9 · on foot | — | `(garbage collector)` 1.7 ms, `surface (src/engine/build.ts:156)` 0.7 ms, `set (node_modules/.vite/deps/three.module-DtCOItd2.js:4119) via place (src/engine/area.ts:253)` 0.6 ms |
| 10101 | 9.1 | -1477.4 · 0.0, 960.4 | — | `moved (src/engine/stillness.ts:10)` 2.4 ms, `linearRampToValueAtTime in updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:37319)` 1.2 ms, `Object3D.updateMatrix (src/engine/stillness.ts:37)` 0.9 ms |
| 32155 | 9.1 | 84.8 · 69.8, -552.3 | buildings | `buildSteps (src/areas/campground/index.ts:47)` 4.0 ms, `placeThings (src/areas/campground/place.ts:44)` 1.8 ms, `(anonymous) (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:4445) via update (src/engine/physics.ts:487)` 0.9 ms |
| 8644 | 9.0 | -1679.8 · 0.0, 1162.8 | — | `Object3D.updateMatrix (src/engine/stillness.ts:37)` 1.9 ms, `wasm-function[2664] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.8 ms, `(anonymous) (src/areas/lake-road/wheat.ts:94)` 0.6 ms |
| 32315 | 9.0 | 107.0 · 90.3, -561.0 | flags | `blocked (src/engine/bake.ts:49)` 1.2 ms, `(anonymous) (src/areas/campground/horseshoes.ts:74)` 0.5 ms, `addHorseshoes (src/areas/campground/horseshoes.ts:46)` 0.5 ms |
| 135 | 8.9 | -2265.5 · 2.6, 1748.5 | — | `update (src/engine/area.ts:754)` 2.0 ms, `wasm-function[1400] (00bc1dde:1) via dispose (src/engine/physics.ts:111)` 1.7 ms, `(anonymous) (src/areas/lake-road/index.ts:247)` 0.9 ms |
| 18311 | 8.2 | -527.8 · 0.0, 10.8 | — | `Vector3 (node_modules/.vite/deps/three.module-DtCOItd2.js:4091) via (anonymous) (src/truck/rearMirror.ts:378)` 4.0 ms, `invert (node_modules/.vite/deps/three.module-DtCOItd2.js:8490) via (anonymous) (src/truck/rearMirror.ts:378)` 3.6 ms, `wasm-function[2664] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.3 ms |
| 269 | 8.1 | -2265.5 · 2.6, 1748.5 | — | `(garbage collector)` 7.3 ms, `(program)` 0.2 ms, `update (src/engine/physics.ts:487)` 0.2 ms |

| Road view | Station (m) | Heading offset (radians) | Texture bytes | Buffer bytes | Links |
| --- | ---: | ---: | ---: | ---: | ---: |
| Camp reveal, on foot | 1512.0 | 0.00 | 5,962,592 | 1,583,584 | 3 |
| Camp reveal, on foot | 1512.0 | 1.57 | 4,196,608 | 459,703 | 0 |
|  | -30.0 | 0.00 | 4,196,608 | 209,984 | 1 |
|  | -2260.0 | 0.00 | 761,856 | 2,074,208 | 1 |
| Parking bay, on foot | 1500.0 | 0.00 | 1,864,464 | 166,404 | 4 |
|  | -1410.0 | 0.00 | 1,482,752 | 0 | 0 |
|  | -1260.0 | 0.00 | 1,482,752 | 0 | 0 |
|  | -1250.0 | 0.00 | 1,482,752 | 0 | 0 |
| Parking bay, on foot | 1500.0 | 1.57 | 1,310,720 | 97,920 | 0 |
|  | -70.0 | 0.00 | 761,856 | 158,472 | 0 |
|  | -1830.0 | 0.00 | 761,856 | 71,220 | 0 |
|  | -2240.0 | 0.00 | 761,856 | 38,148 | 0 |
|  | -1760.0 | 0.00 | 720,896 | 69,508 | 0 |
|  | -2160.0 | 0.00 | 761,856 | 0 | 0 |
|  | -1450.0 | 0.00 | 761,856 | 0 | 0 |
|  | -1440.0 | 0.00 | 761,856 | 0 | 0 |
|  | -1430.0 | 0.00 | 761,856 | 0 | 0 |
|  | -1420.0 | 0.00 | 761,856 | 0 | 0 |
|  | -1240.0 | 0.00 | 761,856 | 0 | 0 |
|  | -1230.0 | 0.00 | 761,856 | 0 | 0 |
|  | -1220.0 | 0.00 | 761,856 | 0 | 0 |
|  | -1210.0 | 0.00 | 761,856 | 0 | 0 |
|  | -1110.0 | 0.00 | 761,856 | 0 | 0 |
|  | -1800.0 | 0.00 | 720,896 | 0 | 0 |
|  | -1710.0 | 0.00 | 720,896 | 0 | 0 |
|  | -1340.0 | 0.00 | 720,896 | 0 | 0 |
|  | -1030.0 | 0.00 | 720,896 | 0 | 0 |
|  | -190.0 | 0.00 | 720,896 | 0 | 0 |
|  | -50.0 | 0.00 | 720,896 | 0 | 0 |

## Before cot and sign pass · Manual · 29 updates

Peak preparation 20.6 ms. Peak update 35.0 ms. The frame list also covers the setup before the timed drive, which can produce a larger sample. Station peak 7,546,176 bytes and 4 links.

[Timing and positions](out/drive-round2-complete-manual.json) · [CPU samples](out/drive-round2-complete-manual.cpuprofile)

| Frame | Own ms | Road station · x, z | Preparation | Sampled functions and files |
| ---: | ---: | --- | --- | --- |
| 44352 | 35.0 | 1498.9 · 224.7, -1322.9 · on foot | — | `(anonymous) (src/areas/campground/layout.ts:46)` 3.1 ms, `multiply (node_modules/.vite/deps/three.module-DtCOItd2.js:4317) via add (src/engine/build.ts:30)` 2.9 ms, `update (src/engine/area.ts:754)` 2.4 ms |
| 27984 | 30.8 | -451.2 · -0.1, -65.8 | — | `(garbage collector)` 28.8 ms, `has (src/areas/lake-road/cliffFall.ts:84)` 0.9 ms, `(anonymous) (src/areas/lake-road/index.ts:247)` 0.2 ms |
| 44351 | 26.3 | 1498.9 · 224.7, -1322.9 | — | `boxesOf (src/engine/chunks.ts:16)` 3.0 ms, `(garbage collector)` 2.4 ms, `ahead (src/engine/clearance.ts:20)` 1.4 ms |
| 32240 | 22.4 | 84.9 · 70.0, -552.2 | cottage doors | `(garbage collector)` 2.4 ms, `light (src/engine/bake.ts:79)` 2.4 ms, `blocked (src/engine/bake.ts:49)` 1.6 ms |
| 233 | 20.4 | -2265.5 · 2.6, 1748.5 | — | `(garbage collector)` 19.4 ms, `getWorldPosition (node_modules/.vite/deps/three.module-DtCOItd2.js:10032) via head (src/engine/player.ts:114)` 0.2 ms, `moved (src/engine/stillness.ts:10)` 0.2 ms |
| 32262 | 19.0 | 87.9 · 72.8, -553.3 | tents | `blocked (src/engine/bake.ts:49)` 3.6 ms, `(garbage collector)` 2.5 ms, `(anonymous) (src/objects/campGear.ts:252)` 2.2 ms |
| 32254 | 17.7 | 86.8 · 71.8, -552.9 | bikes | `(garbage collector)` 3.2 ms, `any in load (node_modules/.vite/deps/three.module-DtCOItd2.js:32300)` 1.1 ms, `fillText in (anonymous) (src/engine/text.ts:64)` 0.8 ms |
| 32239 | 15.8 | 84.7 · 69.8, -552.2 | truck | `drawDie (src/truck/rearMirror.ts:216)` 3.2 ms, `(anonymous) (src/truck/rearMirror.ts:226)` 1.4 ms, `surface (src/engine/build.ts:156)` 1.0 ms |
| 25879 | 15.2 | -517.4 · -0.0, 0.4 | — | `(program)` 9.2 ms, `wasm-function[2664] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.4 ms, `Tumble (src/areas/lake-road/blockage.ts:782)` 0.3 ms |
| 19457 | 13.9 | -517.4 · -0.0, 0.4 | — | `boxesOf (src/engine/chunks.ts:16)` 5.8 ms, `distanceTo (src/engine/chunks.ts:59)` 1.9 ms, `copy (node_modules/.vite/deps/three.module-DtCOItd2.js:13523) via ahead (src/engine/clearance.ts:20)` 1.4 ms |
| 32204 | 13.8 | 79.9 · 65.3, -550.4 | buildings | `(garbage collector)` 10.1 ms, `(program)` 3.0 ms, `placeThings (src/areas/campground/place.ts:44)` 0.4 ms |
| 32258 | 13.4 | 87.4 · 72.3, -553.1 | campground lights | `b.surface.color (src/areas/campground/models/bags.ts:32)` 4.3 ms, `(anonymous) (src/areas/campground/models/bags.ts:34)` 1.1 ms, `shade (src/engine/build.ts:203)` 0.8 ms |
| 32261 | 13.0 | 87.8 · 72.7, -553.3 | tent cot | `addShape (node_modules/.vite/deps/three.module-DtCOItd2.js:25191) via plate (src/areas/campground/models/radio.ts:13)` 4.3 ms, `BufferAttribute (node_modules/.vite/deps/three.module-DtCOItd2.js:12773) via plate (src/areas/campground/models/radio.ts:13)` 0.7 ms, `setTargetAtTime in update (src/areas/lake-road/radio.ts:140)` 0.4 ms |
| 44353 | 12.9 | 1498.9 · 224.7, -1322.9 · on foot | — | `furnish (src/areas/campground/washroom.ts:76)` 1.2 ms, `stall (src/areas/campground/washroom.ts:285)` 0.9 ms, `eyes (src/engine/area.ts:691)` 0.4 ms |
| 32273 | 12.5 | 89.4 · 74.2, -553.9 | night lighting | `Object3D (node_modules/.vite/deps/three.module-DtCOItd2.js:9348) via Socket (src/engine/parts/socket.ts:9)` 1.5 ms, `blocked (src/engine/bake.ts:49)` 0.9 ms, `(garbage collector)` 0.7 ms |
| 32259 | 12.4 | 87.5 · 72.4, -553.2 | campground lights | `ring (src/areas/campground/models/camper.ts:139)` 1.4 ms, `along (src/areas/campground/models/camper.ts:80)` 1.1 ms, `surface (src/engine/build.ts:156)` 1.0 ms |
| 44467 | 12.1 | 1498.9 · 224.7, -1322.9 · on foot | — | `b.surface.gloss.gloss (src/objects/store.ts:33)` 1.6 ms, `b.surface.gloss.gloss (src/objects/store.ts:51)` 0.8 ms, `surface (src/engine/build.ts:156)` 0.7 ms |
| 32245 | 11.6 | 85.6 · 70.6, -552.5 | flags | `blocked (src/engine/bake.ts:49)` 1.1 ms, `set (node_modules/.vite/deps/three.module-DtCOItd2.js:4119) via surface (src/engine/build.ts:156)` 0.9 ms, `shade (src/engine/build.ts:203)` 0.9 ms |
| 44456 | 10.9 | 1498.9 · 224.7, -1322.9 · on foot | — | `CylinderGeometry (node_modules/.vite/deps/three.module-DtCOItd2.js:22024) via rod (src/engine/build.ts:108)` 0.9 ms, `dress (src/looks.ts:78)` 0.7 ms, `addTill (src/areas/campground/till.ts:348)` 0.7 ms |
| 32260 | 10.0 | 87.6 · 72.5, -553.2 | campground lights | `add (src/engine/build.ts:30)` 0.7 ms, `lantern (src/objects/lantern.ts:309)` 0.7 ms, `applyMatrix4 (node_modules/.vite/deps/three.module-DtCOItd2.js:4398) via add (src/engine/build.ts:30)` 0.6 ms |
| 44449 | 9.9 | 1498.9 · 224.7, -1322.9 · on foot | — | `(anonymous) (src/areas/campground/models/keys.ts:140)` 1.5 ms, `addKeys (src/areas/campground/keys.ts:8)` 0.8 ms, `Float32BufferAttribute (node_modules/.vite/deps/three.module-DtCOItd2.js:13444) via drawingGeometry (src/engine/build.ts:225)` 0.8 ms |
| 32307 | 9.7 | 94.2 · 78.6, -555.7 | collecting render assets | `(garbage collector)` 6.8 ms, `prepare (src/areas/lake-road/campArrival.ts:125)` 1.7 ms, `wasm-function[757] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.2 ms |
| 1953 | 9.5 | -2265.5 · 2.6, 1748.5 | — | `seamless (src/engine/sound.ts:1153)` 4.0 ms, `start (src/engine/sound.ts:1081)` 1.2 ms, `PositionalAudio (node_modules/.vite/deps/three.module-DtCOItd2.js:37197) via placed (src/engine/sound.ts:930)` 0.7 ms |
| 32236 | 9.2 | 84.3 · 69.4, -552.0 | truck | `buildPlane (node_modules/.vite/deps/three.module-DtCOItd2.js:21721) via box (src/engine/build.ts:102)` 2.9 ms, `surface (src/engine/build.ts:156)` 0.7 ms, `add (src/engine/build.ts:30)` 0.5 ms |
| 32255 | 9.1 | 86.9 · 71.9, -553.0 | bike frame | `setFromAxisAngle (node_modules/.vite/deps/three.module-DtCOItd2.js:3692) via followVehicle (src/engine/player.ts:424)` 2.4 ms, `add (src/engine/build.ts:30)` 0.7 ms, `pipe (src/engine/build.ts:129)` 0.5 ms |
| 44358 | 9.1 | 1498.9 · 224.7, -1322.9 · on foot | — | `(anonymous) (src/areas/campground/litWindows.ts:303)` 2.4 ms, `wasm-function[30] (00bc1dde:1) via update (src/engine/physics.ts:487)` 1.4 ms, `distanceTo (src/engine/chunks.ts:59)` 0.4 ms |
| 31506 | 8.8 | 12.5 · 2.5, -529.0 | — | `linearRampToValueAtTime in updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:37319)` 6.3 ms, `moved (src/engine/stillness.ts:10)` 1.8 ms, `wasm-function[2664] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.2 ms |
| 32246 | 8.6 | 85.7 · 70.7, -552.5 | flags | `step (src/engine/cloth.ts:73)` 2.9 ms, `step (src/areas/campground/flags.ts:63)` 2.4 ms, `(anonymous) (src/areas/campground/flags.ts:35)` 0.7 ms |
| 31539 | 8.4 | 14.6 · 3.7, -530.7 | — | `__wbg_call_187d372bd5fdd4aa (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:4444) via update (src/engine/physics.ts:487)` 5.3 ms, `wasm-function[498] (00bc1dde:1) via update (src/engine/physics.ts:487)` 1.2 ms, `linearRampToValueAtTime in updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:36580)` 0.5 ms |

| Road view | Station (m) | Heading offset (radians) | Texture bytes | Buffer bytes | Links |
| --- | ---: | ---: | ---: | ---: | ---: |
| Camp reveal, on foot | 1512.0 | 0.00 | 5,962,592 | 1,583,584 | 3 |
| Camp reveal, on foot | 1512.0 | 1.57 | 4,196,608 | 459,703 | 0 |
|  | -30.0 | 0.00 | 4,196,608 | 263,552 | 1 |
| Parking bay, on foot | 1500.0 | 0.00 | 1,864,464 | 166,404 | 4 |
|  | -1410.0 | 0.00 | 1,482,752 | 53,568 | 0 |
|  | -1260.0 | 0.00 | 1,482,752 | 53,568 | 0 |
|  | -1250.0 | 0.00 | 1,482,752 | 53,568 | 0 |
| Parking bay, on foot | 1500.0 | 1.57 | 1,310,720 | 43,818 | 0 |
|  | -2260.0 | 0.00 | 761,856 | 238,848 | 0 |
|  | -70.0 | 0.00 | 761,856 | 212,040 | 0 |
|  | -1830.0 | 0.00 | 761,856 | 124,788 | 0 |
|  | -2240.0 | 0.00 | 761,856 | 91,716 | 0 |
|  | -1760.0 | 0.00 | 720,896 | 123,076 | 0 |
|  | -2160.0 | 0.00 | 761,856 | 53,568 | 0 |
|  | -1450.0 | 0.00 | 761,856 | 53,568 | 0 |
|  | -1440.0 | 0.00 | 761,856 | 53,568 | 0 |
|  | -1430.0 | 0.00 | 761,856 | 53,568 | 0 |
|  | -1420.0 | 0.00 | 761,856 | 53,568 | 0 |
|  | -1240.0 | 0.00 | 761,856 | 53,568 | 0 |
|  | -1230.0 | 0.00 | 761,856 | 53,568 | 0 |
|  | -1220.0 | 0.00 | 761,856 | 53,568 | 0 |
|  | -1210.0 | 0.00 | 761,856 | 53,568 | 0 |
|  | -1110.0 | 0.00 | 761,856 | 53,568 | 0 |
|  | -1800.0 | 0.00 | 720,896 | 53,568 | 0 |
|  | -1710.0 | 0.00 | 720,896 | 53,568 | 0 |
|  | -1340.0 | 0.00 | 720,896 | 53,568 | 0 |
|  | -1030.0 | 0.00 | 720,896 | 53,568 | 0 |
|  | -190.0 | 0.00 | 720,896 | 53,568 | 0 |
|  | -50.0 | 0.00 | 720,896 | 53,568 | 0 |

## Round 2 · AUTO · 48 updates

Peak preparation 34.9 ms. Peak update 39.5 ms. The frame list also covers the setup before the timed drive, which can produce a larger sample. Station peak 7,546,176 bytes and 4 links.

[Timing and positions](out/drive-round2-revised-auto.json) · [CPU samples](out/drive-round2-revised-auto.cpuprofile)

| Frame | Own ms | Road station · x, z | Preparation | Sampled functions and files |
| ---: | ---: | --- | --- | --- |
| 43207 | 39.5 | 1500.3 · 223.3, -1322.9 · on foot | — | `(program)` 9.3 ms, `update (src/engine/area.ts:754)` 3.5 ms, `(anonymous) (src/engine/knock.ts:376)` 2.8 ms |
| 32230 | 38.3 | 90.2 · 74.9, -554.3 | buildings | `(garbage collector)` 33.2 ms, `throughTrees (src/areas/campground/layout.ts:93)` 1.6 ms, `CampArrival.update in (anonymous) (src/areas/lake-road/index.ts:247)` 1.2 ms |
| 19613 | 27.5 | -517.3 · 0.0, 0.3 | — | `getX (node_modules/.vite/deps/three.module-DtCOItd2.js:13067) via boxesOf (src/engine/chunks.ts:16)` 7.0 ms, `(garbage collector)` 4.2 ms, `boxesOf (src/engine/chunks.ts:16)` 3.4 ms |
| 43206 | 26.4 | 1500.3 · 223.3, -1322.9 | — | `intersectsSphere (node_modules/.vite/deps/three.module-DtCOItd2.js:17163) via ahead (src/engine/clearance.ts:20)` 1.8 ms, `boxesOf (src/engine/chunks.ts:16)` 1.7 ms, `getX (node_modules/.vite/deps/three.module-DtCOItd2.js:13067) via ahead (src/engine/clearance.ts:20)` 1.5 ms |
| 32388 | 21.1 | 112.1 · 95.0, -563.1 | cottage doors | `(garbage collector)` 2.8 ms, `pipe (src/engine/build.ts:129)` 2.0 ms, `loose (src/areas/campground/place.ts:208)` 0.9 ms |
| 21368 | 18.5 | -517.3 · 0.0, 0.3 | — | `setTargetAtTime in update (src/areas/lake-road/radio.ts:140)` 2.3 ms, `update (src/areas/lake-road/radio.ts:140)` 2.2 ms, `applyMatrix4 (node_modules/.vite/deps/three.module-DtCOItd2.js:4398) via ahead (src/engine/clearance.ts:20)` 2.0 ms |
| 32446 | 18.2 | 120.2 · 102.3, -566.5 | campground voices | `fetch in load (src/engine/sound.ts:954)` 16.1 ms, `load (src/engine/sound.ts:954)` 0.6 ms, `update (src/engine/area.ts:754)` 0.3 ms |
| 16378 | 15.8 | -608.7 · 0.0, 91.7 | — | `moved (src/engine/stillness.ts:10)` 3.7 ms, `update (src/engine/physics.ts:487)` 1.9 ms, `updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:10157) via Object3D.updateMatrixWorld (src/engine/stillness.ts:41)` 1.5 ms |
| 32403 | 13.6 | 114.2 · 96.9, -564.0 | bikes | `fetch in load (node_modules/.vite/deps/three.module-DtCOItd2.js:32300)` 1.0 ms, `addCamp (src/areas/campground/camp.ts:33)` 0.7 ms, `load (node_modules/.vite/deps/three.module-DtCOItd2.js:32300) via load (src/objects/person.ts:8)` 0.7 ms |
| 32407 | 13.5 | 114.8 · 97.4, -564.2 | campground lights | `b.surface.color (src/areas/campground/models/bags.ts:32)` 3.6 ms, `surface (src/engine/build.ts:156)` 2.0 ms, `geometry (src/engine/shapes.ts:18)` 1.3 ms |
| 157 | 12.9 | -2265.5 · 2.6, 1748.5 | — | `update (src/engine/area.ts:754)` 2.0 ms, `plain (src/areas/lake-road/loop.ts:7)` 1.7 ms, `wasm-function[1676] (00bc1dde:1) via dispose (src/engine/physics.ts:111)` 1.5 ms |
| 32433 | 12.8 | 118.4 · 100.6, -565.7 | campground recordings | `fetch in load (src/engine/sound.ts:954)` 11.4 ms, `(program)` 1.3 ms, `load (src/engine/sound.ts:954)` 0.1 ms |
| 32387 | 12.4 | 112.0 · 94.8, -563.1 | truck | `(garbage collector)` 2.0 ms, `drawDie (src/truck/rearMirror.ts:216)` 1.2 ms, `dA (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:4346) via addToMover (src/engine/physics.ts:148)` 1.0 ms |
| 43208 | 12.4 | 1500.3 · 223.3, -1322.9 · on foot | — | `wasm-function[110] (00bc1dde:1) via addFixed (src/engine/physics.ts:116)` 1.9 ms, `(anonymous) (src/areas/campground/index.ts:87)` 0.8 ms, `rotateY (node_modules/.vite/deps/three.module-DtCOItd2.js:9775) via (anonymous) (src/truck/rearMirror.ts:354)` 0.6 ms |
| 43226 | 11.9 | 1500.3 · 223.3, -1322.9 · on foot | — | `updateWorldMatrix (node_modules/.vite/deps/three.module-DtCOItd2.js:10180) via (anonymous) (src/truck/rearMirror.ts:378)` 1.4 ms, `update (src/engine/area.ts:754)` 0.7 ms, `distanceTo (src/engine/chunks.ts:59)` 0.6 ms |
| 32408 | 11.9 | 114.9 · 97.5, -564.3 | campground lights | `ring (src/areas/campground/models/camper.ts:139)` 0.9 ms, `along (src/areas/campground/models/camper.ts:80)` 0.8 ms, `surface (src/engine/build.ts:156)` 0.7 ms |
| 43311 | 11.8 | 1500.3 · 223.3, -1322.9 · on foot | — | `add (src/engine/build.ts:30)` 0.8 ms, `addTill (src/areas/campground/till.ts:348)` 0.7 ms, `buildPlane (node_modules/.vite/deps/three.module-DtCOItd2.js:21721) via box (src/engine/build.ts:102)` 0.6 ms |
| 43304 | 11.5 | 1500.3 · 223.3, -1322.9 · on foot | — | `shade (src/engine/build.ts:203)` 1.6 ms, `fromBufferAttribute (node_modules/.vite/deps/three.module-DtCOItd2.js:4959) via keyModel (src/areas/campground/models/keys.ts:10)` 1.2 ms, `addKeys (src/areas/campground/keys.ts:8)` 0.7 ms |
| 32422 | 11.4 | 116.9 · 99.3, -565.1 | night lighting | `decor (src/engine/area.ts:218)` 1.0 ms, `blocked (src/engine/bake.ts:49)` 0.7 ms, `fetch in load (node_modules/.vite/deps/three.module-DtCOItd2.js:32300)` 0.7 ms |
| 43223 | 11.4 | 1500.3 · 223.3, -1322.9 · on foot | — | `wasm-function[2664] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.7 ms, `burn (src/areas/campground/fire.ts:172)` 0.5 ms, `blocked (src/engine/bake.ts:49)` 0.5 ms |
| 43219 | 11.3 | 1500.3 · 223.3, -1322.9 · on foot | — | `(anonymous) (src/areas/campground/camp.ts:160)` 1.5 ms, `Object3D.updateMatrix (src/engine/stillness.ts:37)` 0.6 ms, `wasm-function[2664] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.5 ms |
| 43322 | 11.1 | 1500.3 · 223.3, -1322.9 · on foot | — | `__wbg_set_index_3a9fd81ba7ece0c0 (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:4490) via resting (src/areas/campground/guestBook.ts:219)` 0.7 ms, `dress (src/looks.ts:78)` 0.7 ms, `furnish (src/areas/campground/working.ts:79)` 0.5 ms |
| 33414 | 10.5 | 254.6 · 159.3, -678.9 | compiling shaders | `(garbage collector)` 6.4 ms, `unrollLoops (node_modules/.vite/deps/three.module-DtCOItd2.js:46490) via compile (src/areas/lake-road/campArrival.ts:202)` 0.8 ms, `compile (src/areas/lake-road/campArrival.ts:202)` 0.3 ms |
| 32410 | 10.4 | 115.2 · 97.8, -564.4 | tent cot | `setXYZ (node_modules/.vite/deps/three.module-DtCOItd2.js:13180) via plate (src/areas/campground/models/radio.ts:13)` 2.8 ms, `cabinet (src/areas/campground/models/radio.ts:35)` 0.8 ms, `Float32BufferAttribute (node_modules/.vite/deps/three.module-DtCOItd2.js:13444) via cabinet (src/areas/campground/models/radio.ts:35)` 0.4 ms |
| 43221 | 10.4 | 1500.3 · 223.3, -1322.9 · on foot | — | `wasm-function[2664] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.8 ms, `Object3D.updateMatrix (src/engine/stillness.ts:37)` 0.6 ms, `update (src/engine/area.ts:754)` 0.5 ms |
| 43222 | 10.3 | 1500.3 · 223.3, -1322.9 · on foot | — | `wasm-function[2664] (00bc1dde:1) via update (src/engine/physics.ts:487)` 1.0 ms, `wasm-function[30] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.7 ms, `updateMatrix (node_modules/.vite/deps/three.module-DtCOItd2.js:10134) via Object3D.updateMatrix (src/engine/stillness.ts:37)` 0.5 ms |
| 32224 | 10.3 | 89.4 · 74.1, -554.0 | buildings | `(garbage collector)` 3.2 ms, `(anonymous) (src/areas/lake-road/truck.ts:612)` 1.7 ms, `linearRampToValueAtTime in updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:37319)` 1.4 ms |
| 43220 | 10.1 | 1500.3 · 223.3, -1322.9 · on foot | — | `distanceTo (src/engine/chunks.ts:59)` 0.7 ms, `wasm-function[30] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.7 ms, `wasm-function[2664] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.7 ms |
| 43225 | 10.1 | 1500.3 · 223.3, -1322.9 · on foot | — | `update (src/engine/area.ts:754)` 1.6 ms, `wasm-function[30] (00bc1dde:1) via update (src/engine/physics.ts:487)` 1.3 ms, `wasm-function[2664] (00bc1dde:1) via update (src/engine/physics.ts:487)` 1.0 ms |
| 32159 | 9.9 | 80.3 · 65.7, -550.7 | sky | `buildSteps (src/areas/campground/index.ts:47)` 1.2 ms, `addSky (src/areas/campground/night.ts:295)` 1.2 ms, `(anonymous) (src/areas/campground/layout.ts:122)` 0.7 ms |
| 32453 | 9.8 | 121.2 · 103.1, -567.0 | campground voices | `fetch in load (src/engine/sound.ts:954)` 7.3 ms, `(idle)` 1.3 ms, `load (src/engine/sound.ts:954)` 0.4 ms |
| 32220 | 9.7 | 88.8 · 73.6, -553.8 | buildings | `placeThings (src/areas/campground/place.ts:44)` 2.8 ms, `portal (src/engine/rooms.ts:99)` 2.4 ms, `buildSteps (src/areas/campground/index.ts:47)` 0.7 ms |
| 32445 | 9.7 | 120.1 · 102.1, -566.5 | campground voices | `moved (src/engine/stillness.ts:10)` 3.7 ms, `wasm-function[184] (00bc1dde:1) via update (src/engine/physics.ts:487)` 3.4 ms, `fetch in load (src/engine/sound.ts:954)` 1.4 ms |
| 16375 | 9.5 | -609.1 · 0.0, 92.1 | — | `Object3D.updateMatrix (src/engine/stillness.ts:37)` 1.3 ms, `moved (src/engine/stillness.ts:10)` 1.3 ms, `setFromRotationMatrix (node_modules/.vite/deps/three.module-DtCOItd2.js:9025) via moveTo (src/engine/physics.ts:286)` 1.0 ms |
| 32229 | 9.5 | 90.1 · 74.7, -554.3 | buildings | `throughTrees (src/areas/campground/layout.ts:93)` 6.3 ms, `(garbage collector)` 1.6 ms, `projectObject (node_modules/.vite/deps/three.module-DtCOItd2.js:53008)` 1.4 ms |
| 32411 | 9.5 | 115.3 · 97.9, -564.4 | tents | `(garbage collector)` 1.8 ms, `draw (src/objects/cot.ts:6)` 1.6 ms, `cloth (src/objects/cot.ts:57)` 0.8 ms |
| 32383 | 9.3 | 111.5 · 94.3, -562.8 | truck | `addParking (src/areas/campground/parking.ts:83)` 4.0 ms, `box (src/engine/build.ts:102)` 0.9 ms, `partition (src/areas/campground/batches.ts:50)` 0.5 ms |
| 32393 | 9.2 | 112.8 · 95.6, -563.4 | flags | `pipe (src/engine/build.ts:129)` 1.8 ms, `NOWHERE (src/engine/build.ts:10)` 1.6 ms, `blocked (src/engine/bake.ts:49)` 0.9 ms |
| 200 | 9.2 | -2265.5 · 2.6, 1748.5 | — | `(garbage collector)` 8.7 ms, `record in update (src/engine/area.ts:754)` 0.2 ms, `(anonymous) (src/areas/lake-road/blockage.ts:710)` 0.2 ms |
| 18327 | 9.2 | -527.8 · 0.0, 10.8 | — | `wasm-function[437] (00bc1dde:1) via update (src/engine/physics.ts:487)` 5.4 ms, `wasm-function[446] (00bc1dde:1) via update (src/engine/physics.ts:487)` 1.8 ms, `wasm-function[447] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.4 ms |
| 32452 | 9.0 | 121.0 · 103.0, -566.9 | campground voices | `fetch in load (src/engine/sound.ts:954)` 4.6 ms, `compose (node_modules/.vite/deps/three.module-DtCOItd2.js:8650) via Object3D.updateMatrix (src/engine/stillness.ts:37)` 2.4 ms, `(program)` 0.9 ms |
| 21375 | 8.8 | -517.3 · 0.0, 0.3 | — | `(garbage collector)` 7.6 ms, `distanceTo (src/engine/chunks.ts:59)` 0.5 ms, `getX (node_modules/.vite/deps/three.module-DtCOItd2.js:13067) via distanceTo (src/engine/chunks.ts:59)` 0.4 ms |
| 43209 | 8.6 | 1500.3 · 223.3, -1322.9 · on foot | — | `(garbage collector)` 2.7 ms, `distanceTo (src/engine/chunks.ts:59)` 0.6 ms, `releaseStatesOfProgram (node_modules/.vite/deps/three.module-DtCOItd2.js:44446) via disposeSteps (src/engine/area.ts:856)` 0.5 ms |
| 32451 | 8.5 | 120.9 · 102.9, -566.9 | campground voices | `fetch in load (src/engine/sound.ts:954)` 6.4 ms, `(program)` 1.0 ms, `load (src/engine/sound.ts:954)` 0.7 ms |
| 32193 | 8.4 | 85.1 · 70.1, -552.4 | forest | `addTrees (src/areas/campground/forest.ts:270)` 0.7 ms, `Box3 (node_modules/.vite/deps/three.module-DtCOItd2.js:12213) via (anonymous) (src/areas/campground/forest.ts:385)` 0.6 ms, `copy (node_modules/.vite/deps/three.module-DtCOItd2.js:12923) via addTrees (src/areas/campground/forest.ts:270)` 0.5 ms |
| 21366 | 8.3 | -517.3 · 0.0, 0.3 | — | `object.<computed> in update (src/engine/area.ts:754)` 2.1 ms, `get (node_modules/.vite/deps/@dimforge_rapier3d-compat.js:5048) via update (src/engine/physics.ts:487)` 2.0 ms, `game.update in run (tests/tester.ts:28)` 1.6 ms |
| 31341 | 8.1 | -3.7 · -0.0, -513.3 | — | `wasm-function[96] (00bc1dde:1) via update (src/engine/physics.ts:487)` 3.2 ms, `speak (src/engine/sound.ts:966)` 1.4 ms, `createGain in Audio (node_modules/.vite/deps/three.module-DtCOItd2.js:36636)` 0.7 ms |
| 32417 | 8.1 | 116.2 · 98.6, -564.8 | tent doors | `move (src/objects/canvasTent.ts:494)` 3.3 ms, `addTentDoors (src/areas/campground/camper.ts:173)` 0.7 ms, `linearRampToValueAtTime in updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:37319)` 0.6 ms |

| Road view | Station (m) | Heading offset (radians) | Texture bytes | Buffer bytes | Links |
| --- | ---: | ---: | ---: | ---: | ---: |
| Camp reveal, on foot | 1512.0 | 0.00 | 5,962,592 | 1,583,584 | 3 |
|  | -30.0 | 0.00 | 4,196,608 | 209,984 | 1 |
|  | -2260.0 | 0.00 | 761,856 | 2,074,208 | 1 |
| Parking bay, on foot | 1500.0 | 0.00 | 1,864,464 | 166,404 | 4 |
|  | -1410.0 | 0.00 | 1,482,752 | 0 | 0 |
|  | -1260.0 | 0.00 | 1,482,752 | 0 | 0 |
|  | -1250.0 | 0.00 | 1,482,752 | 0 | 0 |
| Parking bay, on foot | 1500.0 | 1.57 | 1,310,720 | 97,920 | 0 |
|  | -70.0 | 0.00 | 761,856 | 158,472 | 0 |
|  | -1830.0 | 0.00 | 761,856 | 71,220 | 0 |
|  | -2240.0 | 0.00 | 761,856 | 38,148 | 0 |
|  | -1760.0 | 0.00 | 720,896 | 69,508 | 0 |
|  | -2160.0 | 0.00 | 761,856 | 0 | 0 |
|  | -1450.0 | 0.00 | 761,856 | 0 | 0 |
|  | -1440.0 | 0.00 | 761,856 | 0 | 0 |
|  | -1430.0 | 0.00 | 761,856 | 0 | 0 |
|  | -1420.0 | 0.00 | 761,856 | 0 | 0 |
|  | -1240.0 | 0.00 | 761,856 | 0 | 0 |
|  | -1230.0 | 0.00 | 761,856 | 0 | 0 |
|  | -1220.0 | 0.00 | 761,856 | 0 | 0 |
|  | -1210.0 | 0.00 | 761,856 | 0 | 0 |
|  | -1110.0 | 0.00 | 761,856 | 0 | 0 |
|  | -1800.0 | 0.00 | 720,896 | 0 | 0 |
|  | -1710.0 | 0.00 | 720,896 | 0 | 0 |
|  | -1340.0 | 0.00 | 720,896 | 0 | 0 |
|  | -1030.0 | 0.00 | 720,896 | 0 | 0 |
|  | -190.0 | 0.00 | 720,896 | 0 | 0 |
|  | -50.0 | 0.00 | 720,896 | 0 | 0 |

## Round 2 · Manual · 29 updates

Peak preparation 14.8 ms. Peak update 33.5 ms. The frame list also covers the setup before the timed drive, which can produce a larger sample. Station peak 7,546,176 bytes and 4 links.

[Timing and positions](out/drive-round2-revised-manual.json) · [CPU samples](out/drive-round2-revised-manual.cpuprofile)

| Frame | Own ms | Road station · x, z | Preparation | Sampled functions and files |
| ---: | ---: | --- | --- | --- |
| 44441 | 33.5 | 1498.9 · 224.7, -1322.9 · on foot | — | `fromBufferAttribute (node_modules/.vite/deps/three.module-DtCOItd2.js:4959) via add (src/engine/build.ts:30)` 3.8 ms, `update (src/engine/area.ts:754)` 2.4 ms, `(garbage collector)` 1.9 ms |
| 44440 | 25.0 | 1498.9 · 224.7, -1322.9 | — | `game.update in run (tests/tester.ts:28)` 2.4 ms, `boxesOf (src/engine/chunks.ts:16)` 2.3 ms, `distanceTo (src/engine/chunks.ts:59)` 1.9 ms |
| 32284 | 20.3 | 78.6 · 64.1, -550.0 | buildings | `(garbage collector)` 16.0 ms, `throughTrees (src/areas/campground/layout.ts:93)` 1.3 ms, `(anonymous) (src/engine/knock.ts:376)` 0.5 ms |
| 19457 | 18.9 | -517.4 · -0.0, 0.4 | — | `distanceTo (src/engine/chunks.ts:59)` 4.7 ms, `boxesOf (src/engine/chunks.ts:16)` 3.4 ms, `(garbage collector)` 2.8 ms |
| 73 | 18.4 | -2265.5 · 2.6, 1748.5 | — | `(garbage collector)` 17.3 ms, `wasm-function[1786] (00bc1dde:1) via update (src/engine/physics.ts:487)` 0.4 ms, `update (src/engine/parts/screw.ts:266)` 0.3 ms |
| 44470 | 18.4 | 1498.9 · 224.7, -1322.9 · on foot | — | `(garbage collector)` 9.1 ms, `sees (src/areas/campground/forest.ts:71)` 3.4 ms, `(anonymous) (src/areas/campground/forest.ts:635)` 1.3 ms |
| 25968 | 18.3 | -517.4 · -0.0, 0.4 | — | `(program)` 12.4 ms, `distanceTo (src/engine/chunks.ts:59)` 0.5 ms, `createGain in play (src/engine/sound.ts:857)` 0.5 ms |
| 31492 | 17.7 | 5.9 · 0.5, -522.8 | — | `tintAt (src/areas/lake-road/shoreScenery.ts:74)` 7.5 ms, `(anonymous) (src/engine/parts/screw.ts:118)` 2.8 ms, `updateWorldMatrix (node_modules/.vite/deps/three.module-DtCOItd2.js:10180) via update (src/engine/physics.ts:487)` 2.3 ms |
| 21516 | 17.6 | -517.4 · -0.0, 0.4 | — | `(garbage collector)` 16.3 ms, `distanceTo (src/engine/chunks.ts:59)` 0.7 ms, `update (src/engine/messages.ts:46)` 0.3 ms |
| 32335 | 16.8 | 85.7 · 70.7, -552.5 | cottage doors | `light (src/engine/bake.ts:79)` 1.3 ms, `getX (node_modules/.vite/deps/three.module-DtCOItd2.js:13067) via track (src/engine/rooms.ts:124)` 1.1 ms, `fromArray (node_modules/.vite/deps/three.module-DtCOItd2.js:4932) via shade (src/engine/build.ts:203)` 1.0 ms |
| 44556 | 16.2 | 1498.9 · 224.7, -1322.9 · on foot | — | `(garbage collector)` 2.1 ms, `dress (src/looks.ts:78)` 1.8 ms, `Float32BufferAttribute (node_modules/.vite/deps/three.module-DtCOItd2.js:13444) via drawingGeometry (src/engine/build.ts:225)` 0.8 ms |
| 44442 | 16.1 | 1498.9 · 224.7, -1322.9 · on foot | — | `position (src/engine/parts/socket.ts:70)` 3.0 ms, `(anonymous) (src/areas/campground/camper.ts:241)` 2.4 ms, `furnish (src/areas/campground/washroom.ts:76)` 1.1 ms |
| 32353 | 14.6 | 88.2 · 73.1, -553.4 | campground lights | `b.surface.color (src/areas/campground/models/bags.ts:32)` 4.7 ms, `surface (src/engine/build.ts:156)` 1.9 ms, `shade (src/engine/build.ts:203)` 0.9 ms |
| 32334 | 14.1 | 85.6 · 70.6, -552.5 | truck | `(anonymous) (src/truck/rearMirror.ts:226)` 2.5 ms, `drawDie (src/truck/rearMirror.ts:216)` 1.3 ms, `Float32BufferAttribute (node_modules/.vite/deps/three.module-DtCOItd2.js:13444) via drawingGeometry (src/engine/build.ts:225)` 0.8 ms |
| 32349 | 12.9 | 87.6 · 72.5, -553.2 | bikes | `fetch in load (node_modules/.vite/deps/three.module-DtCOItd2.js:32300)` 1.2 ms, `addCamp (src/areas/campground/camp.ts:33)` 0.8 ms, `modelSteps (src/areas/campground/models/prepare.ts:24)` 0.5 ms |
| 32368 | 12.4 | 90.3 · 75.0, -554.2 | night lighting | `buildSteps (src/areas/campground/index.ts:47)` 1.2 ms, `blocked (src/engine/bake.ts:49)` 0.9 ms, `(anonymous) (src/objects/campGear.ts:252)` 0.8 ms |
| 44545 | 11.7 | 1498.9 · 224.7, -1322.9 · on foot | — | `addTill (src/areas/campground/till.ts:348)` 1.1 ms, `add (src/engine/build.ts:30)` 0.5 ms, `drawWindows (src/areas/campground/till.ts:280)` 0.5 ms |
| 32356 | 11.3 | 88.6 · 73.4, -553.6 | tent cot | `NOWHERE (src/engine/build.ts:10)` 3.7 ms, `cabinet (src/areas/campground/models/radio.ts:35)` 1.2 ms, `set (node_modules/.vite/deps/three.module-DtCOItd2.js:2854) via plate (src/areas/campground/models/radio.ts:13)` 0.6 ms |
| 44538 | 11.1 | 1498.9 · 224.7, -1322.9 · on foot | — | `addKeys (src/areas/campground/keys.ts:8)` 1.5 ms, `keyModel (src/areas/campground/models/keys.ts:10)` 1.0 ms, `wasm-function[1679] (00bc1dde:1) via onTouch (src/engine/physics.ts:248)` 0.9 ms |
| 31601 | 10.6 | 12.9 · 2.7, -529.3 | — | `linearRampToValueAtTime in updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:37319)` 5.4 ms, `shorePosition (src/areas/lake-road/shoreRoute.ts:185)` 4.4 ms, `linearRampToValueAtTime in updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:36580)` 0.3 ms |
| 32354 | 10.3 | 88.3 · 73.2, -553.5 | campground lights | `along (src/areas/campground/models/camper.ts:80)` 0.7 ms, `surface (src/engine/build.ts:156)` 0.7 ms, `ring (src/areas/campground/models/camper.ts:139)` 0.6 ms |
| 1953 | 10.2 | -2265.5 · 2.6, 1748.5 | — | `seamless (src/engine/sound.ts:1153)` 4.4 ms, `start (src/engine/sound.ts:1081)` 1.4 ms, `createPanner in PositionalAudio (node_modules/.vite/deps/three.module-DtCOItd2.js:37197)` 0.4 ms |
| 32340 | 10.1 | 86.4 · 71.4, -552.8 | flags | `wasm-function[587] (00bc1dde:1) via addPart (src/engine/physics.ts:190)` 2.0 ms, `blocked (src/engine/bake.ts:49)` 1.2 ms, `add (src/engine/build.ts:30)` 0.5 ms |
| 31493 | 9.9 | 5.9 · 0.5, -522.9 | — | `updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:10157) via Object3D.updateMatrixWorld (src/engine/stillness.ts:41)` 6.2 ms, `project (src/areas/lake-road/shoreRoute.ts:156)` 2.6 ms, `update (src/engine/area.ts:754)` 0.3 ms |
| 31292 | 9.7 | -7.0 · 0.0, -510.0 | — | `wasm-function[96] (00bc1dde:1) via update (src/engine/physics.ts:487)` 9.0 ms, `multiplyMatrices (node_modules/.vite/deps/three.module-DtCOItd2.js:8340) via Object3D.updateMatrixWorld (src/engine/stillness.ts:41)` 0.2 ms, `update (src/areas/lake-road/radio.ts:140)` 0.2 ms |
| 32330 | 9.7 | 85.0 · 70.1, -552.3 | truck | `pool.surface.color (src/areas/campground/parking.ts:359)` 1.7 ms, `multiplyMatrices (node_modules/.vite/deps/three.module-DtCOItd2.js:8340) via update (src/engine/physics.ts:487)` 1.4 ms, `box (src/engine/build.ts:102)` 1.2 ms |
| 31429 | 8.8 | 1.9 · 0.1, -518.9 | — | `add (node_modules/.vite/deps/three.module-DtCOItd2.js:4230) via update (src/truck/cabinStorage.ts:52)` 7.2 ms, `linearRampToValueAtTime in updateMatrixWorld (node_modules/.vite/deps/three.module-DtCOItd2.js:36580)` 0.7 ms, `interpolate_ (node_modules/.vite/deps/three.module-DtCOItd2.js:30736) via tick (src/objects/person.ts:61)` 0.2 ms |
| 32355 | 8.3 | 88.5 · 73.3, -553.5 | campground lights | `LatheGeometry (node_modules/.vite/deps/three.module-DtCOItd2.js:25739) via lathe (src/engine/build.ts:122)` 0.9 ms, `surface (src/engine/build.ts:156)` 0.7 ms, `lathe (src/engine/build.ts:122)` 0.7 ms |
| 32351 | 8.1 | 87.9 · 72.8, -553.3 | bike wheels | `(garbage collector)` 3.2 ms, `BoxGeometry (node_modules/.vite/deps/three.module-DtCOItd2.js:21683) via box (src/engine/build.ts:102)` 0.5 ms, `wheel (src/areas/campground/models/bike.ts:7)` 0.5 ms |

| Road view | Station (m) | Heading offset (radians) | Texture bytes | Buffer bytes | Links |
| --- | ---: | ---: | ---: | ---: | ---: |
| Camp reveal, on foot | 1512.0 | 0.00 | 5,962,592 | 1,583,584 | 3 |
|  | -30.0 | 0.00 | 4,196,608 | 263,552 | 1 |
| Parking bay, on foot | 1500.0 | 0.00 | 1,864,464 | 166,404 | 4 |
|  | -1410.0 | 0.00 | 1,482,752 | 53,568 | 0 |
|  | -1260.0 | 0.00 | 1,482,752 | 53,568 | 0 |
|  | -1250.0 | 0.00 | 1,482,752 | 53,568 | 0 |
| Parking bay, on foot | 1500.0 | 1.57 | 1,310,720 | 43,818 | 0 |
|  | -2260.0 | 0.00 | 761,856 | 238,848 | 0 |
|  | -70.0 | 0.00 | 761,856 | 212,040 | 0 |
|  | -1830.0 | 0.00 | 761,856 | 124,788 | 0 |
|  | -2240.0 | 0.00 | 761,856 | 91,716 | 0 |
|  | -1760.0 | 0.00 | 720,896 | 123,076 | 0 |
|  | -2160.0 | 0.00 | 761,856 | 53,568 | 0 |
|  | -1450.0 | 0.00 | 761,856 | 53,568 | 0 |
|  | -1440.0 | 0.00 | 761,856 | 53,568 | 0 |
|  | -1430.0 | 0.00 | 761,856 | 53,568 | 0 |
|  | -1420.0 | 0.00 | 761,856 | 53,568 | 0 |
|  | -1240.0 | 0.00 | 761,856 | 53,568 | 0 |
|  | -1230.0 | 0.00 | 761,856 | 53,568 | 0 |
|  | -1220.0 | 0.00 | 761,856 | 53,568 | 0 |
|  | -1210.0 | 0.00 | 761,856 | 53,568 | 0 |
|  | -1110.0 | 0.00 | 761,856 | 53,568 | 0 |
|  | -1800.0 | 0.00 | 720,896 | 53,568 | 0 |
|  | -1710.0 | 0.00 | 720,896 | 53,568 | 0 |
|  | -1340.0 | 0.00 | 720,896 | 53,568 | 0 |
|  | -1030.0 | 0.00 | 720,896 | 53,568 | 0 |
|  | -190.0 | 0.00 | 720,896 | 53,568 | 0 |
|  | -50.0 | 0.00 | 720,896 | 53,568 | 0 |

## Five replays of the captured preparation work

The replays started a fresh road page, stopped the animation loop, started campground preparation using the recorded 79.65 m station, and advanced the generator to each captured range. The timings cover the preparation steps inside the update. The rest of the update and the original heap state were outside the replay.

| Generator range | Before (ms) | After baking bin lid stops (ms) |
| --- | --- | --- |
| 1210–1211, buildings | 0.3 / 0.3 / 0.2 / 0.5 / 0.5 | 0.2 / 0.4 / 0.4 / 3.7 / 0.8 |
| 2939–2945, cottage through washroom doors | 21.6 / 26.3 / 29.3 / 31.8 / 28.9 | 4.6 / 2.6 / 7.9 / 12.7 / 4.4 |

The second range includes the office porch bin lid collision search, sampled in `swingLimit` in `src/engine/parts/swing.ts`. Its output comes from a build-time file after the change. The preparation replay cannot reproduce the garbage collection or host scheduling of the complete drive frame. No remaining update has been classified as machine-only.

The 109.37 m replay pinned the sign and campsite work to steps 2986–2990 and the cot to step 3016–3017. Theo’s sign and the locker instructions now use build-time textures, and the cot blanket geometry is prepared in the existing campground worker. The shoreline distance loop computes one square root after finding the closest edge. This loop appeared in the first on-foot update in both modes.

| Generator range | Before (ms) | After moving work out of the update (ms) |
| --- | --- | --- |
| 2986–2990, flags through bikes | 17.7 / 13.2 / 16.1 / 14.2 / 13.3 | 9 / 9.5 / 10.1 / 9.6 / 9.8 |
| 3016–3017, tent cot | 14.6 / 13 / 25 / 12.8 / 13.7 | 8.4 / 7.7 / 5.1 / 8.1 / 4.3 |

The largest repeatable construction samples guided slicing of door, tent, washroom, and bike work. Both drives finished preparation before the handoff with the lake-shore lead time. The final captures still show garbage collection during building preparation and bounds and clearance calculations on the road and near the handoff. Both captures reached 524,288 bytes submitted and one link in a live update. Diagnostic station renders still spike on newly visible textures, mesh buffers, and shader variants. Dynamic truck display updates still draw in its worker and upload a whole display texture. Quest 3 pacing remains unmeasured.

The parking comparison uses the reference angle. The outline and rails stay aligned, and the final pass dims and narrows the vertical joints. The final timber is slightly darker than in the reference.

# Campground night rendering

Counts are per-eye averages from a stereo WebXR frame in Chromium with the Quest emulator. The original checkout (`1aa9336`) and the optimized working copy used the same pose list and probe. Run `node tests/.perf-probe.mjs` from `web/` to reproduce the current counts. The coordinates below are the arguments to the player placement routine. Quest 3 frame rate and battery use require hardware measurements.

| View | X | Y | Z | Heading | Original draws | Current draws | Original triangles | Current triangles | Meets both limits |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| Office 1 | 22.60 | 0.35 | -3.20 | 107° | 134 | 105 | 121,279 | 79,660 | No |
| Office 2 | 23.43 | 0.35 | -0.50 | 62° | 142 | 111 | 133,406 | 83,479 | No |
| Office 3 | 25.30 | 0.35 | -4.03 | 242° | 74 | 59 | 85,467 | 45,142 | Yes |
| Office 4 | 19.90 | 0.35 | -2.37 | 62° | 117 | 92 | 121,539 | 72,711 | No |
| Office 5 | 21.77 | 0.35 | -5.90 | 242° | 92 | 84 | 109,237 | 74,748 | No |
| Office 6 | 25.16 | 0.35 | -1.84 | 62° | 149 | 120 | 136,109 | 89,025 | No |
| Office 7 | 21.19 | 0.35 | -0.55 | 152° | 99 | 73 | 115,134 | 74,482 | No |
| Office 8 | 24.01 | 0.35 | -5.85 | -28° | 117 | 100 | 169,217 | 101,652 | No |
| Office 9 | 19.95 | 0.35 | -4.61 | -118° | 119 | 108 | 117,110 | 83,365 | No |
| Office 10 | 18.54 | 0.35 | -1.96 | 210° | 94 | 79 | 109,160 | 78,741 | No |
| Dock | 19.90 | 0.50 | 32.00 | 180° | 60 | 56 | 63,380 | 41,138 | Yes |
| Dock | 19.90 | 0.50 | 32.00 | 0° | 149 | 131 | 172,646 | 127,147 | No |
| Dock | 19.90 | 0.50 | 32.00 | 25° | 159 | 142 | 181,433 | 141,953 | No |
| Dock | 19.90 | 0.50 | 32.00 | -25° | 130 | 113 | 155,230 | 118,771 | No |

The office limit is 70 draws and 70,000 triangles. The dock limit is 110 draws and 120,000 triangles. Heading 180° faces the lake. The other dock views face inland.

The [image comparison](out/perf-comparison.png) shows matching angles in the original and optimized builds. The office counter, ceiling, wood walls, and window edges look consistent across the pair. Tree foliage and the inland ground lighting vary slightly. The lake-facing silhouette and moon reflection look consistent.

The office counter, door and window frames defined the indoor checks. The dock checks compared the lamp halo, path edges, tree silhouettes and shoreline. The forest fade uses cutouts rendered from the existing trees. The back of the cutouts uses the same image.

The [first review](out/perf-pass-one.png) checked the office lining around the counter and windows. The [second review](out/perf-pass-two.png) added the dock and showed that the reference and current dock headings differed. The final comparison matches both headings and shows the inland lamp, treeline and path next to the original. The stereo check also found a few mismatched pixels through building seams. Those rooms now keep their full exterior view, and all frozen stereo pairs match with culling enabled and disabled.

Sampled 9×9 pixel patches match in the original and current captures. The office ceiling is `#856d4f`, the counter is `#5e3413`, the grass facing inland is `#3c421a`, and the lake surface is `#081323`.

## Round three

`node tests/campground-perf.mjs final` samples the same ten office poses and four dock headings. These per-eye counts use the immediate pre-change checkout as the baseline. Both runs load the same current shelf stock and use the same stereo emulator and pose list.

| View | Before draws | After draws | Before triangles | After triangles |
|---|---:|---:|---:|---:|
| Office 1 | 106 | 101 | 87,681 | 86,370 |
| Office 2 | 116 | 109 | 94,867 | 93,913 |
| Office 3 | 55 | 50 | 51,226 | 50,222 |
| Office 4 | 97 | 92 | 86,801 | 86,000 |
| Office 5 | 80 | 74 | 81,459 | 79,568 |
| Office 6 | 125 | 120 | 99,541 | 97,916 |
| Office 7 | 72 | 67 | 76,348 | 75,620 |
| Office 8 | 99 | 96 | 105,099 | 104,121 |
| Office 9 | 104 | 98 | 88,531 | 86,973 |
| Office 10 | 76 | 68 | 79,640 | 78,557 |
| Dock 180° | 61 | 59 | 49,467 | 49,437 |
| Dock 0° | 131 | 124 | 128,077 | 126,622 |
| Dock 25° | 150 | 140 | 154,184 | 151,372 |
| Dock −25° | 112 | 107 | 119,303 | 117,973 |

One office pose and two dock headings meet both limits. The closed-door jamb portals preserve the view through narrow gaps and can admit other objects near those sightlines. The pickup sheet contributes about 35,000 triangles per eye from the dock at 25°. The tree cutouts still transition at 23–25 m and 58–60 m. Tent distance models and cards, and any new area 1 or 2 optimization, are outstanding.

The [matched picture pairs](out/camp3-comparison.jpg) compare the lobby, view from behind the counter, dock, and front window. The reference office has a green panel counter, amber logs with rounded courses, pale plank ceiling seams and beams, off-white door and window reveals, and a warm halo. Sampled reference pixels include ceiling `#8f7656`, counter wood `#894d1e`, dock path `#615443`, and tree `#050a02`. The cropped angles leave hidden surfaces at their authored colors and shapes. The [first pass](out/camp3-review-first.jpg) checked the window reveals and counter after the lighting change. The second pass kept shell trim in the full view frustum and checked the lamp, counter, back-door glass, dock path, and treeline again from the same headings. The four pairs show slight foliage and lighting differences. The stereo pixel test separately checks culling on and off for the same revision.

### Office cost probe

`node tests/campground-cost.mjs current` takes five synchronized frames per condition at 2064 × 2208, from office pose 6. Each change is applied to the same scene independently and restored before the next condition. The readback includes the full submission and a GPU sync. Chromium used SwiftShader, with no disjoint timer query. These wall-clock measurements describe the software renderer. They do not establish Quest 3 performance or battery life.

| Condition | Before (ms/frame) | After (ms/frame) |
|---|---:|---:|
| Full image, first run | 1,963 | 863 |
| Draw sorting off | 4,114 | 2,790 |
| Without transparent draws | 1,978 | 864 |
| Without halos | 1,659 | 1,285 |
| Without office glass | 1,575 | 1,311 |
| Without mirrors | 1,541 | 1,342 |
| Without fragment lamp textures | 1,478 | 1,208 |
| Without live glow loop | 2,101 | 1,108 |
| Without diffuse texture reads | 1,463 | 726 |
| Without gloss | 1,493 | 1,123 |
| 85% linear resolution | 1,183 | 933 |
| Full image, repeat | 1,586 | 1,487 |
| CPU step | 1.619 | 4.208 |
| CPU step without physics | 0.451 | 1.588 |
| CPU step without area updaters | 0.513 | 2.181 |
| Physics step, forced awake stock | 0.883 | 3.033 |
| Physics step, forced asleep stock | 0.517 | 1.167 |
| Shadows off | Already off | Already off |
| Lining bump off | No bump map | No bump map |
| Fixed foveation off | Requires headset | Requires headset |

The probe records 0/26 shelf bodies awake before and 0/26 after, and 275 area updaters. The stock settles into natural sleep during normal play. An 85% linear scale draws roughly 72% as many pixels. Quest XR uses scale 1 and foveation 0.6 by default, or scale 0.85 and foveation 1 in battery saver. The mono probe varies resolution only.

| Submitted opaque layers per pixel | Before | After |
|---|---:|---:|
| Mean layers | 5.31 | 5.23 |
| Pixels with at least two layers (%) | 99.28 | 99.28 |
| Peak layers | 42 | 42 |

The layer pass ignores depth and alpha rejection, so it counts candidate opaque fragments rather than fragment shader invocations. The office lining now samples the two fixed light maps per vertex, writes opaque depth early, and limits live illumination to two contributing terms including the flashlight. Its diffuse atlas lookup remains. The halo and glass remain visible.

Browser tests ran alongside the probe. The full render medians ranged from 1,586 to 1,963 ms before and 863 to 1,487 ms after. That drift prevents attributing the smaller differences or confirming a one-third reduction from the ablation runs. Sorting had the largest repeatable effect. Removing diffuse reads cut both initial medians, and removing the baseline fragment lamp reads cost less than either baseline full render. The ablations overlap and their timings cannot be added. Quest 3 frame rate, foveation cost and battery use remain unmeasured.

A separate full-render check ran after the tests, at the same resolution and pose. Fifteen synchronized frames per revision gave median times of 1,448.0 ms on the baseline, 826.6 ms on round three, and 1,454.6 ms when the baseline was repeated. Round three used 43% less time in this software-rendered view. The `--frame-only` option reproduces this check. [First baseline](out/isolated-before.json), [round three](out/isolated-final.json), [repeated baseline](out/isolated-before-repeat.json).

Raw outputs are [baseline timings](out/cost-settled-before.json), [round-three timings](out/cost-settled-after.json), [baseline stereo counts](out/perf-before.json), and [round-three stereo counts](out/perf-final.json).

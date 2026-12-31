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

## Lake-road arrival

`node tests/driving.mjs --pictures` drives from the shack to the campground, then parks and exits through the driver's door. A desktop Chromium run measured wall-clock time inside `game.update`, excluding the test's render and screenshot samples.

| Drive mode | Peak update (ms) | Updates over 8 ms | Peak campground build slice (ms) |
|---|---:|---:|---:|
| AUTO | 146.2 | 33 | 61.5 |
| Manual | 100.6 | 32 | 99.0 |

The stereo road check peaked at 308 draws and 374,738 triangles, above the limits of 250 draws and 220,000 triangles. The renderer reported up to 596 geometries and 71 textures. The timings cover the browser's CPU updates. Measuring full frame times and memory use on Quest 3 requires access to the headset.

## Round five

The new approach uses an 82 m first bend in a rock cut, a 120 m straight, and a 48 m second bend. The road closes behind the last axle at the first bend. The full campground is prepared off-scene and takes over when the player exits the truck or arrives on foot. The arm at the camp gate stays down while preparation finishes. The parking bay and the office path follow the east-side entry on Brian’s map.

[Reference comparison](out/round5-comparison.jpg) · [Five-view arrival sheet](out/round5-arrival.jpg)

The reference shows a pale lane along the east treeline, small building footprints, amber windows and low rails. The map does not show the approach outside the grounds. The bends, rock cut and wood screen use the existing road and camp materials. The first review found the open lane exposed the parking scene, the gate was too dark and the office sign distracted from the reveal. The follow-up checked the added wood screen, overhead gate light, denser fir silhouettes and offset sign at driver and walking height.

Run `node tests/driving.mjs --pictures` from `web/` to check both modes and capture the frames. Use `node tests/driving.mjs --manual-only` to repeat the manual drive on its own. These desktop Chromium runs used SwiftShader with the other project jobs stopped. As in Round 3, AUTO starts at the repaired shack and the manual run starts in the lake-road area at the same location. Both eyes were rendered at each heading. Draws and triangles are the maximum combined count across four headings spaced 90° apart. The test synchronizes the renderer between stations and times only `game.update`. Each row gives the longest update since the last sample. The 8 ms whole-drive and 4 ms preparation limits are wall-clock budgets. Quest 3 hardware timing remains unmeasured.

| Mode | Whole-drive peak update | Updates above 8 ms | Peak prep slice | Peak stereo draws | Peak stereo triangles | Straight draws | Straight triangles |
|---|---:|---:|---:|---:|---:|---:|---:|
| AUTO | 162.3 ms | 35 | 122.2 ms | 230 | 208,096 | 88 | 52,988 |
| Manual | 186.2 ms | 33 | 53.7 ms | 240 | 208,084 | 86 | 54,908 |

Whole-drive limits are 8 ms, 250 stereo draws and 220,000 stereo triangles. The straight must stay below 90 stereo draws and 60,000 stereo triangles. Both runs met all render limits and exceeded both timing limits. Workers prepare the terrain and truck geometry and decode campground images. The main thread adds geometry and colliders incrementally, uploads textures one at a time, and precompiles shaders. The slowest preparation phase in each run is listed below.

| Mode | Highest update station | Slowest preparation phase | Camp reveal draws | Camp reveal triangles |
|---|---:|---|---:|---:|
| AUTO | -2,260 m (162.3 ms) | buildings (122.1 ms) | 218 | 208,096 |
| Manual | 1,500 m (186.2 ms) | buildings (53.7 ms) | 218 | 208,084 |

[Raw AUTO results](out/round5-auto.json) · [Raw manual results](out/round5-manual.json)

### Samples at 10 m intervals

Stations are relative to the lookout fork at 0 m. The final two rows sample the bay and the walking reveal.

| Station (m) | View | AUTO update (ms) | AUTO draws | AUTO triangles | Manual update (ms) | Manual draws | Manual triangles |
|---:|---|---:|---:|---:|---:|---:|---:|
| -2,260 | Road | 162.3 | 230 | 185,922 | 19.6 | 203 | 158,292 |
| -2,250 | Road | 2.7 | 218 | 191,118 | 3.4 | 240 | 200,274 |
| -2,240 | Road | 2.8 | 118 | 146,650 | 3.5 | 114 | 147,118 |
| -2,230 | Road | 2.1 | 122 | 155,622 | 1.6 | 122 | 156,114 |
| -2,220 | Road | 1.5 | 128 | 156,062 | 1.5 | 126 | 156,530 |
| -2,210 | Road | 1.4 | 134 | 158,698 | 1.5 | 134 | 159,198 |
| -2,200 | Road | 1.7 | 90 | 100,570 | 1.5 | 92 | 101,038 |
| -2,190 | Road | 1.2 | 94 | 101,274 | 3.2 | 92 | 101,742 |
| -2,180 | Road | 2.8 | 94 | 103,730 | 1.5 | 94 | 104,198 |
| -2,170 | Road | 3.4 | 98 | 103,730 | 1.3 | 94 | 104,198 |
| -2,160 | Road | 1.3 | 98 | 106,190 | 1.3 | 94 | 106,658 |
| -2,150 | Road | 1.1 | 98 | 106,190 | 1.4 | 94 | 106,658 |
| -2,140 | Road | 1.2 | 96 | 106,190 | 1.2 | 96 | 106,658 |
| -2,130 | Road | 1.4 | 100 | 106,194 | 1.6 | 102 | 106,662 |
| -2,120 | Road | 1.3 | 100 | 106,194 | 3.4 | 102 | 106,662 |
| -2,110 | Road | 2.7 | 102 | 108,666 | 1.2 | 104 | 109,134 |
| -2,100 | Road | 1.2 | 102 | 106,210 | 1.3 | 104 | 106,678 |
| -2,090 | Road | 1.4 | 106 | 109,890 | 1.3 | 108 | 110,358 |
| -2,080 | Road | 1.3 | 102 | 107,430 | 1.3 | 104 | 107,898 |
| -2,070 | Road | 1.3 | 102 | 107,430 | 1.9 | 104 | 107,898 |
| -2,060 | Road | 0.9 | 102 | 107,394 | 1.4 | 104 | 107,862 |
| -2,050 | Road | 1.3 | 110 | 107,394 | 3.2 | 112 | 107,862 |
| -2,040 | Road | 2.2 | 114 | 110,150 | 1.1 | 116 | 110,618 |
| -2,030 | Road | 1.6 | 114 | 107,678 | 1.2 | 116 | 108,146 |
| -2,020 | Road | 1.2 | 124 | 107,678 | 1.2 | 126 | 108,146 |
| -2,010 | Road | 1.1 | 120 | 107,734 | 1.3 | 122 | 108,202 |
| -2,000 | Road | 1.0 | 128 | 105,530 | 1.3 | 130 | 108,202 |
| -1,990 | Road | 1.1 | 128 | 86,346 | 1.3 | 130 | 89,018 |
| -1,980 | Road | 0.8 | 136 | 89,590 | 1.1 | 138 | 92,262 |
| -1,970 | Road | 0.8 | 138 | 92,046 | 2.5 | 140 | 94,718 |
| -1,960 | Road | 3.0 | 136 | 89,622 | 1.3 | 138 | 92,294 |
| -1,950 | Road | 0.9 | 148 | 93,558 | 1.2 | 150 | 96,230 |
| -1,940 | Road | 1.0 | 148 | 93,530 | 1.3 | 150 | 96,202 |
| -1,930 | Road | 0.9 | 156 | 96,790 | 1.7 | 158 | 99,462 |
| -1,920 | Road | 1.4 | 156 | 96,794 | 1.5 | 158 | 99,466 |
| -1,910 | Road | 1.2 | 156 | 96,794 | 1.3 | 158 | 99,466 |
| -1,900 | Road | 1.4 | 156 | 96,622 | 1.0 | 158 | 99,294 |
| -1,890 | Road | 1.2 | 154 | 94,166 | 2.5 | 156 | 96,838 |
| -1,880 | Road | 1.2 | 152 | 93,846 | 1.0 | 154 | 96,518 |
| -1,870 | Road | 1.1 | 150 | 102,686 | 3.4 | 152 | 105,358 |
| -1,860 | Road | 0.9 | 140 | 77,274 | 1.2 | 142 | 79,946 |
| -1,850 | Road | 1.0 | 150 | 80,586 | 1.4 | 152 | 83,258 |
| -1,840 | Road | 1.0 | 148 | 89,522 | 3.0 | 150 | 92,194 |
| -1,830 | Road | 4.9 | 156 | 92,714 | 5.0 | 158 | 95,386 |
| -1,820 | Road | 1.3 | 150 | 101,638 | 1.1 | 152 | 104,310 |
| -1,810 | Road | 2.3 | 158 | 104,910 | 1.2 | 160 | 107,582 |
| -1,800 | Road | 1.1 | 144 | 85,336 | 1.2 | 146 | 87,256 |
| -1,790 | Road | 1.2 | 140 | 92,222 | 1.4 | 142 | 94,894 |
| -1,780 | Road | 1.2 | 138 | 80,418 | 1.2 | 140 | 83,090 |
| -1,770 | Road | 2.1 | 136 | 91,774 | 1.2 | 138 | 94,446 |
| -1,760 | Road | 1.2 | 148 | 90,086 | 1.4 | 150 | 92,758 |
| -1,750 | Road | 1.6 | 146 | 108,534 | 2.2 | 148 | 111,206 |
| -1,740 | Road | 1.0 | 146 | 108,534 | 2.4 | 148 | 111,206 |
| -1,730 | Road | 3.4 | 148 | 97,310 | 1.5 | 150 | 99,982 |
| -1,720 | Road | 0.9 | 146 | 108,474 | 1.3 | 148 | 111,146 |
| -1,710 | Road | 0.8 | 154 | 106,450 | 1.3 | 156 | 109,122 |
| -1,700 | Road | 1.2 | 146 | 108,298 | 1.1 | 148 | 110,970 |
| -1,690 | Road | 0.9 | 150 | 110,786 | 1.3 | 152 | 113,458 |
| -1,680 | Road | 7.4 | 142 | 96,462 | 1.4 | 144 | 99,134 |
| -1,670 | Road | 1.0 | 148 | 107,918 | 1.3 | 150 | 110,590 |
| -1,660 | Road | 1.1 | 146 | 96,706 | 2.9 | 148 | 99,378 |
| -1,650 | Road | 0.8 | 146 | 106,822 | 1.3 | 148 | 109,494 |
| -1,640 | Road | 3.0 | 144 | 110,066 | 1.0 | 146 | 112,738 |
| -1,630 | Road | 1.2 | 132 | 104,882 | 1.2 | 134 | 107,554 |
| -1,620 | Road | 1.2 | 132 | 104,882 | 1.3 | 134 | 107,554 |
| -1,610 | Road | 1.7 | 140 | 96,006 | 1.4 | 142 | 98,678 |
| -1,600 | Road | 1.1 | 138 | 112,350 | 1.4 | 140 | 115,022 |
| -1,590 | Road | 1.3 | 144 | 116,290 | 1.4 | 146 | 118,962 |
| -1,580 | Road | 1.3 | 140 | 110,202 | 2.9 | 142 | 112,874 |
| -1,570 | Road | 0.9 | 146 | 111,838 | 1.2 | 146 | 114,510 |
| -1,560 | Road | 2.4 | 138 | 101,018 | 1.2 | 138 | 103,690 |
| -1,550 | Road | 1.1 | 138 | 112,050 | 1.2 | 138 | 114,722 |
| -1,540 | Road | 1.4 | 142 | 107,378 | 1.5 | 142 | 110,050 |
| -1,530 | Road | 0.9 | 140 | 103,826 | 1.2 | 140 | 106,498 |
| -1,520 | Road | 1.0 | 148 | 97,330 | 0.7 | 148 | 100,002 |
| -1,510 | Road | 0.8 | 134 | 94,694 | 0.9 | 134 | 97,366 |
| -1,500 | Road | 0.9 | 130 | 97,462 | 3.1 | 130 | 100,134 |
| -1,490 | Road | 1.5 | 130 | 77,634 | 1.3 | 130 | 79,874 |
| -1,480 | Road | 3.0 | 128 | 88,990 | 1.1 | 128 | 91,230 |
| -1,470 | Road | 1.7 | 134 | 86,690 | 1.3 | 134 | 88,930 |
| -1,460 | Road | 0.8 | 128 | 88,478 | 1.3 | 128 | 90,718 |
| -1,450 | Road | 1.8 | 136 | 91,570 | 1.4 | 136 | 93,810 |
| -1,440 | Road | 1.4 | 128 | 77,014 | 1.5 | 128 | 79,254 |
| -1,430 | Road | 1.4 | 128 | 88,418 | 1.6 | 128 | 90,658 |
| -1,420 | Road | 1.2 | 132 | 85,038 | 1.7 | 132 | 87,278 |
| -1,410 | Road | 1.2 | 130 | 88,246 | 2.9 | 130 | 90,486 |
| -1,400 | Road | 1.2 | 138 | 91,390 | 1.4 | 138 | 93,630 |
| -1,390 | Road | 2.4 | 130 | 88,526 | 1.1 | 130 | 90,766 |
| -1,380 | Road | 0.9 | 128 | 88,522 | 1.6 | 128 | 90,762 |
| -1,370 | Road | 1.2 | 128 | 77,310 | 1.0 | 128 | 79,550 |
| -1,360 | Road | 1.0 | 126 | 88,130 | 0.9 | 126 | 90,370 |
| -1,350 | Road | 1.0 | 132 | 86,094 | 1.0 | 132 | 88,334 |
| -1,340 | Road | 3.2 | 126 | 88,046 | 3.3 | 128 | 90,286 |
| -1,330 | Road | 1.0 | 134 | 91,326 | 1.3 | 134 | 93,566 |
| -1,320 | Road | 1.1 | 126 | 76,594 | 3.3 | 126 | 78,834 |
| -1,310 | Road | 1.8 | 126 | 87,338 | 1.1 | 126 | 89,578 |
| -1,300 | Road | 2.4 | 128 | 80,154 | 1.0 | 128 | 82,826 |
| -1,290 | Road | 0.7 | 126 | 87,674 | 1.2 | 126 | 89,914 |
| -1,280 | Road | 0.9 | 134 | 85,826 | 0.9 | 134 | 88,066 |
| -1,270 | Road | 1.4 | 134 | 89,186 | 0.8 | 134 | 91,426 |
| -1,260 | Road | 2.2 | 134 | 89,186 | 1.6 | 134 | 91,426 |
| -1,250 | Road | 1.3 | 138 | 78,814 | 3.7 | 138 | 81,054 |
| -1,240 | Road | 1.5 | 136 | 90,066 | 4.5 | 136 | 92,306 |
| -1,230 | Road | 1.6 | 140 | 88,094 | 1.6 | 140 | 90,334 |
| -1,220 | Road | 2.7 | 134 | 90,094 | 1.5 | 134 | 92,334 |
| -1,210 | Road | 1.7 | 142 | 93,258 | 1.4 | 142 | 95,498 |
| -1,200 | Road | 1.0 | 134 | 78,706 | 1.1 | 134 | 80,946 |
| -1,190 | Road | 0.9 | 134 | 90,302 | 1.6 | 134 | 92,542 |
| -1,180 | Road | 1.1 | 140 | 79,622 | 1.4 | 140 | 82,246 |
| -1,170 | Road | 0.8 | 138 | 90,446 | 1.5 | 138 | 92,686 |
| -1,160 | Road | 1.1 | 146 | 93,538 | 2.1 | 146 | 95,778 |
| -1,150 | Road | 1.3 | 138 | 90,386 | 1.1 | 138 | 92,626 |
| -1,140 | Road | 0.9 | 138 | 90,386 | 1.4 | 138 | 92,626 |
| -1,130 | Road | 2.2 | 140 | 79,002 | 1.0 | 140 | 81,242 |
| -1,120 | Road | 1.5 | 138 | 90,210 | 1.5 | 138 | 92,450 |
| -1,110 | Road | 1.0 | 142 | 80,622 | 1.2 | 142 | 82,862 |
| -1,100 | Road | 0.7 | 138 | 90,490 | 1.2 | 138 | 92,730 |
| -1,090 | Road | 0.8 | 144 | 93,750 | 1.1 | 144 | 95,990 |
| -1,080 | Road | 1.1 | 134 | 79,034 | 1.8 | 134 | 81,274 |
| -1,070 | Road | 0.9 | 134 | 90,094 | 3.0 | 134 | 92,334 |
| -1,060 | Road | 0.6 | 136 | 80,062 | 1.3 | 136 | 82,734 |
| -1,050 | Road | 0.8 | 134 | 90,010 | 2.5 | 134 | 92,250 |
| -1,040 | Road | 2.3 | 142 | 93,290 | 3.8 | 142 | 95,530 |
| -1,030 | Road | 1.0 | 136 | 89,306 | 1.4 | 136 | 91,546 |
| -1,020 | Road | 1.3 | 138 | 89,910 | 1.9 | 138 | 92,150 |
| -1,010 | Road | 0.9 | 134 | 77,874 | 1.3 | 134 | 80,114 |
| -1,000 | Road | 0.9 | 132 | 88,934 | 0.8 | 132 | 91,174 |
| -990 | Road | 0.9 | 140 | 87,086 | 1.0 | 140 | 89,326 |
| -980 | Road | 1.1 | 140 | 90,286 | 2.2 | 140 | 92,526 |
| -970 | Road | 1.1 | 150 | 93,510 | 1.0 | 150 | 95,750 |
| -960 | Road | 2.6 | 142 | 79,674 | 2.0 | 142 | 81,914 |
| -950 | Road | 1.1 | 142 | 91,166 | 1.2 | 142 | 93,406 |
| -940 | Road | 1.6 | 144 | 80,154 | 1.4 | 144 | 82,826 |
| -930 | Road | 1.5 | 142 | 91,198 | 1.6 | 142 | 93,438 |
| -920 | Road | 1.1 | 144 | 88,706 | 1.4 | 144 | 90,946 |
| -910 | Road | 0.9 | 138 | 90,750 | 1.0 | 138 | 92,990 |
| -900 | Road | 0.9 | 138 | 90,750 | 2.5 | 138 | 92,990 |
| -890 | Road | 1.0 | 140 | 79,414 | 2.2 | 140 | 81,654 |
| -880 | Road | 1.3 | 138 | 90,238 | 1.3 | 138 | 92,478 |
| -870 | Road | 2.1 | 144 | 88,050 | 1.1 | 144 | 90,290 |
| -860 | Road | 1.6 | 138 | 90,178 | 2.0 | 138 | 92,418 |
| -850 | Road | 0.9 | 150 | 97,634 | 1.3 | 150 | 99,874 |
| -840 | Road | 0.9 | 142 | 82,758 | 1.1 | 142 | 84,998 |
| -830 | Road | 1.3 | 142 | 94,206 | 0.9 | 142 | 96,446 |
| -820 | Road | 1.3 | 144 | 83,266 | 0.9 | 144 | 85,506 |
| -810 | Road | 1.1 | 142 | 94,486 | 3.0 | 142 | 96,726 |
| -800 | Road | 1.4 | 150 | 102,738 | 0.8 | 150 | 104,978 |
| -790 | Road | 1.2 | 142 | 99,086 | 0.9 | 142 | 101,326 |
| -780 | Road | 2.2 | 142 | 99,086 | 1.2 | 142 | 101,326 |
| -770 | Road | 1.4 | 144 | 87,902 | 1.4 | 144 | 90,142 |
| -760 | Road | 1.2 | 184 | 164,042 | 1.1 | 184 | 166,282 |
| -750 | Road | 1.8 | 186 | 162,770 | 1.2 | 186 | 165,010 |
| -740 | Road | 1.4 | 184 | 173,030 | 1.2 | 184 | 175,270 |
| -730 | Road | 1.4 | 184 | 173,030 | 1.3 | 184 | 175,270 |
| -720 | Road | 2.1 | 170 | 157,654 | 2.7 | 170 | 159,894 |
| -710 | Road | 1.7 | 176 | 178,062 | 1.2 | 176 | 180,302 |
| -700 | Road | 3.1 | 170 | 163,782 | 1.3 | 170 | 166,022 |
| -690 | Road | 1.4 | 172 | 178,386 | 1.2 | 172 | 180,626 |
| -680 | Road | 1.4 | 172 | 178,386 | 1.2 | 172 | 180,626 |
| -670 | Road | 4.9 | 168 | 181,738 | 1.3 | 168 | 183,978 |
| -660 | Road | 1.2 | 168 | 181,738 | 1.3 | 168 | 183,978 |
| -650 | Road | 1.3 | 162 | 167,426 | 1.0 | 162 | 169,666 |
| -640 | Road | 1.2 | 168 | 186,346 | 2.5 | 168 | 188,586 |
| -630 | Road | 1.5 | 168 | 173,946 | 1.5 | 168 | 176,186 |
| -620 | Road | 1.3 | 168 | 181,446 | 1.4 | 168 | 183,686 |
| -610 | Road | 2.5 | 168 | 181,446 | 1.5 | 168 | 183,686 |
| -600 | Road | 1.4 | 160 | 166,690 | 1.2 | 160 | 168,930 |
| -590 | Road | 1.0 | 162 | 174,250 | 1.2 | 162 | 176,490 |
| -580 | Road | 0.9 | 158 | 167,618 | 1.0 | 158 | 169,858 |
| -570 | Road | 1.2 | 156 | 159,702 | 0.9 | 156 | 161,942 |
| -560 | Road | 1.4 | 162 | 160,762 | 2.7 | 162 | 163,002 |
| -550 | Road | 4.6 | 160 | 155,906 | 3.9 | 160 | 158,146 |
| -540 | Road | 3.3 | 160 | 155,890 | 3.4 | 160 | 158,130 |
| -530 | Road | 2.4 | 166 | 148,146 | 3.9 | 166 | 150,386 |
| -520 | Road | 2.5 | 166 | 148,142 | 2.8 | 166 | 150,382 |
| -510 | Road | 9.8 | 168 | 144,166 | 19.1 | 168 | 146,418 |
| -500 | Road | 2.9 | 150 | 130,142 | 2.7 | 150 | 132,390 |
| -490 | Road | 3.5 | 154 | 132,054 | 1.6 | 152 | 133,754 |
| -480 | Road | 1.3 | 156 | 141,922 | 1.4 | 158 | 144,594 |
| -470 | Road | 1.7 | 148 | 138,778 | 1.1 | 150 | 141,450 |
| -460 | Road | 1.1 | 156 | 146,718 | 3.7 | 156 | 149,390 |
| -450 | Road | 1.6 | 152 | 146,158 | 1.4 | 152 | 148,830 |
| -440 | Road | 1.0 | 156 | 146,158 | 3.7 | 156 | 148,830 |
| -430 | Road | 2.6 | 160 | 151,658 | 3.1 | 160 | 154,330 |
| -420 | Road | 1.1 | 156 | 150,478 | 1.5 | 156 | 153,150 |
| -410 | Road | 1.3 | 166 | 150,714 | 1.5 | 166 | 153,386 |
| -400 | Road | 1.1 | 160 | 165,026 | 1.4 | 160 | 165,498 |
| -390 | Road | 1.2 | 160 | 157,998 | 1.5 | 160 | 158,470 |
| -380 | Road | 1.3 | 152 | 165,350 | 2.5 | 152 | 168,022 |
| -370 | Road | 1.1 | 158 | 171,518 | 1.0 | 158 | 174,190 |
| -360 | Road | 2.6 | 152 | 162,950 | 1.4 | 154 | 165,622 |
| -350 | Road | 1.2 | 158 | 177,466 | 1.2 | 160 | 180,138 |
| -340 | Road | 1.2 | 154 | 171,062 | 1.2 | 156 | 173,734 |
| -330 | Road | 1.7 | 162 | 174,318 | 1.2 | 164 | 176,990 |
| -320 | Road | 1.1 | 162 | 174,318 | 1.3 | 164 | 176,990 |
| -310 | Road | 1.6 | 168 | 169,216 | 1.2 | 170 | 171,888 |
| -300 | Road | 1.7 | 170 | 174,496 | 1.4 | 172 | 177,168 |
| -290 | Road | 2.1 | 168 | 157,548 | 1.4 | 170 | 160,220 |
| -280 | Road | 4.1 | 170 | 168,032 | 2.2 | 172 | 170,704 |
| -270 | Road | 1.1 | 166 | 158,688 | 0.9 | 168 | 161,360 |
| -260 | Road | 1.2 | 174 | 156,648 | 1.0 | 176 | 159,320 |
| -250 | Road | 1.3 | 174 | 159,888 | 0.9 | 176 | 162,560 |
| -240 | Road | 4.0 | 166 | 137,036 | 0.9 | 168 | 139,708 |
| -230 | Road | 4.2 | 168 | 144,924 | 1.2 | 168 | 147,596 |
| -220 | Road | 1.1 | 168 | 89,636 | 2.2 | 168 | 92,308 |
| -210 | Road | 2.4 | 166 | 95,624 | 1.4 | 166 | 97,864 |
| -200 | Road | 1.0 | 174 | 96,264 | 1.0 | 174 | 98,504 |
| -190 | Road | 1.1 | 164 | 92,620 | 1.4 | 164 | 94,860 |
| -180 | Road | 1.4 | 162 | 92,616 | 1.7 | 162 | 94,856 |
| -170 | Road | 1.3 | 148 | 77,148 | 1.1 | 148 | 79,388 |
| -160 | Road | 1.6 | 154 | 91,988 | 1.6 | 154 | 94,228 |
| -150 | Road | 3.0 | 152 | 87,480 | 4.2 | 152 | 90,152 |
| -140 | Road | 1.2 | 150 | 93,312 | 1.3 | 150 | 95,552 |
| -130 | Road | 1.4 | 146 | 92,992 | 1.6 | 146 | 95,232 |
| -120 | Road | 1.1 | 146 | 87,926 | 1.4 | 148 | 90,166 |
| -110 | Road | 1.7 | 154 | 103,974 | 1.6 | 154 | 106,214 |
| -100 | Road | 1.1 | 152 | 90,906 | 1.3 | 152 | 93,578 |
| -90 | Road | 2.7 | 158 | 106,214 | 2.8 | 158 | 108,454 |
| -80 | Road | 1.5 | 162 | 112,442 | 1.8 | 162 | 114,682 |
| -70 | Road | 1.4 | 162 | 102,474 | 1.6 | 162 | 104,714 |
| -60 | Road | 4.7 | 162 | 102,474 | 1.4 | 162 | 104,714 |
| -50 | Road | 1.4 | 184 | 92,250 | 1.2 | 184 | 94,490 |
| -40 | Road | 1.7 | 188 | 96,566 | 1.9 | 188 | 98,806 |
| -30 | Road | 2.3 | 184 | 100,806 | 2.4 | 184 | 103,046 |
| -20 | Road | 1.8 | 180 | 95,836 | 1.3 | 180 | 97,756 |
| -10 | Road | 1.3 | 172 | 87,520 | 1.4 | 168 | 89,440 |
| 0 | Road | 1.5 | 178 | 87,980 | 1.5 | 174 | 89,900 |
| 10 | Road | 2.5 | 188 | 88,634 | 2.8 | 184 | 89,038 |
| 20 | Road | 1.3 | 206 | 89,562 | 1.0 | 202 | 92,078 |
| 30 | Road | 1.6 | 196 | 84,730 | 2.7 | 190 | 86,266 |
| 40 | Road | 2.8 | 190 | 82,030 | 1.4 | 184 | 82,678 |
| 50 | Road | 1.4 | 188 | 82,118 | 1.6 | 184 | 84,358 |
| 60 | Road | 1.3 | 174 | 77,550 | 1.6 | 170 | 79,790 |
| 70 | Road | 1.7 | 170 | 76,854 | 1.0 | 166 | 79,094 |
| 80 | Road | 1.2 | 170 | 80,454 | 2.9 | 170 | 82,694 |
| 90 | Road | 2.0 | 172 | 77,638 | 1.3 | 170 | 79,878 |
| 100 | Road | 1.1 | 182 | 81,366 | 3.6 | 184 | 84,038 |
| 110 | Road | 1.2 | 182 | 81,366 | 5.0 | 184 | 84,038 |
| 120 | Road | 1.4 | 188 | 82,934 | 1.5 | 190 | 85,606 |
| 130 | Road | 1.1 | 180 | 81,342 | 2.5 | 186 | 84,622 |
| 140 | Road | 1.3 | 180 | 81,342 | 1.5 | 182 | 84,014 |
| 150 | Road | 2.0 | 186 | 84,862 | 1.3 | 188 | 87,534 |
| 160 | Road | 1.6 | 184 | 85,326 | 2.0 | 186 | 87,998 |
| 170 | Road | 1.1 | 180 | 83,898 | 2.1 | 182 | 86,570 |
| 180 | Road | 1.6 | 184 | 86,618 | 2.7 | 186 | 89,290 |
| 190 | Road | 3.0 | 182 | 83,770 | 1.5 | 184 | 86,442 |
| 200 | Road | 2.6 | 176 | 83,478 | 1.5 | 178 | 86,150 |
| 210 | Road | 1.4 | 176 | 83,478 | 1.4 | 178 | 86,150 |
| 220 | Road | 0.7 | 168 | 81,266 | 1.4 | 168 | 83,506 |
| 230 | Road | 0.9 | 166 | 80,306 | 1.2 | 168 | 82,546 |
| 240 | Road | 1.5 | 160 | 76,722 | 2.6 | 160 | 78,962 |
| 250 | Road | 2.7 | 166 | 80,322 | 1.3 | 166 | 82,562 |
| 260 | Road | 2.8 | 160 | 77,706 | 1.5 | 164 | 81,702 |
| 270 | Road | 1.1 | 166 | 80,306 | 1.5 | 166 | 82,546 |
| 280 | Road | 1.2 | 166 | 80,306 | 4.3 | 166 | 82,546 |
| 290 | Road | 4.7 | 172 | 82,266 | 4.2 | 168 | 84,186 |
| 300 | Road | 1.0 | 170 | 81,306 | 1.9 | 168 | 84,186 |
| 310 | Road | 2.9 | 166 | 78,570 | 1.1 | 166 | 83,226 |
| 320 | Road | 1.2 | 166 | 80,362 | 1.4 | 166 | 82,954 |
| 330 | Road | 1.0 | 164 | 79,242 | 1.0 | 164 | 81,482 |
| 340 | Road | 1.2 | 166 | 80,386 | 2.3 | 166 | 82,626 |
| 350 | Road | 1.1 | 166 | 80,386 | 3.2 | 166 | 82,626 |
| 360 | Road | 2.1 | 162 | 77,642 | 1.6 | 162 | 79,882 |
| 370 | Road | 1.1 | 166 | 80,378 | 1.6 | 166 | 82,618 |
| 380 | Road | 1.0 | 162 | 77,562 | 1.5 | 162 | 79,802 |
| 390 | Road | 1.3 | 166 | 80,306 | 1.3 | 166 | 82,546 |
| 400 | Road | 1.4 | 164 | 79,186 | 2.9 | 164 | 81,426 |
| 410 | Road | 1.2 | 168 | 81,282 | 1.4 | 168 | 83,522 |
| 420 | Road | 2.9 | 166 | 80,322 | 1.2 | 166 | 82,562 |
| 430 | Road | 1.1 | 162 | 78,338 | 1.2 | 162 | 80,578 |
| 440 | Road | 1.4 | 166 | 80,306 | 1.1 | 166 | 82,546 |
| 450 | Road | 1.2 | 162 | 77,570 | 1.1 | 162 | 79,810 |
| 460 | Road | 2.1 | 166 | 80,386 | 1.2 | 166 | 82,626 |
| 470 | Road | 2.1 | 162 | 77,642 | 1.2 | 162 | 79,882 |
| 480 | Road | 4.3 | 158 | 75,818 | 0.9 | 158 | 78,058 |
| 490 | Road | 1.0 | 166 | 80,362 | 1.2 | 166 | 82,602 |
| 500 | Road | 1.2 | 160 | 76,682 | 119.6 | 160 | 78,922 |
| 510 | Road | 1.1 | 166 | 80,306 | 1.8 | 166 | 82,546 |
| 520 | Road | 1.6 | 166 | 80,306 | 1.9 | 166 | 82,546 |
| 530 | Road | 2.4 | 168 | 79,914 | 1.4 | 168 | 82,154 |
| 540 | Road | 1.4 | 166 | 78,954 | 1.5 | 166 | 81,194 |
| 550 | Road | 1.2 | 160 | 75,330 | 1.2 | 160 | 77,570 |
| 560 | Road | 1.2 | 166 | 77,566 | 2.0 | 166 | 79,806 |
| 570 | Road | 1.2 | 166 | 74,906 | 1.5 | 164 | 76,282 |
| 580 | Road | 1.1 | 170 | 76,314 | 1.5 | 170 | 78,554 |
| 590 | Road | 2.3 | 170 | 76,314 | 1.7 | 170 | 78,554 |
| 600 | Road | 1.0 | 162 | 71,922 | 1.6 | 162 | 74,594 |
| 610 | Road | 1.2 | 170 | 75,602 | 1.6 | 170 | 78,274 |
| 620 | Road | 1.2 | 168 | 76,562 | 3.1 | 168 | 79,234 |
| 630 | Road | 0.9 | 170 | 73,574 | 1.4 | 170 | 75,814 |
| 640 | Road | 2.0 | 168 | 75,578 | 1.7 | 168 | 78,250 |
| 650 | Road | 1.1 | 172 | 73,158 | 1.4 | 172 | 75,398 |
| 660 | Road | 1.3 | 168 | 75,522 | 1.5 | 168 | 78,194 |
| 670 | Road | 1.1 | 164 | 68,518 | 2.9 | 164 | 70,758 |
| 680 | Road | 1.7 | 170 | 70,754 | 1.5 | 170 | 72,994 |
| 690 | Road | 1.1 | 164 | 68,502 | 1.5 | 164 | 71,174 |
| 700 | Road | 2.1 | 172 | 69,666 | 1.0 | 172 | 71,906 |
| 710 | Road | 1.1 | 168 | 67,682 | 1.5 | 168 | 69,922 |
| 720 | Road | 3.3 | 162 | 64,522 | 4.2 | 164 | 67,722 |
| 730 | Road | 5.3 | 168 | 66,910 | 5.6 | 168 | 69,150 |
| 740 | Road | 3.0 | 164 | 65,746 | 6.6 | 164 | 68,418 |
| 750 | Road | 4.2 | 164 | 66,870 | 5.9 | 164 | 69,110 |
| 760 | Road | 5.6 | 162 | 68,786 | 2.9 | 162 | 71,458 |
| 770 | Road | 2.1 | 164 | 66,822 | 1.4 | 164 | 69,062 |
| 780 | Road | 7.1 | 164 | 67,410 | 3.9 | 164 | 70,082 |
| 790 | Road | 1.0 | 158 | 64,598 | 4.7 | 158 | 66,838 |
| 800 | Road | 1.4 | 164 | 66,842 | 1.5 | 164 | 69,082 |
| 810 | Road | 12.4 | 162 | 66,046 | 17.6 | 162 | 68,718 |
| 820 | Road | 43.7 | 164 | 66,830 | 54.9 | 164 | 69,070 |
| 830 | Road | 3.8 | 162 | 65,966 | 3.6 | 162 | 68,206 |
| 840 | Road | 7.8 | 160 | 65,406 | 11.8 | 160 | 67,646 |
| 850 | Road | 5.9 | 164 | 66,834 | 5.8 | 164 | 69,074 |
| 860 | Road | 8.2 | 158 | 64,598 | 5.4 | 158 | 66,838 |
| 870 | Road | 13.9 | 164 | 66,870 | 63.3 | 164 | 69,110 |
| 880 | Road | 4.1 | 162 | 66,006 | 7.8 | 162 | 68,246 |
| 890 | Road | 5.0 | 166 | 67,822 | 5.4 | 166 | 70,062 |
| 900 | Road | 123.2 | 164 | 66,862 | 4.8 | 164 | 69,102 |
| 910 | Road | 9.6 | 160 | 65,438 | 5.7 | 160 | 67,678 |
| 920 | Road | 34.3 | 164 | 66,870 | 12.0 | 164 | 69,110 |
| 930 | Road | 5.4 | 162 | 66,006 | 40.3 | 162 | 68,246 |
| 940 | Road | 1.1 | 164 | 66,830 | 2.1 | 164 | 69,070 |
| 950 | Road | 26.2 | 162 | 65,966 | 1.6 | 162 | 68,206 |
| 960 | Road | 6.0 | 158 | 64,606 | 32.9 | 158 | 66,846 |
| 970 | Road | 6.0 | 164 | 66,842 | 2.9 | 164 | 69,082 |
| 980 | Road | 4.2 | 160 | 65,418 | 6.4 | 160 | 67,658 |
| 990 | Road | 6.4 | 164 | 66,830 | 4.7 | 164 | 69,070 |
| 1,000 | Road | 2.8 | 162 | 65,966 | 1.1 | 162 | 68,206 |
| 1,010 | Road | 1.8 | 168 | 66,910 | 2.1 | 168 | 69,150 |
| 1,020 | Road | 2.8 | 166 | 66,046 | 1.5 | 166 | 68,286 |
| 1,030 | Road | 1.2 | 162 | 64,674 | 2.3 | 162 | 66,914 |
| 1,040 | Road | 1.3 | 168 | 67,234 | 1.6 | 168 | 69,474 |
| 1,050 | Road | 1.3 | 172 | 66,854 | 1.2 | 172 | 69,094 |
| 1,060 | Road | 1.5 | 170 | 65,894 | 1.2 | 170 | 68,134 |
| 1,070 | Road | 0.8 | 166 | 64,470 | 1.3 | 166 | 66,710 |
| 1,080 | Road | 1.2 | 160 | 62,262 | 0.9 | 160 | 64,502 |
| 1,090 | Road | 0.8 | 158 | 61,302 | 2.0 | 158 | 63,630 |
| 1,100 | Road | 0.9 | 154 | 61,822 | 0.9 | 154 | 64,494 |
| 1,110 | Road | 1.5 | 150 | 60,918 | 1.0 | 150 | 63,590 |
| 1,120 | Road | 0.8 | 148 | 61,782 | 1.6 | 148 | 64,454 |
| 1,130 | Road | 1.0 | 142 | 59,558 | 0.9 | 142 | 62,230 |
| 1,140 | Road | 1.6 | 144 | 60,930 | 0.7 | 146 | 63,602 |
| 1,150 | Road | 2.4 | 140 | 59,550 | 2.5 | 142 | 62,222 |
| 1,160 | Road | 0.9 | 144 | 60,918 | 0.9 | 146 | 63,590 |
| 1,170 | Road | 1.0 | 146 | 61,782 | 0.9 | 148 | 64,454 |
| 1,180 | Road | 1.3 | 142 | 60,362 | 1.3 | 144 | 63,034 |
| 1,190 | Road | 1.0 | 148 | 64,922 | 1.0 | 150 | 67,594 |
| 1,200 | Road | 1.0 | 148 | 63,914 | 2.2 | 150 | 66,586 |
| 1,210 | Road | 1.6 | 154 | 68,202 | 1.6 | 156 | 70,874 |
| 1,220 | Road | 1.4 | 154 | 68,202 | 1.0 | 156 | 70,874 |
| 1,230 | Road | 1.0 | 148 | 64,722 | 2.6 | 152 | 66,026 |
| 1,240 | Road | 1.2 | 144 | 67,578 | 1.1 | 142 | 68,842 |
| 1,250 | Road | 0.8 | 140 | 81,834 | 1.0 | 142 | 84,506 |
| 1,260 | Road | 1.2 | 140 | 81,834 | 2.4 | 142 | 84,506 |
| 1,270 | Road | 0.8 | 134 | 75,114 | 1.0 | 134 | 77,782 |
| 1,280 | Road | 1.1 | 134 | 75,114 | 0.8 | 136 | 77,786 |
| 1,290 | Road | 3.2 | 88 | 51,092 | 2.9 | 86 | 53,012 |
| 1,300 | Road | 0.9 | 86 | 50,700 | 1.5 | 82 | 52,620 |
| 1,310 | Road | 0.8 | 84 | 49,692 | 1.0 | 82 | 51,612 |
| 1,320 | Road | 2.3 | 84 | 49,692 | 0.7 | 82 | 51,612 |
| 1,330 | Road | 0.6 | 84 | 49,692 | 0.7 | 82 | 51,612 |
| 1,340 | Road | 0.9 | 88 | 49,744 | 0.7 | 84 | 51,664 |
| 1,350 | Road | 1.1 | 88 | 49,744 | 0.8 | 84 | 51,664 |
| 1,360 | Road | 1.1 | 84 | 49,692 | 0.7 | 80 | 51,612 |
| 1,370 | Road | 0.8 | 84 | 51,132 | 2.2 | 82 | 53,372 |
| 1,380 | Road | 0.8 | 86 | 52,092 | 0.9 | 82 | 54,012 |
| 1,390 | Road | 0.9 | 88 | 52,988 | 0.9 | 84 | 54,908 |
| 1,400 | Road | 0.8 | 88 | 52,988 | 0.9 | 84 | 54,908 |
| 1,410 | Road | 1.6 | 110 | 57,084 | 3.5 | 108 | 59,004 |
| 1,420 | Road | 1.0 | 110 | 57,084 | 1.2 | 108 | 59,004 |
| 1,430 | Road | 1.2 | 108 | 57,084 | 2.5 | 106 | 59,004 |
| 1,440 | Road | 4.1 | 104 | 39,948 | 0.8 | 102 | 42,152 |
| 1,450 | Road | 1.1 | 104 | 39,928 | 1.3 | 102 | 42,152 |
| 1,460 | Road | 3.8 | 94 | 38,516 | 1.1 | 92 | 40,748 |
| 1,470 | Road | 2.2 | 90 | 36,020 | 2.6 | 88 | 38,252 |
| 1,480 | Road | 1.7 | 92 | 36,188 | 1.3 | 88 | 38,252 |
| 1,490 | Road | 1.6 | 90 | 36,116 | 1.2 | 88 | 38,252 |
| 1,500 | Road | 1.0 | 100 | 37,904 | — | — | — |
| 1,500 | Parking bay, on foot | 63.8 | 126 | 187,660 | 186.2 | 126 | 189,380 |
| 1,512 | Camp reveal, on foot | 7.7 | 218 | 208,096 | 7.9 | 218 | 208,084 |

## Round 6 — loading on the drive

From `web/`, run `DRIVE_PROFILE=round6 node tests/driving.mjs --pictures`. This writes the V8 CPU profile and matching wall-clock spans for each trip to `tests/out/drive-round6-{auto,manual}.{cpuprofile,json}`. The before run used the same probe on the Round 5 code at `6f08da5` with the existing Vite worker format setting. AUTO starts at the repaired shack and manual starts on lake-road at the same stop. Both profiles end at the on-foot campground reveal. The normal driving assertions and timing limits still run.

The probe uses headless Chromium with ANGLE SwiftShader. The WebGL spans include browser and driver work in that configuration. JavaScript stacks distinguish project work, Rapier WebAssembly, browser Canvas rasterization, and V8 garbage collection. No hardware renderer was available for a paired run, so the WebGL spans give the cost on SwiftShader and do not establish a software-only cost or a Quest 3 frame time. The station probes issue four headings of stereo renders with a WebGL finish, so their render times include forced synchronization and are listed separately from loading work.

The table ranks ten loading work groups by their before peaks across AUTO and manual. Values are in milliseconds. CPU values are sampled main-thread time in the busiest update or longest uninterrupted stack run, whichever was larger. One update can contain several generator steps. WebGL, handoff and preparation spans use wall-clock time and include any pauses while the call was in progress.

| Loading work | Before | After | Where the time went |
| --- | ---: | ---: | --- |
| Radio display raster and copy | 139.6 | 0.9 | Cold Canvas text raster moved to the worker. The sampled main-thread time is the bitmap copy. |
| V8 garbage collection | 135.1 | 129.1 | The baseline worst update had 149.9 ms inside physics, including GC. The after peak is GC in a lake-road update. Typed buffers replace large temporary merge arrays and completed drawings are released earlier. |
| WebGL texture upload | 77.8 | 68.4 | `texSubImage2D` includes uploads performed while rendering. Camp warmup `initTexture` was 26.3 before and 31.8 after. Bitmap decoding was already on a worker. WebGL still uploads to the live context. |
| Area handoff | 68.2 | 6.8 | The baseline had 33.9 ms of sampled audio request startup in one update. Individual voice and ambient requests now start during preparation. |
| Static model recipes and light baking | 56.3 | No placement samples | Worker builds and lights the same models, then transfers the vertex and index buffers. The baseline also had a 99.3 ms building preparation step including GC and other work. |
| Camp fixtures | 18.0 flags, 12.3 lamps, 8.2 tent doors, 8.0 windows | 7.4 flags, 6.8 lamps, 5.2 tent doors, 1.9 windows | Separate flags, doors, lights and windows across yields. The sampled totals can span multiple yields. |
| Physics bodies and walking clearance | 16.1 clearance, 11.5 Rapier, 7.8 placement | 9.7 clearance, 6.8 Rapier, 2.8 placement | Collider creation yields in small groups. Indexed clearance bounds avoid a temporary array per vertex. Rapier world steps still run on the main thread. |
| Shader warmup | 8.0 | 7.3 | Peak `renderer.compile` wrapper span. Individual `compileShader` and `linkProgram` calls were below the 1 ms recording floor in the AUTO profiles. The wrapper measures request time, with asynchronous completion outside the span. |
| Geometry merge and partition | 4.4 | 1.9 | Copy existing typed buffers in batches and partition fewer triangles per step. |
| GLB parsing | 2.5 | 3.1 | Three.js loader CPU samples. The observed peak stayed under 4 ms with the same loader. |

| Profiled test, before → after | AUTO | Manual |
| --- | ---: | ---: |
| Worst whole update | 171.9 → 136.9 ms | 113.3 → 143.4 ms |
| Updates over 8 ms | 47 → 41 | 52 → 35 |
| Worst preparation slice | 61.3 → 132.3 ms | 99.7 → 28.1 ms |
| Longest individual stereo render in the station probe | 679.5 → 636.2 ms | 655.3 → 635.1 ms |

AUTO's worst preparation slice was in bicycle setup and included about 104 ms of GC in the containing update. Manual's worst slice was a 2,048 × 2,048 upload, and its longest whole update contained about 129 ms of GC samples. Some work still exceeds 4 ms on the main thread, including the first clearance and lawn updates, interactive fixture setup, and atomic Rapier calls. The build, lake-road and campground playthroughs, and all non-timing driving checks passed. Both original driving timing assertions failed in both modes with and without profiling. With profiling disabled, the worst preparation slice and whole update were 135.3 and 136.8 ms in AUTO and 76.2 and 111.8 ms in manual.

[Side-by-side captures](out/round6-comparison.jpg) show the straight, gate, parking bay, and the entrance on foot. The first three pairs matched pixel for pixel. The entrance differed by a mean of 0.03 per RGB channel on a 0–255 scale, mostly in the grass and along the lit door edge.

## Campground arrival budgets

Run `node tests/driving.mjs --pictures --inventory` from `web/`. The 4 ms preparation and 8 ms whole-update limits apply to elapsed main-thread time outside wrapped WebGL calls. That includes JavaScript, Rapier, GC, and any scheduling pauses outside WebGL. The wrapper reports time inside WebGL on ANGLE SwiftShader separately. This includes browser and driver work and does not predict Quest 3 frame time. Each measured update and each stereo station render are checked for at most 512 KiB of submitted texture and buffer data in total and one `linkProgram` call. The four headings at each station are individual render probes. Forced `finish()` calls have their own peak and are excluded from update timing. GPU allocation without data and GPU-generated mipmaps submit no source bytes.

Campground preparation and shore retirement share a 3 ms deadline. The deadline is checked before taking another step. A running JavaScript, Rapier, or WebGL call can still overrun it. The terrain sampling and static model geometry run in workers. The pine atlas and both campsite lamp labels are lossless prebuilt WebPs (27,636, 750, and 1,324 bytes). Campground texture fetch and decode use a worker with up to four images in flight, and large images are uploaded in strips of up to 512 KiB. Transparent shader variants are split by side and use `compileAsync`, which polls `KHR_parallel_shader_compile` when supported. The limit on staging work does not bound lazy uploads and links caused by rendering a new part of the road.

The texture inventory reports source dimensions and estimated uncompressed RGBA base-level bytes, plus mesh, triangle, geometry buffer, material, body, and collider counts. Triangle totals count full instancing before scene culling. The nature atlas objects can be reused between the road and campground. The parked truck shares model recipes and textures, but requires its own baked lighting, interactive state, and physics objects. The road and campground use different terrain geometry and painted ground. Their sky and lighting are authored separately for the transition. Static campground geometry could be baked to GLB ahead of time with its lighting attributes, leaving dynamic doors, lights, and colliders as separate entities. Office furniture, the till, washroom fixtures, and campground ambient sounds start after the handoff. Cottage door shells, tent furnishings and the check-in setup still build during arrival. Generated signs and page graphics still rasterize on the main thread.

The inventory records the scene at the on-foot reveal, by which time some deferred work has run. It includes invisible and culled objects, shared texture references, and instanced triangles. Buffer sizes count unique backing allocations. The RGBA estimate counts each texture object at its base level, including different samplers of the same image. The per-image list with dimensions is written to [camp-arrival-inventory.json](out/camp-arrival-inventory.json).

| Resource at the AUTO reveal | Count and size |
| --- | ---: |
| Meshes and fully expanded triangles | 594 and 2,848,542 |
| Geometries and backing buffers | 436 and 18,182,921 bytes |
| Materials | 218 |
| Texture objects and base-level estimate | 54 and 173,453,764 bytes |
| Named WebP sources | 26 files, 6,398,014 bytes on disk |
| Canvas, bitmap and raw pixel sources | 20, 7 and 1 |
| Rapier bodies and colliders | 168 and 1,288 |

The largest sources are the prints, object and ground atlases. The four shared nature textures cover bark, canopy, foliage and forest. Office and building atlases are used by visible shells and exterior props. Office-only items, audio and washroom fixtures can wait while the exterior doors, porch bins and map stay available at the reveal. Prebaking the remaining sign and page art, baking static geometry and lighting to GLB, and splitting the largest atlases by first use would reduce work at arrival. Compressed GPU-native textures would reduce submitted bytes as well as decoded texture memory.

The [first comparison](out/arrival-first-comparison.jpg) checked the road ruts, forest silhouettes, timber gate and sign, parking screen, office cladding and entrance light from the same viewpoints. The second pass showed that moving the office bin lids and printed map to the deferred queue left them late at the reveal. They moved back to arrival. The [final comparison](out/arrival-comparison.jpg) matches the straight pixel for pixel. Mean absolute channel differences on a 0–255 scale are 0.02 at the gate and 0.04 at the reveal. The parking screen retains visible wood slats where the reference is almost black, with a mean difference of 1.19 across the frame.

| Peak (AUTO / manual) | Round 6 wall time | Before Round 2 |
| --- | ---: | ---: |
| Preparation time | 135.3 / 76.2 ms | 33.2 / 21.1 ms outside WebGL |
| Whole-update time | 136.8 / 111.8 ms | 50.2 / 76.5 ms outside WebGL |
| WebGL time in an update | — | 8.3 / 5.1 ms |
| WebGL time in a station render | — | 379.2 / 723.8 ms |
| Upload bytes per update | — | 524,288 / 524,288 |
| Upload bytes per station render | — | 18,238,536 / 15,495,582 |
| Links per update | — | 1 / 1 |
| Links per station render | — | 14 / 8 |

The Round 6 wall-time column includes WebGL. Both modes exceeded both CPU budgets, and first-visible textures, mesh buffers, and shaders in the station renders exceeded both GPU submission limits. The staged uploads and links fit those limits in both modes. Quest 3 frame pacing remains unmeasured.

## Round 2

The [drive profiles](ROUND2.md) list every sampled update over 8 ms for both drives, including garbage collection, and record five repetitions of selected preparation steps. Run `DRIVE_PROFILE=round2 node tests/driving.mjs --pictures` from `web/` to capture timing, positions, CPU samples, and station views.

The preparation limit is under 4 ms and the whole-update limit is 8 ms, both excluding time inside the measured WebGL calls. The GPU submission limits are 512 KiB of texture and buffer data combined and one program link per measured frame. These limits apply to the live updates and diagnostic station renders. Both drives reached the campground. Preparation and update CPU peaks and diagnostic station uploads and links still exceeded the limits.

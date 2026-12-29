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

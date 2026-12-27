# What GPT is good and bad at

Kept for all of Brian's projects. Read it before handing work to GPT, and add a line after each task: what it was, which model and effort, how it went, what it cost.
How the handing over works in this project, with a tool that others can copy: [web/tools/gpt](https://github.com/bbagnall72/crater_lake/tree/main/web/tools/gpt).

## In short
- **Best at:** building 3D objects from a reference picture in code, and changing working code by a clear brief with tests. It looks at its own pictures and corrects itself.
- **Weak at:** judging its own looks. The first version misses what a person sees at once: colours, proportions, thin parts that look like strips. Two rounds of precise remarks usually put it right.
- **Reports are honest** about what failed or was left out, but "matches the reference" has to be checked by eye.
- **The limit is the real cost.** On ChatGPT Plus the 5-hour allowance is about 300 credits and the week about 2,000 (measured 2026-12-26, rough). One big scene with Astra takes a third of the 5 hours.
- **Sol at low effort is the best buy.** Six pieces of 3D work on 2026-12-26 cost 6 to 26 credits each, a tenth to a third of Astra's price, and were good enough to keep. Use Astra only for a first draft of something large or for what Sol fails at twice.
- **Pixel art works as text:** GPT can draw small sprites as rows of characters if it gets the poses as numbers and a tool to look at the result. Start with Sol; Luna and Terra are not enough for drawing.

## Models
| Model | Use it for | Effort | Credits seen per task |
|---|---|---|---|
| `gpt-6.3-astra` | first draft of a large scene or a hard organic shape | `low` first, `high` for a second look | 40 to 110 |
| `gpt-6.2-sol` | **start here**: 3D parts with a clear shape, repairs of 3D work, shaders, code, game logic, sound hunting | `low`, `medium` for logic | 6 to 15 low, 10 to 50 medium |
| `gpt-6.1-terra` | corrections of a shape that exists, from numbered remarks; not for surfaces and materials | `low` | 2 to 3 |
| `gpt-6-luna` | many small exact changes | `high` | 2 or less |

Most of the cost is reading: every step reads the whole conversation again, so a task with 100 steps costs far more than its few thousand written lines suggest. Small tasks with few files are cheap. A long task is cheaper split in two.

## Log
| Date | Project | Task | Model, effort | Result |
|---|---|---|---|---|
| 2026-12-26 | Crater Lake | Truck dashboard and steering wheel from a front and side view, 16,000 triangles | Astra, low, low, high | **Very good** after three rounds. First version: right parts, wrong colours, trim as a pipe, boxy outline. Third: close to the picture. |
| 2026-12-26 | Crater Lake | Working radio display, map, knob and hazard button in that dashboard | Astra, low | **Very good.** Clean code with tests. Drew a cartoon jeep in place of the pickup until told. |
| 2026-12-26 | Crater Lake | Phone holder with suction cup, without a picture | Sol, medium | **Good at the first try.** Simple hard shapes do not need Astra. |
| 2026-12-26 | Crater Lake | Describe a source file, one sentence | Luna, high; Sol, low | Both right, seconds, next to nothing. |
| 2026-12-26 | Crater Lake | Canyon with river, cliffs and forest from three photos, and a fallen tree with its puzzle | Astra, medium | **Very good** composition and depth, puzzle works. Weak: small rocks look like wood chips, cracks like planks, foam as straight bands. 111 credits. |
| 2026-12-26 | Crater Lake | Wheel in reach, recentring, and side mirrors that show the moving road by a shader | Sol, high | **Very good.** The mirrors are drawn by a formula and cost almost nothing. Measured the driver's reach in a test by itself. About 31 credits. |
| 2026-12-26 | Crater Lake | Recorded V8 engine, a radio with DJ, static, a 1958 announcer and songs | Sol, medium | **Good code, weak taste.** Read out generic song titles, looped 33 seconds of saloon piano as the 1950s song, and missed one written wish (map back after 10 seconds). Claude rewrote those. About 47 credits. |
| 2026-12-26 | Crater Lake | Critic: where things are in the truck's cab, no code | Astra, medium | **Useful.** 3 minutes, three points with measured distances and mock-up pictures. Right about the phone hidden by the dice and the light through the pillars. Its second point (move the driver back) is sensible for a real truck but against an earlier wish of Brian's that it was not told: give a critic the old decisions too. |
| 2026-12-26 | Crater Lake | Two flags as real cloth that wind and hands move | Astra, medium | **Very good.** Cheap and stable cloth with a test. 48 credits. |
| 2026-12-26 | Crater Lake | Meteor keys, map holder, pens, wall poster from pictures | Astra, low | **Very good** looks at the first try. 73 credits for four small things: too dear, a cheaper model has to be tried first. |
| 2026-12-26 | Crater Lake | Mountain bike in four colours with kickstand, 7,000 triangles | Astra, low | **Very good** at the first try. 46 credits. |
| 2026-12-26 | Crater Lake | Lantern, folding cot, chair from pictures | Astra, low | **Good** after one correction. 89 credits. |
| 2026-12-26 | Crater Lake | Socks and garbage bags; lake view; truck bed; office lamp, with six more at once | Astra low and medium, Sol medium | **Cut off:** ten tasks together used up the 5 hours. One at a time, and only what surely fits. |
| 2026-12-26 | Crater Lake | Light of a desk lamp as a shader on one shared material | Sol, medium | **Very good.** Clean, honest, nothing to correct. 26 credits. |
| 2026-12-26 | Crater Lake | Garbage bags, first version | Astra, low | **Good shape,** blurry shine. 76 credits together with socks that were not used: too dear. |
| 2026-12-26 | Crater Lake | Garbage bags, second and third version | Terra, low | **Shape good, surface bad.** Mended the shape from precise remarks for 2 credits a round. Creases by formula looked like cracks, and it laid a photo on wrongly. Claude finished the surface. |
| 2026-12-26 | Crater Lake | Truck's center console lowered and rebuilt from a picture | Sol, low | **Very good** after one correction. 8 credits for the first round. |
| 2026-12-26 | Crater Lake | Truck's bed liner with ribs and wheel wells, no gaps | Sol, low | **Very good at the first try.** 6 credits. |
| 2026-12-26 | Crater Lake | Gaps round the truck's doors, windows and pillars | Sol, low | **Very good at the first try,** 3 minutes, 6 credits. The brief had six pictures of the truck before a pink background, so that every gap was plain to see. |
| 2026-12-26 | Crater Lake | View across a lake from a photo: shores, islands, town, water, moonlight | Astra, low, cut off; finished by Sol, low | **Very good.** Astra's draft (44 credits) had the depth, water and night right, but a town like a lump, shredded clouds and islands like hedgehogs. Sol took over from its patch and put these right in two rounds, 11 credits. |
| 2026-12-27 | Journey (C64) | Recorded scenes for a 6502 game: read the disassembly, model the moves, search routes through nine levels, eleven special situations, 29 files | Sol, medium | **Very good at the first try.** Built a collision model and a route search by itself, checked every scene twice in the emulator, honest list of gaps. 13 minutes, 33 credits. |
| 2026-12-27 | Firestart (C64) | The same task for three models: draw 8 in-between frames of a running sprite, 24 x 42 pixels in 4 colours, as text files. With a stick-figure model for the poses and a tool that shows each frame between its neighbours | Luna, high | **Failed, and said so.** Copied neighbouring frames instead of drawing. 0.2 credits. |
| 2026-12-27 | Firestart (C64) | same | Terra, low | **Weak.** Legs follow the model, but the arms are copied, the shoes float and the outlines are rough. Honest about it. 0.8 credits. |
| 2026-12-27 | Firestart (C64) | same | Sol, low | **Good at the first try,** real poses for legs, arms and gun. One round of 8 remarks put most of it right. 5 credits in two rounds, 3 minutes. Claude redrew parts of seven frames by hand: gun shape, crossing legs, shoes. |
| 2026-12-27 | Firestart (C64) | Critic of those frames, from 8 pictures | Terra, low; Sol, low | **Both useful,** about 1 credit each. Named the same worst frames as Claude and gave usable places. Their marks are harsh, and some points are faults that the originals have too. |
| 2026-12-27 | Firestart (C64) | Track the joints in 2,104 frames of three videos of runners with MediaPipe, find the best frame for each of 16 sprite poses, cut out masks, contact sheet | Sol, low | **Very good at the first try.** 2.5 minutes, 3.7 credits. Solved swapped legs by itself. One of the 3 poses that mattered was a frame too early: the picture has to be checked by eye. |
| 2026-12-27 | Firestart (C64) | Redraw three sprite frames from the video frames laid over them, then two rounds of numbered remarks | Sol, low | **Good in the end.** The first version followed the photo too closely and two of three frames got worse in a blind test. With an agreed list of two critics two of three became clearly better. The third had to be redrawn by Claude. 5.1 credits. |
| 2026-12-27 | Firestart (C64) | Art critic of those frames; then discussion with a Claude critic to one agreed list | Sol, medium | **Very useful.** Precise places, admits where the other is right, and corrects the other with measured positions. 1.4 credits. |
| 2026-12-27 | Firestart (C64) | Blind ranking of versions without names | Sol, low | **Useful and cheap,** 0.3 credits. Agreed with Claude Sonnet on the winner in 2 of 3 rows. Showed that a refinement had made one frame worse, which nobody had noticed. |
| 2026-12-27 | Journey (C64) | Self-contained HTML dashboard with before/after charts, sortable scenes and frame-by-frame dialog, from a written brief, plus one round of nine numbered remarks | Sol, low | **Very good.** Works offline at both widths with its own Playwright test. First version had dull spots (status sentence, chart layout, clutter) that one round fixed. 6.5 and then 3.7 credits. |
| 2026-12-27 | Journey (C64) | Cut a 6502 game's size without changing play: merge two files, drop dead code and jump tables, make every address follow its label, keep a byte-for-byte behaviour check | Sol, medium | **Very good.** 4,109 bytes (asked 2,000), all 29 recorded scenes identical, also with the code shifted. One slip: deleting labels silently broke a measuring list it was not told about. 8.5 minutes, 24 credits. |
| 2026-12-27 | Crater Lake | Glove box and center console that open by hand, with six small things to find in them | Sol, low | **Good at the first try.** 9.3 minutes, 19 credits. Nice small models, hinges and tests right. |
| 2026-12-27 | Crater Lake | Two washrooms inside an existing hut: stalls, toilets that flush, urinal, sinks, mirrors, own walk-through test | Sol, low | **Good after two rounds.** Rooms, doors, taps and the test right at once; it merged all moving parts into one draw by itself. First round: an egg for a urinal and no shading by day. 23 minutes, 44 credits. |
| 2026-12-27 | Crater Lake | Refactoring: split a file of 1,119 lines into parts, move 16 files to one folder, fix every import, change nothing | Sol, low | **Excellent at the first try.** 4.7 minutes, 8.2 credits, nothing to send back. It had a script that compares every shape in the game before and after, and used it. |

## How to brief it
- Refactoring suits it well: say which files, what each new file is about, that nothing may change, and give it a check that proves so (a fingerprint of the output). Without such a check, write that first.
- Goal, files, what must stay, budget, which views to look at, which tests. One thing per task.
- Give the reference picture and say what it shows that matters. Quote the person's own words about what is wrong.
- In remarks, say what you see and what it should look like, numbered, most visible first. Not how to code it.
- Give each task its own copy of the project, split by file, and run one at a time so that the 5 hours last.
- Show the state now beside the goal. For gaps, hide everything else and paint the background pink.
- Let a dear model make the draft and a cheap one finish it: save the draft as a patch and start the cheap one fresh. Going on in the dear one's long conversation costs more.
- Give the limits in numbers (triangles, draws, pictures). Every task that had them stayed inside.
| 2026-12-27 | Journey (C64) | Move the most used of 104 variables into zero page without changing play | Luna, high | **Very good and very cheap.** 77 variables, 920 bytes, all 29 recorded scenes identical; added layout guards and left one variable where moving it shifted timing. 13.6 minutes, 0.8 credits. |
| 2026-12-27 | Journey (C64) | Pack the game's texts without changing any screen or play | Sol, low | **Very good.** 1,398 bytes (asked 900) with a byte-pair dictionary, wrote its own 107-screen comparison. It put the unpacked texts in RAM that a later design had reserved, which the brief had not mentioned. 4.5 minutes. |
| 2026-12-27 | Journey (C64) | Fold mirrored left/right and up/down 6502 routines into one, without changing play | Sol, medium | **Good.** 1,140 bytes of 1,600 asked, all 29 scenes the same, wrote its own 41,452-case comparison, updated the measuring lists this time and reported the small speed cost honestly. 17 minutes, 41.5 credits (22% of a 5-hour allowance). |
| 2026-12-27 | Journey (C64) | Shrink remaining 6502 code and data without changing play or screens | Sol, medium | **Very good.** 1,425 bytes (asked 1,400), mostly by packing the map; compared screen, colour and video registers at 68 checkpoints. 9 minutes, 23.6 credits (12% of a 5-hour allowance). |
| 2026-12-27 | Journey (C64) | Same size campaign, last step: pack music and pictures, about 1,000 bytes | Luna, high | **Gave up** after 1.6 minutes with nothing changed. 0.2 credits. Luna did well on a mechanical step (variables to zero page) but not on open-ended packing. |
| 2026-12-27 | Journey (C64) | The same brief | Sol, medium | **Very good.** 1,251 bytes, compared sound chip writes for every tune and effect and the unpacked pictures byte for byte. 6 minutes, 13.2 credits. |
| 2026-12-27 | Journey (C64) | Move all graphics to another video bank under the ROMs, nothing visible may change | Sol, medium | **Very good.** Freed 19,369 bytes (14,000 expected), pixel comparisons, checked the warm restart, chose a better layout than the design. About 15 minutes, roughly 20% of a 5-hour allowance. |
| 2026-12-27 | Journey (C64) | Drive a game's tick from the raster instead of a timer, with tear-free handover, and keep the measuring tools comparable | Sol, medium | **Good.** Hit the estimate (43.4 to 46.4 FPS), all scenes the same, extended the measuring probe for a truer FPS count. Went 86 bytes over the size goal and said so. 17 minutes, 39.7 credits (21% of a 5-hour allowance). |
| 2026-12-27 | Journey (C64) | Second screen with boot-generated copy code and delayed colour moves, in a tightly timed raster program | Sol, medium | **Very good, one miss.** 46.4 to 57.3 FPS, all scenes the same. Claimed 1,313 matching frames while its own screenshot sheet showed one torn frame; one remark got it fixed and the check extended. 50 minutes, about 120 credits for the first round. |
| 2026-12-27 | Journey (C64) | Turn seven blocking 6502 cutscene loops (lift, troll, blast and others) into states of the game tick, same timing as seen by the player | Sol, medium | **Excellent.** All from 0-55 FPS to 59.8, durations kept, added two scenes to the replays and extended the frame checker. 21 minutes, 55 credits (45% of a 5-hour allowance, including a stale start). |
| 2026-12-27 | Journey (C64) | Rewrite a 6502 map strip builder for speed and remove remaining peaks, without changing play | Sol, medium | **Fair to good.** Held ticks 215 to 148, overruns to 0, 100 bytes smaller, but lost ticks rose 4 to 12 and the ledge case stayed. Cut off once by the 5-hour limit and resumed cleanly. 49 minutes, about 180 credits in both parts. |

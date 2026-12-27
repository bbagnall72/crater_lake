# What GPT is good and bad at

Kept for all of Brian's projects. Read it before handing work to GPT, and add a line after each task: what it was, which model and effort, how it went, what it cost.
How the handing over works in this project, with a tool that others can copy: [web/tools/gpt](https://github.com/bbagnall72/crater_lake/tree/main/web/tools/gpt).

## In short
- **Best at:** building 3D objects from a reference picture in code, and changing working code by a clear brief with tests. It looks at its own pictures and corrects itself.
- **Weak at:** judging its own looks. The first version misses what a person sees at once: colours, proportions, thin parts that look like strips. Two rounds of precise remarks usually put it right.
- **Reports are honest** about what failed or was left out, but "matches the reference" has to be checked by eye.
- **The limit is the real cost.** On ChatGPT Plus the 5-hour allowance is about 300 credits and the week about 2,000 (measured 2026-12-26, rough). One big scene with Astra takes a third of the 5 hours.

## Models
| Model | Use it for | Effort | Credits seen per task |
|---|---|---|---|
| `gpt-6.3-astra` | 3D objects and scenes after pictures, the hardest problems | `low` first, `high` for a second look | 40 to 110 |
| `gpt-6.2-sol` | code, game logic, simple models, sound hunting | `low` or `medium` | 10 to 50 |
| `gpt-6.1-terra` | looking at and comparing pictures, text | `low` | not tried yet |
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

## How to brief it
- Goal, files, what must stay, budget, which views to look at, which tests. One thing per task.
- Give the reference picture and say what it shows that matters. Quote the person's own words about what is wrong.
- In remarks, say what you see and what it should look like, numbered, most visible first. Not how to code it.
- Give each task its own copy of the project, split by file, and run one at a time so that the 5 hours last.

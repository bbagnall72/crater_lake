# Handing tasks to GPT

Brian (2026-12-26): GPT does as much of the work as it can, on the ChatGPT Plus plan, so that the Claude allowance lasts. Codex is OpenAI's coding agent; it signs in with the ChatGPT account. No API key, no bought credits.

Claude writes a brief, GPT builds, looks at its own pictures and tests, Claude judges it and puts it on `main`. Do not read GPT's log or rewrite its code: send it back instead.

What it is good and bad at, for all projects: `docs/GPT_NOTES.md`. Add a line after each task.

## Look it over before it lands
Brian (2026-12-26): "look over its work first critically, and send it back for refinement if you don't think the quality is high enough."
- Never put GPT's work on `main` unseen, however good its report sounds. Its first version is usually a good start, not the end.
- Put its pictures beside the reference and look at them yourself, from where the player is. Outline, proportions, materials, colours, then details. For code: does it do what was asked, does it stay in its files, do the tests pass.
- Not good enough: `again`, with a numbered list of what is wrong and what it looks like in the reference, the most visible first, and the reference picture again. Say what you see, not how to code it.
- After about three rounds without real progress, stop: change the brief, split the task, or tell Brian what is still off.

## Getting the best out of GPT
From OpenAI's guides ([best practices](https://learn.chatgpt.com/docs/learn/best-practices.md), [GPT-6.3 Astra](https://developers.openai.com/api/docs/guides/latest-model/gpt-6.3-astra.md)) and from others who build 3D with it ([image to three.js](https://www.uwarp.design/blog/img2threejs-image-to-procedural-threejs-guide), [3D worlds](https://somethingbig.ai/3d-worlds)), read on 2026-12-26:
- A brief has four parts: the goal, the context (files, pictures), the limits (what must stay, the budget), and "done when" (which tests, which views).
- Say what it should be like, not how to do it. Long lists of style rules make the newer models worse; `RULES.md` has what is needed every time.
- Always give a picture. From imagination it makes something generic. A clear, evenly lit picture from the front, the side and the back works best.
- List what makes the thing recognisable, then big shapes, then form, then materials, then details, each compared with the picture. `RULES.md` asks for this.
- One task is one thing. Keep corrections in the same task (`again`), so that it remembers; start a new one for something else.
- It sees a tight budget as a reason to leave things out. Give a realistic number of triangles.

## Which model, how much thinking
Brian (2026-12-26): use a lower model or less effort where that is enough, so that the GPT allowance is not used up too quickly. Put `model:` and `effort:` lines in the brief. Without them it is `gpt-6.2-sol` with `low`.

| Task | model | effort | Cost per token |
|---|---|---|---|
| Only what Sol failed at twice; whole scenes; intricate models such as a bike or a dashboard; new physics | `gpt-6.3-astra` | `low` | 80 |
| Ordinary code, one everyday object after a picture | `gpt-6.2-sol` | `low`; `medium` when it is intricate | 20 |
| Small simple objects (a sock, a bag, a sign), small features, looking at pictures, texts: being tried out | `gpt-6.1-terra` | `low` | 10 |
| Many small, exact changes: renaming, moving, numbers, lists | `gpt-6-luna` | `high` | 1 |

The cost is relative, from the [credit rates](https://www.aieatingtheworld.com/guides/codex-usage-limits-how-to-save-tokens) of December 2026. Start with the cheaper one when in doubt, and go up when its work fails the look-over twice. `codex debug models` lists what the plan offers now. Leave `xhigh`, `max`, `ultra`, `persistent` and fast mode alone unless Brian asks: they use much more.

Measured on Plus: the truck dashboard with `gpt-6.3-astra`, three rounds (low, low, high), 12.6 minutes of work: 17 % of the 5-hour allowance, 3 % of the week. The 5 hours are about 300 credits, a big scene takes 110. `usage` shows the credits of each task: run it before handing out a batch, and put what matters most first.

## Do not run the allowance dry
Brian (2026-12-26), after ten tasks at once, seven of them on Astra, used up the 5 hours with four of them cut off: "Give it a few you know it can finish without bleeding dry my 5-hour allocation. Try experimenting with lower effort levels. Try using lesser models for simpler objects. Experiment, get feedback and we can hone in on model capabilities."
- One task at a time. Before each, run `usage`: start it only if what is left is well above what such a task took before (below), and keep a fifth of the 5 hours for corrections.
- The cheapest model that might do it, at `low`. Go up one step only after it failed the look-over twice.
- Most of the cost is reading: every step of the task reads everything again. One object in a brief, the exact files named, one test, few pictures.
- Log model, effort, credits and result of every task in `docs/GPT_NOTES.md`, so that the choice gets better.

Credits measured (300 are 5 hours): Astra low: bikes 46, radio 57, keys with holder, pens and poster 73, lantern with cot and chair 89 including one correction. Astra medium: flag cloth 48, canyon 111, a review without code 24. Terra low: correct a shape 2 a round. Sol low: bed liner 6, door gaps 6, center console 8 and a correction, clouds with town and islands 11 in two rounds. Sol: lamp light (medium) 26, raise the truck (low) 3, phone mount (medium) 11, driving (high) 31, audio (medium) 47.

## Why the allowance goes fast
Measured on 2026-12-29 over 25 tasks: 73 % of the cost was reading a task's own talk again. Tasks do not share a context (each starts at about 14,000 tokens), but one task calls the model 50 to 150 times and each call reads everything so far, up to 284,000 tokens at the end of the longest. The cost grows with the square of the length: small tasks are cheap (15 credits), two half ones cheaper than a whole one. So: one thing in a brief; the talk is summed up at 80,000 tokens (`gpt.mjs`); a further round on something new starts without the old talk.

## How
Run in `web/`:
1. `node tools/gpt/gpt.mjs setup`. When it says "Not signed in", run `codex login --device-auth` in the background and give Brian the link and the code. It stays signed in for the life of the thread, so give GPT work to a thread that is signed in already. A new cloud machine needs its own sign-in: OpenAI allows one copy of the login per machine. Never copy `~/.codex/auth.json` into the repository, a chat or a log.
2. Write one brief per task, outside the repository: `/tmp/briefs/<name>.md`. What to build, which files, what must stay as it is, the budget, which areas to test. A line `picture: docs/art_reference/x.jpeg` shows GPT that picture. `RULES.md` is put in front by itself.
3. `node tools/gpt/gpt.mjs run /tmp/briefs/a.md /tmp/briefs/b.md`, in the background. One runs at a time, the rest wait. It prints a short report for each.
4. `node tools/gpt/gpt.mjs again <name> "<what to change>"` goes on with the same task.
   When the plan's limit cuts tasks off, `go` goes on with all of them once there is allowance again.
5. `node tools/gpt/gpt.mjs land <name> "<commit message>" <area> ...` commits it, puts it on top of `main`, builds, tests the areas and pushes. Then `drop <name>`.
6. `node tools/gpt/gpt.mjs usage` shows the tokens of each task and how much of the plan is used.

Every task works in its own copy in `/tmp/gpt/<name>/copy`, on no branch, so tasks do not disturb each other. GPT can write only in its copy and cannot commit. Tasks that change the same file at the same time will clash when they land: split the work by file, or do them one after the other.

`again` and the briefs take `picture:` lines; the remarks can also be a file: `again <name> /tmp/briefs/remarks.md`.

`GPT_AT_ONCE` changes how many run at the same time.

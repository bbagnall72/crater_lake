# Handing tasks to GPT

Brian (2026-12-26): GPT does as much of the work as it can, on the ChatGPT Plus plan, so that the Claude allowance lasts. Codex is OpenAI's coding agent; it signs in with the ChatGPT account. No API key, no bought credits.

Claude writes a brief, GPT builds, looks at its own pictures and tests, Claude looks at two or three pictures and puts it on `main`. Do not read GPT's log or rewrite its code: send it back with one clear remark instead.

Run in `web/`:
1. `node tools/gpt/gpt.mjs setup`. When it says "Not signed in", run `codex login --device-auth` in the background and give Brian the link and the code. Each new cloud machine needs its own sign-in. Never copy `~/.codex/auth.json` into the repository, a chat or a log.
2. Write one brief per task, outside the repository: `/tmp/briefs/<name>.md`. What to build, which files, what must stay as it is, the budget, which areas to test. A line `picture: docs/art_reference/x.jpeg` shows GPT that picture. `RULES.md` is put in front by itself.
3. `node tools/gpt/gpt.mjs run /tmp/briefs/a.md /tmp/briefs/b.md`, in the background. Three run at the same time, the rest wait. It prints a short report for each.
4. `node tools/gpt/gpt.mjs again <name> "<what to change>"` goes on with the same task.
5. `node tools/gpt/gpt.mjs land <name> "<commit message>" <area> ...` commits it, puts it on top of `main`, builds, tests the areas and pushes. Then `drop <name>`.
6. `node tools/gpt/gpt.mjs usage` shows the tokens of each task and how much of the plan is used.

Every task works in its own copy in `/tmp/gpt/<name>/copy`, on no branch, so tasks do not disturb each other. GPT can write only in its copy and cannot commit. Tasks that change the same file at the same time will clash when they land: split the work by file, or do them one after the other.

`GPT_MODEL` and `GPT_EFFORT` choose another model or more thinking. `GPT_AT_ONCE` changes how many run at the same time.

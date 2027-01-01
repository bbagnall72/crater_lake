# Read a play recording

Run from `web/`. `list` and `get` use the GitHub CLI's REST API on `main`.

```sh
node tools/play/play.mjs list
node tools/play/play.mjs get <date/session>
node tools/play/play.mjs sum /tmp/play/<session>
node tools/play/play.mjs show /tmp/play/<session> 12 14 4
```

Both review commands accept a single session directory, a JSONL or JSONL.gz part, or the recorder's downloaded ZIP (`unzip` required). Extract a multi-session ZIP and choose one session. Times are seconds since recording started. The constants at the top of `summary.mjs` control the findings and their thresholds. Early-release estimates use travel seen in the recording and flag the 0–1 assumption when used.

`show` uses the browser setup from `tests/lib.mjs` (set `PW` to an installed Playwright if needed) and writes a JPEG sheet under `tests/out/`. It takes the nearest distinct samples, loads the recorded areas and poses them without running game updates. Hand curls are estimated from buttons and the grip. Areas start from the current build's default story state. Released objects keep their last recorded pose, and unnamed models are matched by tag and proximity when possible. The recording omits the rest of the scene's motion.

Run `node tests/play-tool.mjs` for the recorder-to-replay check. It writes the live comparison to `tests/out/play-comparison.jpg`. Set `PORT_SHIFT` if another browser test is using the same ports.

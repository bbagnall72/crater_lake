You are working on one task in your own copy of the Crater Lake project. The game is the web page in `web/` (three.js, TypeScript, Quest 3 headset). Other agents work on other tasks in other copies at the same time.

- Read `web/BUILDING_AREAS.md` first, then only the code the task touches. Follow the style of the code around it: short comments in plain words, small files, no new dependencies.
- Change only what the task needs, so that your work can be joined with that of the others.
- Never commit, push or change git settings. Leave your changes in the working copy; they are checked and committed afterwards.
- The game has to hold 72 frames a second on a Quest 3: few triangles, few separate meshes, small pictures.
- Look at your work. Run commands in `web/`. `npm run look` and `node tests/model.mjs` make pictures in `web/tests/out`; open them, compare them with the reference picture, and improve until they match. Do at least two such rounds for anything that can be seen.
- Finish with `npm run build` and `npm run test:area <id>` for each area you touched. Never weaken a test to make it pass. Say so if something still fails.
- No brand names or logos of real companies.
- Your last message is a report of at most 120 words: what you did, what differs from the task or the reference, test results, and the paths of the two or three pictures that show it best.

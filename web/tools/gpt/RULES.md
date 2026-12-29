You are working on one task in your own copy of the Crater Lake project. The game is the web page in `web/` (three.js, TypeScript, Quest 3 headset). Other agents work on other tasks in other copies at the same time.

**The project**
- Read `web/BUILDING_AREAS.md` first, then only the code the task touches. Follow the style of the code around it. No new dependencies.
- Change only what the task needs, so that your work can be joined with that of the others.
- Never commit, push or change git settings. Leave your changes in the working copy; they are checked and committed afterwards.
- The game has to hold 72 frames a second on a Quest 3: few triangles, few separate meshes, small pictures.
- No brand names or logos of real companies.

**Anything that can be seen**
1. Before you write code, study the reference and list what makes the thing recognisable: outline and proportions, the big parts and how they meet, edges and seams, materials and how they shine, colours read from the picture's own pixels, small details. What the picture does not show, choose plainly and say so.
2. Build in passes: the big shapes in the right proportions first, then the form of each part, then materials and colours, then details. Look at a picture after each pass. Do not add details to a wrong outline.
3. Run commands in `web/`. `npm run look` and `node tests/model.mjs` make pictures in `web/tests/out`. Make one from the same direction as the reference, put both side by side in one picture, and go through it region by region.
4. Judge it as a strict critic who has not seen the code and only knows the reference. Write down what is wrong, fix the most visible things first, and look again from where the player stands. At least two rounds. Stop when nothing is left that a player would notice.

**Done when** the task is met, `npm run build` passes, and `npm run test:area <id>` passes for each area you touched. Never weaken a test. If one way does not work, try another within the task. If something stays unsolved, finish the rest and say what is missing.

Your last message is a report of at most 120 words: what you did, what still differs from the task or the reference, test results, and the paths of the two or three pictures that show it best, the side by side one first.
- Every call reads all that came before again, so keep it small: read only the lines you need, send several commands in one call, let tests and builds print failures only (`| grep -v ^PASS | tail -20`), look at several views in one picture sheet.

# Building an area

For anyone, human or Claude, who builds one of the areas in `docs/PROTOTYPE_PLAN.md`. The worked example is `src/areas/roadside`. Read it before you start. One of every part is in `src/areas/test-room`.

## Where the code is
| Folder | What |
|---|---|
| `src/engine` | What every area uses: the player and hands, physics, sound, dialogue, and in `parts` the hinge, screw, crank, pry and other hands-on parts. Knows nothing of any area |
| `src/objects` | Things that lie about in several areas, drawn from code: tools, furniture, cans |
| `src/truck` | Wally's truck, inside and out |
| `src/nature` | What several outdoor areas share: wind, bark, leaves |
| `src/areas/<id>` | One area: its puzzles, its place, its own models and pictures |

An area uses the other folders, but not another area. Only `lake-road` takes from `roadside`, because the drive begins there. If two areas need the same thing, move it to `nature`, `objects` or `engine`. A file is about one thing and has at most some 300 lines.
Moving code about without changing the game: `node tests/fingerprint.mjs save <areas>` before, `compare <areas>` after. It proves that every shape is the same to the last corner.

## The rules that keep parallel work apart
- One area is one folder: `src/areas/<id>/`. The id is in `src/story.ts`. The game finds the folder by itself.
- Work only in your folder. Other areas are being built at the same time.
- In shared files change only: your **Status** line in `docs/PROTOTYPE_PLAN.md`. The cast, the items, the flags and the exits are all prepared.
- If a shared part has a bug or lacks something you need, make the smallest general fix in `src/engine`, in a commit of its own, and run `npm test`. Otherwise build the special thing in your own folder.
- Everything goes to `main`. Commit only your files, then `git pull --rebase origin main`, `npm run build`, `git push origin HEAD:main`.

## Files in an area
| File | What |
|---|---|
| `index.ts` | `export default function build(area: Area)`. Makes the area. Runs again each time the player arrives |
| `script.json` | Every spoken line: `{ "node": [ { "who": "wally", "text": "…" } ] }`. `who` is a key in `src/cast.json` |
| `voice/` | Made by `npm run voices <id>`. Never edit it. Commit it |
| `playthrough.ts` | Plays the area from start to exit, for the test |

## Steps
1. `cd web && npm ci`.
2. Write `script.json`. Keep lines short. Node names in snake_case.
3. Write `index.ts`: the place first, then the puzzle, then the story.
4. Look at it: `npm run look <id> "0,1.6,4" "10,14,10,45,-40"`. Each view is `x,y,z,turn,up`. The pictures are in `tests/out`. Look at them.
5. `npm run voices <id>`. The first run downloads the voice model (about 400 MB, no account).
6. Write `playthrough.ts` and run `npm run test:area <id>`.
7. Try it by hand: `npm run dev`, then open `http://localhost:5173/?area=<id>`.
8. `npm run build`, set your Status line to `playable`, commit and push.

## Space
Metres. `y` is up, north is `-z`, east is `+x`. A `turn` is in degrees, anticlockwise from above: 0 looks north, 90 west, 180 south, -90 east. Characters are the other way round: at 0 they look south. Doors are 0.9 by 2.05 m, tables 0.75 m high, eyes at 1.65 m. The player is 0.4 m wide, walks up steps of 0.35 m and slopes of 45 degrees.

## The toolkit (`src/engine/area.ts` has all options)
**Place**
```ts
area.outdoors({ sky, fog, light, ambience: 'wind' });       // or area.indoors({ light: 0.3, ambience: 'cave' })
area.start = { at: [0, 0, 3], turn: 0 };
area.solid({ box: [2, 1, 0.2], at: [0, 0.5, -3], color: 0x888888 });    // also cylinder: [radius, height] and ball: radius
area.decor({ ... });                                        // the same, but you walk through it
area.room({ at: [0, 0, -8], size: [6, 2.6, 5], color, gaps: [{ side: 'south', from: 2, width: 0.9 }] });
area.trees([[x, z], ...]);  area.lamp([0, 2, -8]);  area.sign({ at, width: 1, height: 0.5, paper: '#223' }, 'Text');
const cart = area.group([5, 0, 0], 90);                     // then parent: cart
```
There are no shadows. Indoors, turn the daylight down with `area.dim(0.2)`, and back up with `area.dim(1)`.

**Loose things**
```ts
area.prop({ name: 'rock', tag: 'rock', box: [0.2, 0.2, 0.2], at, color, material: STONE });   // heavy: true cannot be picked up
area.page({ name: 'note', at }, 'Text to read');            // paper to pick up
area.item('torch', at);                                     // a carried item; null when the player already has it
area.physics.fix(prop, 0.1);                                // stays in place until pulled 0.1 m
area.physics.addRope(a, b, 1.5);  area.physics.hang(prop, point);
```
**Puzzle parts.** Each has a `name`, for the test.
```ts
const door = area.hinge({ name: 'door', at, axis: 'y', degrees: 100, locked: true, onOpen, onClose, onLocked });
area.solid({ parent: door.part, box: [0.9, 2, 0.05], at: [0.45, 1, 0], color });      // measured from the hinge line
area.hinge({ ..., axis: 'x', degrees: 70, returns: true });                           // a lever
area.slider({ name: 'drawer', at, slide: [0, 0, 0.35] });                             // drawer, lift, sliding door
door.locked = false;  door.moveTo(1);                                                 // moves by itself
area.socket({ name: 'keyhole', at, accepts: 'key', onFill, onEmpty, onWrong });       // things click in and pull out
area.toolSpot({ name: 'net', at, tool: 'fire', onDone });                             // set fire to it
area.pad({ name: 'plate', at, weight: 10, onPress, onRelease });                      // accepts: 'rock', player: true
area.breakable({ name: 'wall', look: { box, at, color }, strength: 400, onBreak });
area.zone({ name: 'porch', at, size, once: true, onEnter });                          // props: true also notices objects
area.ladder({ name: 'ladder', at, height: 3, turn });
area.arrowReturn = new Vector3(0, 0.3, 2);  area.target(mesh, area.makeSolid(mesh, shape), (by) => { ... });
area.isLit(point);                                                                     // in the flashlight's beam
glyphWall('FISH FROG DEER', 2, 0.5);                                                  // from engine/glyphs
```
**Worked by hand.** Brian's standard for every puzzle: the hand makes the real movement, tools snap on and pull off, and every bit of movement is seen, heard and felt. Read "Hands-on" in `docs/PROTOTYPE_PLAN.md`. These parts do the sounds, the buzzing, the snapping and the clicks on a normal screen for you.
```ts
// A thread. Anticlockwise loosens. Keep it short: it only turns while a hand turns it, twice as far as the wrist, so leave about one turn for the fingers. With a tool, `stiff` turns need it to loosen and `tighten` turns to finish tightening.
const hole = area.socket({ name: 'hole', at, accepts: 'plug', holds: plug });          // leave `locked` alone, the screw does it
area.screw({ name: 'thread', socket: hole, turns: 2, stiff: 0.4, tighten: 0.25, tool: 'wrench', onLoose, onOut, onTight, onStiff });
area.screw({ name: 'bolt', at, turn: [90, 0, 0], turns: 0.5, tool: 'wrench', onOut });     // a bolt of its own; its y axis points out: this one faces south
area.screw({ name: 'fuse', socket: seat, turns: 0.4 });                                  // no tool: twist by hand, then pull out
// Round and round: a winch, valve, dial. Add its solid parts to `.part`, with a grip off the middle.
const winch = area.crank({ name: 'winch', at, axis: 'z', turns: -2, heavy: 0.5, onTurn: (value) => { gate.position.y = value * 2; }, onOpen });
// A bar: fit its tip, push the other end. `axis` is the line it turns about.
area.pry({ name: 'lid', at, axis: [1, 0, 0], tool: 'crowbar', degrees: 35, onPush: (part) => { ... }, onDone });
// A rope end (a prop with the tag) wound round an upright post. `tied: rope` starts tied, to be unwound.
area.tie({ name: 'cleat', at, radius: 0.05, rope: 'rope', turns: 1, onTied, onUntied });
// Saw, file, wipe, strike a match: metres of rubbing. Hammer: blows. `hold` is only right for fire and for showing something.
area.toolSpot({ name: 'cut', at, tool: 'saw', motion: 'rub', amount: 4, onProgress: (part) => { ... }, onDone });
area.toolSpot({ name: 'peg', at, tool: 'hammer', motion: 'strike', amount: 3, onProgress, onDone });
area.hinge({ ..., heavy: 0.7 });  area.slider({ ..., heavy: 0.5 });                        // slow, squeaking, buzzing
area.physics.fix(plank, 0.25);                                                            // pulled loose: it bends, creaks, then gives
tool.tip = new Vector3(0, 0, -0.3);                                                       // the end of a tool that does the work, from its middle
// A push button for a fingertip. It stays in, and comes out at the next press. Hang its looks in `cap`. The hazard lights use one.
const alarm = area.button({ name: 'alarm', at: [0, 1.1, -0.5], size: [0.04, 0.03], onChange: (on) => {} });
// A round block of wood that an axe stays stuck in, at the angle of the blow.
area.bite({ name: 'block', at: [2, 0.25, 0], cylinder: [0.24, 0.5] });
// A blow with an axe. `target` is what has to be hit, or null while there is nothing. The boards on the roadside door, the log on the block.
area.chop({ name: 'split', target: () => stump.prop, onChop: (log) => { ... } });
```
**Doors of cars, latches, light strings.** Hinges and sliders take `handle` (the only place to take hold of while it is shut), `sounds: { start, open, close }` (its own instead of the usual ones), `ghost: 'open'` (the player walks through it while it stands open) and, for a short lever, `pull` (which way and how far the hand has to go). `outward` keeps hands on the other side of the door from reaching `handle`. `area.latch({ ..., door })` is the handle on the inside: pull it, and the same hand pushes the door open (see `src/truck/index.ts`).

**Open cups.** `area.prop({ cylinder: [0.045, 0.11], hollow: 0.007, ... })` has a floor and walls instead of a solid middle, so that small things can stand in it and be carried along.

**Calling out.** `area.game.dialogue.shout(area, 'ouch_1')` says the first line of a node at once, over whatever is being said, and returns its length in seconds. For everything else use `say` and `remark`. `dialogue.hearFrom('dot', phone, 1)` makes a voice come out of a thing, such as a phone, as loud as it gets within 1 m of it.

**Knocks.** Every loose thing is heard when it falls or bumps into something; its `material` decides how. `area.prop({ ..., knocks: 'dish' })` chooses another sound: the kinds are at the top of `engine/knock.ts`. What it hits is wood, metal or tin after the `material` of a loose thing; for solids set `area.surface = 'wood'` before making them, and back to `'earth'` afterwards. A tool with a head takes `head` and `tip`. An mp3 in `src/sounds` with the name of an effect in `engine/sound.ts` takes the place of the made-up sound. Only use recordings that are free to use, and list them in `CREDITS.md` there. `area.loop('river_far', place, 8)` is a recording that goes on until the player leaves; `set(loud, pitch)` makes it heard, and may be called every frame. `area.sound.song('valleys_promise')` plays a recording once, everywhere: `set(loud)` says whether it is playing, `stop()` ends it.

A tool lies along its z axis with the working end at -z. For your own movements use `TurnTracker` and `Feel` in `engine/parts/motion.ts`.

**Vehicles.** `const boat = area.group(at); area.mover(boat);` then add solids with `parent: boat`, move `boat.position` in `area.onUpdate`, and `area.game.player.ride(boat)` until `ride(null)`. `area.onLeave(...)` is the last chance to hand something over to the next area, as `areas/roadside/view.ts` does with everything in sight. `player.see(metres)` draws further than the usual 260 m.

**People and story**
```ts
const amos = area.character({ who: 'codger', at, turn, onTalk: async () => {
  await area.say('amos_hello');                              // a node of script.json, with subtitles and voice
  const answer = await area.choose(['It was ten miles wide!', 'I do not know what it was.']);
  area.progress.tell(answer === 0 ? 'tall' : 'straight');
} });
amos.walkTo(3, -2);  amos.patrol([[0, 0], [4, 0]]);  amos.shutDown();
area.selectable({ name: 'phone', object: mesh, label: 'Answer the phone', action });  // anything to point at; `through: true` also through a windshield
area.examine({ name: 'stove', at: [..], box: [..] });  // Wally comments when somebody points at it (node `look_stove`); taking and using come first
area.remark('too_heavy');                                    // dropped when someone is speaking
area.note('find_key', 'Find the key.');  area.check('find_key');  area.check('roadside.pulse');
await area.cutscene(async () => { ... });                    // black bars, no walking, the head stays free
await area.wait(2);  await area.until(() => door.open);  await area.animate(3, (part) => { ... });
area.set('town.reached');  area.has('codger.trusts');  area.go('campground');
```
Going to an area that is not built yet skips to the next one that is.

## Artwork
Only when Brian asks for it; until then an area stays grey. The examples are `src/areas/roadside` and, for forest, cliffs and water, `src/areas/lake-road`.
- `Builder` (`engine/build.ts`) puts many shapes in one geometry, so in one draw. `area.block(...)` is a solid without looks: keep the solids simple and draw something finer over them. For an unseen wall in the open use `area.edge(...)`, or words come right up to the player's eyes in front of it. `mirror(area, shape)` in `engine/mirror.ts` is a mirror that takes one picture of what is behind it.
- `Baker` (`engine/bake.ts`) works out sun, sky and shadow once and stores them in the colours. Use `daylight.paint(...)` for things outdoors, `litPaint(...)` for whatever lamps, the flashlight or `area.dim` have to reach (`engine/paint.ts`).
- Pictures: `loadPictures` (`engine/art.ts`), made by `python3 tools/art/make.py`. Powers of two, at most about 40 MB in memory for an area.
- Small objects: `src/objects`. `sheet.ts` lays the reference photographs on simple shapes (`slide`, `threeWays`), and `python3 tools/art/make.py objects` cuts them out and packs them. Look at one from all sides before it goes in an area. Loose things get their drawing with `dress: 'axe'` on `area.prop` (`src/looks.ts`); the plain box or tube stays for the physics and tells the hand how to hold it.
- Keep to at most 120,000 triangles in view and few see-through layers. `npm run look <id> "x,y,z,turn,up,wide"` shows it.

For a large open place, area 3 (`src/areas/campground`) shows how: a plan in JSON from which a script paints the ground and the shade (`tools/art/camp_ground.py`), models with their own blocks (`models/`), all that stands still joined piece by piece (`place.ts`), and trees that are real nearby and pictures of themselves further off (`forest.ts`). `node tests/model.mjs <file> <name>` shows one of its models from all sides.

People are drawn by `src/engine/parts/personLook.ts`, by the name of the character. `area.character({ pose: 'hold' })` holds out an arm. An area can draw somebody itself with `drawn: (head, body) => figure`: `areas/lake-road/wavingMan.ts` does so with a man made from a picture that shows him from four sides.

Recordings that only one area needs go in `src/sounds/<area>/` and in the list `LOCAL` in `src/engine/sound.ts`. Call `area.recordings('<area>')` first.

Hands and sound, which work by themselves in every area:
- Open hands are solid (`engine/palms.ts`): they push and slap loose things. A hand that grips goes through them. A thing that must not move: `heavy`, or `physics.fix`.
- `area.shelter({ parent, at, box, closed })` is a place where outdoor sounds are muffled. `closed` is 0 to 1: let it depend on the doors.
- `haloes` (`engine/haloes.ts`) draws soft glows round lamps, all in one draw.
- A lever (`area.pry`) can lie over a `fulcrum`, such as a rock, and stay where it `rest`s.
- What makes a lever or handle feel right: the hand never loses it while it pulls, also when it strays from the arc; it lets go later than it takes hold; what was moved stays there when it is let go. `node tests/lever.mjs` pulls in four clumsy ways. A crank with `stops` holds at each of them.
- A socket for a flat thing takes `outline: [width, depth]`: its outline glows while the thing is in a hand, and the thing jumps out of the hand into it.
- A button on something that is carried is `fingerOnly`: a hand that closes there takes the thing. `prop.use` is the trigger of the hand that holds it.
- Small things on a ring have `pinch: 'top'`: the fingertips hold them.

## Things that go wrong
- `area.item(id, at)` puts the only one there in the area that `gives` it. In any other area it is a spare, which appears only when the player does not have theirs in the backpack or lying here. Give every item that a puzzle needs a spare.
- An area that can be reached by road parks the truck beside `area.start`: `parkTruck(area, at, turn)` from `src/truck/index.ts`. The player should see it on arrival. The toolbox is at the end of the bed, behind the tailgate: leave 1.5 m to stand there, and 1 m to walk round the rest.
- What would be impossible bare-handed needs a tool: nailed boards take the crowbar (`area.physics.fix(prop, Infinity)`, `prop.onRefuse` for a comment, and `area.pry`).
- Flags, notes, the backpack and carried items wherever they were put down survive leaving and reloading. So does everything in the bed of the truck. Loose objects of an area do not: they start again with it. For a lasting change, such as a door that was pried open, use `area.mark('door_free')` and `area.marked('door_free')`. When the player can come back, let `build` look at `area.has(...)` and set the area up accordingly.
- Words before the player's eyes go through `area.say`, `game.toast` or a menu, which keep them nearer than whatever is behind. Never hang a text of your own on the camera, or draw one over nearer things: it makes people cross-eyed.
- Never use `setTimeout`, `Date` or `Math.random` for the game. Use `area.wait` and fixed numbers, or the test cannot follow.
- Loose things that overlap at the start fly apart. Leave 1 cm between them, and set them exactly on their surface.
- A solid must be added to a hinge's `part` where it is when closed.
- Each separate shape is one draw. Stay under 350 a frame, and use `trees` for forests. At most four lamps.
- `onEnter`, `onOpen` and the others can fire more than once. Guard story steps with a flag or `once: true`.

## The test
`npm run test:area <id>` checks that the player stands on the floor, nothing falls over by itself, every line has a clip, and the draws stay low. Then it plays `playthrough.ts` and checks that your area's flags are set, its items are taken and the exit is right. Write the playthrough as the player's steps, not as shortcuts:
```ts
import type { Tester } from '../../../tests/tester';
export default async function play(t: Tester) {
  await t.walkTo(0, -2);            // straight line, fails when blocked
  await t.select('codger.talk');  await t.choose(1);  await t.quiet();
  await t.move('door', 1);  await t.fill('key', 'keyhole');  await t.unscrew('thread', 'wrench');
  await t.carry('rock', [1, 1, -2], [1, 0.3, -3]);  await t.stow('torch');
  await t.hold('key');  await t.unpack('bow');      // walk around with it; take it out of the backpack
  await t.screw('thread', 'wrench');  await t.crank('winch');  await t.pry('crowbar', 'lid');  await t.tie('rope', 'cleat');  await t.untie('cleat');  await t.chop('axe', 'split');
  await t.work('saw', 'cut');       // tool spots, whatever their motion
  await t.flag('codger.trusts');
}
```
`npm test` runs everything: the headset, the parts, all areas, things staying where they were put (`node tests/continuity.mjs`) and the whole story (`npm run test:story`), which plays every playthrough in order with the backpack, notepad and flags carried along. For a tall answer, give what was claimed: `area.progress.tell(how, 'FOUGHT FORTY ROBOTS')`; ending A puts it on its board.

## Processor time
Measured in the simulated headset, 2026-12-26. Every bit of it costs battery.
- What stands still is not worked out again (`engine/stillness.ts`). So never set a position or a turn anew each frame when it has not changed, and never write to `object.matrix` yourself.
- `area.block` makes no object that is gone through each frame. Prefer it to an unseen `area.solid`.
- Skip props that sleep (`prop.body.isSleeping()`) in anything that goes through all of them.
- Do not use three.js `Raycaster` on drawings each frame: it tries every triangle. `engine/chunks.ts` is about nine times as fast.
- Loops of sound far away stop by themselves. The sky is drawn last (`renderOrder` 10) and the ground after what stands on it, so that hardly a pixel is painted twice.

# PROTOTYPE PLAN: the whole game as plain grey rooms in the browser

> **Shared systems: READY on `main` since 2026-12-22.** Areas 2 to 17 can be built now, in parallel.
> Read `web/BUILDING_AREAS.md` first, then the worked example in `web/src/areas/roadside`. Take one area, work only in `web/src/areas/<id>/`, and change only that area's **Status** line here.

Brian approved the 17 areas and Wally's flaw on 2026-12-22. Goal: play the complete story on the Quest 3 with stand-in shapes and voices, and change it until it is fun. Graphics and sound come after that.
Names of people, their lines and the puzzle details marked † are Claude's gap filling, not Brian's words. Change them freely.

## Rules for every area
- 5 to 10 minutes of play. One main puzzle, solved with the hands and with physics. At most one small extra.
- Every puzzle says something about the world, a person or the story. The player must see at once that there is a puzzle.
- No dead ends: nothing needed can be lost or used up. Loose things that fall out of the world return by themselves.
- **Everything is worked with the movement of the real thing** (Brian, 2026-12-22, after playing area 1). See the next section.
- A joke in every area, and one thing that is not explained yet. Every such mystery is in the table below with its answer.
- Lines are short, one or two sentences. Nobody explains what the player can see.
- Androids never lie outright. They change the subject, cheerfully. Until area 15 nobody says "robot" or "android".
- Status words: `not started`, `building`, `playable` (its test passes), `proven` (Brian says it is right).

## Hands-on: the standard for every puzzle
Brian: "You should have to fit the wrench onto the spark plug (and it sort of magnet sticks the wrench into place unless the user pulls his hand away), and the user manually rotates his wrist counter-clockwise, pulls it off the sparkplug, and puts it on again. […] And you should hear a squeaky sound or something that indicates you successfully turned it. […] Make sure you apply the same standards to all puzzles in the game."

1. **The hand makes the real movement.** Turn, crank, pull, push, pry, saw, strike, wind, lift. Holding a thing near a spot and waiting is not a puzzle. Nor is pointing and clicking, except to talk, answer or read.
2. **Tools and parts snap on** when they are close, and come off when the hand pulls away.
3. **The real movement, but never a chore.** Brian, after turning 7.5 real turns on the headset: "WAY too many turns by hand", "a little difficult/clumsy", make it "less fiddly, and more natural". So: two pulls with the wrench, about two twists by hand, then it runs out by itself. A crank goes round once or twice, never five times. Snap from 14 cm or more, grab from 15 cm, and going back with the wrist undoes nothing.
4. **It answers at every step:** it moves with the hand, it squeaks, creaks or ticks, and the controller buzzes. A clear sound says "done". The wrong way or a locked thing answers too.
5. **Nothing superhuman.** What nobody could do bare-handed needs a tool that is found in the game: a crowbar for nailed boards, a wrench for a tight bolt.
6. **Letting go halfway loses nothing**, unless springing back is the point.
7. **On a normal screen** a click does the same movement by itself, visibly.

All of this is in the shared parts: `screw`, `crank`, `pry`, `tie`, `toolSpot` with `rub` or `strike`, `hinge` and `slider` with `heavy`, and things that are pulled loose. `web/BUILDING_AREAS.md` says how to use them.

## Things and places: continuity
Brian: "This is an inventory item game after all." "We need continuity when you travel from one location to another." "If I put the flashlight in the blue truck box, or whatever I put in there, it should still be in there."

1. **The backpack.** Let go of something behind a shoulder and it goes in. Grip an empty hand there, or press the left trigger, and it hangs open in front with everything to take. It holds story items and any loose thing up to 75 cm. The first pick-up explains it, in words before the eyes and by voice.
2. **Things stay where they are put**, in every area and after closing the page. What is in the player's hands comes along.
3. **The truck** stands beside the player on arrival at the campground, main street, the motel, the scout camp, the fire tower and Amos's place, with the same things in its bed and toolbox. Its tailgate comes down when the handle is pulled (`src/tailgate.ts`), and the toolbox is right behind it. It stays at Amos's place when the balloon leaves.
4. **No dead ends:** an area that needs an item has a spare for whoever left theirs behind.

## The story
**Wally Finch**† runs the channel "True-ish Tales". He is funny, curious and good with his hands. **His flaw: he exaggerates for views, so nobody believes him when it matters.** Two years ago he faked the "Moose Man" video and was found out. His boss **Dot**† gives him one last story: Crater Lake.

- **Act I.** Truck trouble on the way in, a pulse across the sky, and nobody believes him.
- **Act II.** A town where everybody is nice and nobody is curious. At night he sees something in the motel window. The only one who believes him is Amos, the old codger, who has the wrong explanation (vampires). The clues lead to the observatory and to a way in under the lake.
- **Act III.** The ring under the lake: the pods with captured people, and the machine that runs the town. He switches it off, and half the town stops.
- **Act IV.** The old beings let him choose: tell the world, or keep the secret.

**The flaw in play: tall or straight.** In about one conversation per area the player can answer *tall* (exaggerate) or *straight* (tell it as it was). Call `area.progress.tell('tall')` or `tell('straight')`. People react at once, tall answers get the funnier reaction, and neither blocks progress. The Elder counts them in area 16 and the endings refer to them. The choice at the end is always open.

| Mystery | First seen | Answer |
|---|---|---|
| The generator has run since 1958 with a dry tank | 1 | It runs on power leaking from the ring. The hermit used its noise to hide from the town's machine (14) |
| Pulse in the sky | 1 | The ring wakes up once in a generation, to move the starship (16) |
| People in the 1958 photo look the same today | 1, 4, 8 | They died long ago and were replaced (8, 15) |
| Theo's tent is empty | 3, 6 | He is in a pod (13), and walks free in 15 |
| The balloon tourist has waited for her tour since 1974 | 9 | Android (15). Nobody told her that the tour was over† |
| Marjorie takes off her hand to clean it | 5 | Android (15) |
| Green-blue light in the lake | 7 | The ring's roof (12) |
| An empty pod with Wally's name | 13 | It is for ending A (17) |
| Why nobody out there answers | 10 | They are already here, and hiding (16) |

## Order and progress
Story order is the area number. In Act II the player may walk freely between areas 3 to 8 through main street, but each area must also work when the player arrives by the debug menu, which sets everything from earlier areas. Exits, flags and carried items are fixed in `web/src/story.ts`.

Carried items: `wrench`, `flashlight`, `picnic_photo` (area 1), `bow`, `torch` (area 6), `glyph_sheet` (area 8). All six are already made, in `web/src/items`. Wally may lack one if the player left it behind, so an area that needs an item puts a spare of it in sight with `area.item(...)`, which does nothing when the player already has it.

---

**Whole story:** `npm run test:story` (in `web/`) plays it in one sitting in the simulated Quest 3, through the real changes of area, to both endings. It passed on 2026-12-22. Nothing here is `proven` until Brian has played it on the headset. Main street leads to Amos even if the motel has not been visited; he then skips his question about it.

## Act I: the road in

### 1. Roadside and abandoned house · `roadside`
**Status: playable**
- **Story:** A hazy late afternoon. The truck dies. Wally records his video diary, which tells his past: the Moose Man, the lost viewers, one last chance. His phone rings, and Dot is on it. He repairs the truck and gets in.
- **Puzzle:** Pull the red handle on the grille and lift the hood. One spark plug is cracked. Fit the wrench from the toolbox on it, loosen it stroke by stroke, spin it out with the fingers. The house is boarded up: pry the three boards off the door with the crowbar, which lies in the toolbox beside the wrench, or knock them off with the axe behind the house (it stays open from then on). A drawer has a plug that is too long. The right one is in a generator that is still running, though its tank is dry. Taking it out stops the noise and the light. Find the way out with the flashlight, put the plug in, close the hood, open the driver's door. With the truck repaired that is getting in: the screen goes black for a moment and the player sits at the wheel, in area 2, on the same spot.
- **Clues:** the hermit's note ("They do not like the noise"), the 1958 photo.
- **People:** Dot, by phone. **Tall or straight:** what he tells Dot about the breakdown.
- **Looks (2026-12-24):** finished artwork after `docs/art_reference`: gravel road, wheat, poles, the red crew-cab pickup, the shack with its tin roof. The door and the porch face south; the gable with the painted GO AWAY board faces the road. On the chopping block at the east side stands an axe that knocks the boards off the door and splits firewood on the block. All four truck doors open. The tins, oil cans, gas cans, cup, plate and pillow can be picked up, and the string beside the bulb puts the light out and on. The dipstick and the radiator cap come off and go back on, a wind chime hangs under the porch, and the drawer of the workbench holds a second wrench for whoever left theirs in the truck. The wind comes in gusts of three strengths that move and sound the chime, the wire and a weather vane; crickets and birds are heard around. The truck stands with its hazard lights on until the button on the dashboard is pressed. The axe stays stuck in the chopping block, the boards on the porch fall over when they are hit and break where the axe hits them (`breakBoards.ts`), and the generator and the washer bottle have caps to unscrew. The road is closed just past the green sign and 20 m the other way: Wally will not walk to the lake, nor home, and jokes about it. Brian's song opens the game and is over before the phone rings; the phone is answered with a touch or by pointing at it, from outside or from either front seat (`seats.ts`: with a door open, walk on into the truck, and walk toward the door to get out), and its ringing and Dot's voice come from the phone. Mist drifts along the hills with the wind. The areas after the lake road are still grey rooms, but the parked truck looks the same everywhere.

### 2. Lake road · `lake-road`
**Status: playable, with artwork and recorded nature sounds**
- **Story:** One drive from the shack of area 1 to Crater Lake, about five minutes in all (Brian, 2026-12-26: no visible change of scene). He turns the key, and the pulse crosses the sky; it first darkens the day, as in an eclipse, and his camera is still in the glove box. Then a minute through the wheat, while clouds come over the sun. The road does not want him to come. The forest lies under a pale sky; after the fallen tree it gets late, and he reaches the lake at dusk. Fun, not horror. Area 3 is at night.
- **Play:** The player sits in the truck (`player.ride`). A lever is the gas pedal: push for faster (7 m/s at most), pull to stop. The steering wheel can be grabbed and turned: the truck veers up to about 1.5 m to both sides, never off the road, and comes back to the ruts when the wheel is let go. The Meta button puts the driver straight in the seat again. The door has a silver handle inside: pull it, then push the door (`engine/parts/latch.ts`).
- **The start (`wheat.ts`):** the shack and all round it is what is left of area 1, exactly as the player left it, handed over while the screen is black (`areas/roadside/view.ts`); after a reload it is built again just to be looked at. Nothing in it can be touched, and the doors of the truck stay shut until the tree. The fields go on for 430 m to the edge of the forest. All of it is taken away 200 m into the forest. The mirrors take a new picture seven times.
- **The road:** 1267 m through the forest, made of pieces of 24 m that are taken away behind the truck and put down again in front (`loop.ts`). Every stretch of about 96 m has one strange thing (`omens.ts`, `signs.ts`): the 3-mile sign and a whisper; the 3-mile sign again, with the same bullet hole; thirteen crows; a bear warning that a bear has signed; the radio's 1958 weather report; a fire danger board whose arrow swings to extreme; the 3-mile sign that turns to "Turn back"; falling rocks, which fall; the tree; a road that may flood, with a gauge up to 17 feet; a speed limit that turns to 0; the 3-mile sign once more, with five pairs of eyes deep among the trees; "Turn back" that turns to "Welcome!".
- **Puzzle:** A fallen tree blocks the road beside a detour sign that points over the cliff. Its broken branch is a lever: wedge it under the trunk, use a rock as the pivot, and push down to send the tree over the cliff. It floats away down the river. A second look at the tree shows that it was sawn.
- **Radio (`radio.ts`):** it comes on with the engine. A DJ introduces a modern song; in the forest the station drifts through static to a 1958 announcer and a 1950s song. The knob sets the volume. Both songs are temporary.
- **The truck inside:** seats, console and door panels after Brian's pictures (`objects/truckSeats.ts`, `truckConsole.ts`, `doorPanel.ts`, all on the sheet of `tools/art/truck_inside.py`), a mirror and two fuzzy dice that swing as the truck moves (`objects/rearMirror.ts`). The same in every area with the truck.
- **Ends:** The lake opens up with the lit town, after Brian's picture `02.crater lake overview.jpeg`. A cheerful roadside man (`local`) waves without stopping his wave. **Sets** `pulse.seen`, `town.reached`.
- **Looks:** after the `02.` pictures in `docs/art_reference`. Same truck as in area 1; its cab is 15 % larger during the ride and its real size once the player is out. The lake is a plain model of its water, shores and island with Brian's picture projected on it from the driver's seat. The waving man is made from one picture with four views of him (`tools/art/waving_man.py`, `wavingMan.ts`): about 9,600 triangles on twelve bones; he waves his own right arm, breathes, blinks, and his beard moves when he speaks.
- **As built†:** The road is straight. The driver's door opens only at the tree, wherever the truck stops on its last 44 m: opening it fades to a place beside the truck, and opening it again puts the player back at the wheel. Set the boulder by the trunk, rest the tip of the branch on it under the trunk and push the other end down. The sawn stump is optional. What is thrown over the cliff comes back: things of the story to the backpack, the boulder and the branch to where they lay. At the lake the game moves to the campground by itself. No tall-or-straight answer here.

## Act II: the town

### 3. Campground · `campground`
**Status: playable, with artwork and recorded nature sounds**
- **Story:** Wally arrives late at night, tired, and has to check in before he can sleep; after the night it is a summer day. **Theo** (`camper`), a real traveller, is on his way to meet his girlfriend. He is messy, tired and funny. The Peabody family (`camper_dad`, `camper_mom`) is too friendly: same laugh, marshmallows that never brown, a tent with no sleeping bags.
- **At night†:** The front desk is empty and its bell, which is rung by slapping it, brings nobody. A note says that **Bev** (`owner`) went to fix a light, and to ask at the fire. Theo sends Wally to the washroom, where the lamp still flickers and Bev's radio lies. She calls on it: bring the guest book and a pen from the desk to the end of the dock. Lay the book on her crate and move the pen over the page. A pale ring glows and hums under the lake for half a minute. Fold back the cover of the bed in the canvas tent of site 1 to go to bed. Steps can be skipped by whoever finds Bev alone. Marks `checked_in` and `slept`; the area then loads again in daylight, with Wally in the tent. The locker and the road to town wait until morning.
- **Puzzle (in the morning, first pressure pad):** The bear-proof food locker opens only while the plate in front is loaded. Any heavy thing will do: stack firewood or a cooler on it. The Peabodys' cooler is far too light: it is empty. Inside is Theo's lost map, which shows the scout camp and the fire tower.
- **Tall or straight:** Theo asks if Wally has really seen a ghost. **Sets** `camper.met`, `campers.odd`.
- **As built†:** The layout follows Brian's map (`docs/art_reference/03.meteor-campsite-map.jpg`) at 0.14 m for each dot: office and truck in the north east, beach, dock and boat launch in the south east, trailers and cottages in the middle, tent sites 1 to 10 in the west, RV pads by the lake. All of it can be walked, except the private land in the south west and the water. The numbers are in `layout.json` and `things.json`.
- **The puzzle** is on sites 9 and 10. The plate wants 12 kg: Theo's cooler and one log, or four logs. The plate only frees the latch: the player twists the knob half a turn anticlockwise and lifts the heavy door. Unloading the plate drops and latches it again. `campers.odd` is set on taking the map. Once Theo has been met and the map taken, the player drives the truck into town or walks up the road past the MAIN STREET sign. Once `town.explored` is set, Theo's tent is empty and only his boots are left.
- **What works besides the puzzle†:** the screen door of the office, the bell and everything loose on its counter, a water tap at each hookup, two swings to push, horseshoes to throw at two stakes, the dock to walk on, tents to walk into. What is thrown into the lake splashes and comes back.
- **Second list (2026-12-26):** green and blue carts at the office and both waste places, missing-dog and missing-person posters, the wood stove of area 1, and 77 loose goods on the shelves (`goods.ts`: drawn as one until touched). Register, bell, pen cup and a rack with six maps on the counter; a pen let go over the cup slides in. The cottages whose keys are gone from the hooks (2 white, 5 blue) and three trailers have light in their windows (`litWindows.ts`: rooms that are only a shader), and an old song comes from one trailer. The moon with drifting clouds is `moon.ts`. Socks lie about and hang on a line, a lantern can be carried, and the canvas tents have doors (`camper.ts`).
- **The campfires (`fire.ts`)** burn whatever lies in them long enough: it catches after a second, chars, smokes and is gone after about 48 seconds. Metal and glass only get black. Another one is back in its old place as soon as nobody looks, so nothing of the story can be lost. A hand in the flames makes Wally call out, again and again until it is out.
- **The truck†** stands across the lot with its nose to the log. Its interior and running lights go off by themselves after 20 seconds, with a click, and its hot metal ticks for four minutes.
- **Night light (`night.ts`):** the same drawings as by day. The light of the lamps that never change is in one picture that `camp_ground.py` makes; four lights that move or flicker, the moon and the flashlight are worked out in the materials.
- **Sounds:** about 80 recordings. At night crickets, frogs, owls, loons and far coyotes take the place of the birds. Waves come from ten places along the shore, wind from the tree tops, each animal from its own tree, the sky or the lake, one at a time with quiet spells, and none again before nine others were heard.

### 4. Main street · `main-street`
**Status: playable**
- **Story:** The hub of Act II. Sunny, 1950s, spotless. Shop fronts: diner (**Peggy**), grocer (**Mr. Lindqvist**), sheriff (**Hale**). Golf carts pass on a fixed loop. Everybody has a bland excuse for the pulse: "Swamp gas", "The fair", "Lovely evening, though."
- **Puzzle:** Three questions in the notepad: What was the light? Who are they? Why is nobody old? Each person answers one badly. Show the 1958 photo to Peggy: she smiles for two seconds too long. The town clock stands still; push the stuck hand with a broom from the grocer's to set it going, and for one second everybody on the street stops too†.
- **Exits:** a signpost to the motel, campground, scout camp, fire tower and Amos's place. Once something is done there, its sign gets a tick.
- **Tall or straight:** the sheriff asks what he is doing in town. **Sets** `town.explored` after three conversations.
- **As built†:** The photo is held up to Peggy by hand. The broom stands by the grocer's door; three swings of its brush end at the stuck hand free the clock, each with a jolt and a squeak. Only the motel sign waits for the three conversations; the other signs always work, and a sign is ticked from that area's story flag. Golf carts and a strolling local stop for the clock's one second.

### 5. Motel · `motel`
**Status: playable**
- **As built†:** Check in with Marjorie, then pull the blanket up to make it night. Lift the chair off the rug, pull the rug (the dresser rides on it), turn the shutter bolt out with the wrench and then the fingers, pull the lamp chain, slide the shutter up. Lifting the receiver calls Dot, and the sheriff comes after the call. Then it is morning. Signposts lead to main street (always) and the scout camp (after the sheriff).
- **Story:** Room 6, the home base. **Marjorie** checks him in ("Checkout is whenever you stop asking"). At night, a light across the courtyard. Through the window he sees Marjorie take off her hand, clean it, and put it back. As in *Fright Night*, nobody believes him: Dot laughs, the sheriff comes, looks, and finds a very normal Marjorie.
- **Puzzle:** The view is blocked. Move the furniture (dresser on a rug, chair) and open the jammed shutter to see out without being seen: the room lamp must be off first. If the lamp is on, she waves.
- **Tall or straight:** the call to Dot. Straight sounds just as unlikely. **Sets** `motel.window_seen`.

### 6. Boy Scout camp and dock · `scout-camp`
**Status: playable**
- **Story:** Closed since 1961, in a hurry. Theo's hat lies on the dock.
- **Puzzle 1, bow:** The drawbridge is up. Take the bow from the archery hut and hit the lever on the far bank. Arrows that miss float back to the bank (`area.arrowReturn`).
- **Puzzle 2, fire:** Light the torch at the old gas lamp and burn the net that hangs over the boathouse window.
- **Puzzle 3, stacking:** Light through that window feeds a small solar plate, which keeps the lock shut. Stack crates until they cast the plate in shadow. Inside the cache: scout logbook, last page: "The new counsellors do not eat."
- **Gives** `bow`, `torch`. **Sets** `scout.bridge_down`, `scout.cache_open`.
- **As built†:** South of the creek: archery hut with the bow. North: gas lamp with the torch beside it, boathouse, dock with Theo's hat. Arrows that miss go back to the quiver (no picking up). The gas lamp is only a pilot light until the player turns its valve. The net covers the boathouse door and window; holding the lit torch to it for two seconds burns it, and lets you in. The sunbeam through the window is visible; three crates stacked in it (inside or out) block it for a second and the lock lets go; the player lifts the cache door by hand. Standing in the beam turns the lock light green, as a hint, but does not open it. Reading the logbook brings a call from Dot (tall or straight). The fire tower path opens once the cache is open; main street is always open.

### 7. Fire tower · `fire-tower`
**Status: playable**
- **Story:** Up in the fog, at dusk. From the top he sees rings of light under the lake, going round.
- **Puzzle:** The stairs are gone. Climb through a maze of ladders, platforms and crawl spaces inside the tower. Two of the ways are dead ends. It is dark: painted ranger marks only show in the flashlight's beam (`area.isLit`). At the top, turn the big searchlight to the lake.
- **Joke:** the ranger's logbook of increasingly rude notes to the person who took the stairs.
- **Sets** `lake.anomaly_seen`.
- **As built†:** Four ladders, two crawl gaps and two dead ends. The tower stands on a ridge. The lamp has a heavy switch, a brake wheel to turn most of a turn anticlockwise, and a red handle to haul it round. Ladders are climbed hand over hand and creak at every rung. A radio calls from town, and that is this area's tall or straight. The log is four pages. A spare flashlight is by the door.

### 8. Old Codger's place · `codger`
**Status: playable**
- **Story:** **Amos**, 84, the only old man in town. Garlic everywhere. He went to school with Peggy, who is still 25. He says vampires. In the photo he is the boy at the end. He names Wally's flaw: "You tell it bigger than it is. So when it is big, who comes?"
- **Puzzle (trap):** Every few minutes a "deputy" (`local`) patrols past and Amos will not talk. Build his trap: hold up the big crate with the stick, tie the string, put the bait (a parking ticket) under it, pull the string at the right time. The deputy sits in the crate, perfectly content, and says that everything is fine.
- **Tall or straight:** Amos asks what Wally saw at the motel, if Wally has been there. **Gives** `glyph_sheet` (his father found it in the mine). **Sets** `codger.trusts`.
- **By hand:** heave the heavy crate up, snap the stick under it, wind the string twice round the stick, tug the ticket out of the mailbox clip, yank the string.
- **As built†:** the deputy walks the public footpath through Amos's yard. Stick on the chopping block, string on the table, ticket on the mailbox. A crate left up with nothing under it drops after 12 s. A pull at the wrong moment puts the stick back on the block; the knot stays tied. The back gate opens once the glyph sheet is picked up; the front path leads back to town.

### 9. Balloon ride · `balloon`
**Status: playable**
- **Story:** The road to the observatory is "closed for painting". A tourist balloon stands ready. Wally borrows it without knowing how.
- **Puzzle:** Fly it (`player.ride`): burner lever for up, vent cord for down. Wind blows a different way at each height; read the smoke and flags. Untie the ropes and throw off sandbags to start. Halfway, use the anchor on its rope to hook the observatory's landing ring. Miss, and the air current carries the balloon round the same small loop back to try again. It never crashes.
- **Joke:** the `tourist` who is still in the basket and gives it two stars.
- **Sets** `balloon.landed`.
- **As built†:** Climb in and pull the gate shut, unwind three mooring ropes, tug three sandbags off the rim and drop them over the side, then pull the red burner lever. Winds: calm on the ground, 1 (red) east, 2 (yellow) north, 3 (blue) west; ribbons on small tethered balloons and a gauge in the basket use the same colours. The white cord lets heat out. The mountain is north and a bit east. The anchor is dropped over the side and catches the orange-and-white rail by itself when it passes close; then five turns of the winch wind the balloon down, and the player walks to the observatory door. Flying too far any way brings the loop, which returns to the field or to the way in. Warm air keeps the balloon off trees and slopes.
- **Comfort†:** the basket never tilts or turns, and speed changes gently. In the code the basket stands still and the world moves past it (not `player.ride`), so ropes, loose things and leaning over the rim work as on the ground.
- **Tall or straight:** the tourist asks if he has flown before. Her round-trip ticket is from June 1974.

### 10. Mountain observatory · `observatory`
**Status: playable**
- **Story:** **Dr. Okafor**, a real person, alone up here for years and glad to have company. The Drake equation: how many stars, how many with someone on them. Then Fermi: so where is everybody? One possible answer: "Hiding. We would be, if we had any sense."
- **Puzzle 1:** The Drake equation as a machine: put weights for each term on a balance and watch the number of lit stars in the dome change. There is no single right answer. Any filled balance opens the dome.
- **Puzzle 2, decoding:** The telescope points down, at the lake. In it are glyphs. Read them with the glyph sheet (`glyphWall`): `BEHIND THE FALLING STONE`. Turn the dials to match, and the map projector marks the hidden entrance.
- **Tall or straight:** she asks for his evidence. **Sets** `glyphs.decoded`, `entrance.located`.
- **As built†:** Balloon landing outside. Five cups on the balance (the two known terms are counted already); twelve weights in three sizes, carried and set in by hand, and the stars in the dome follow. A full balance brings her question, then the tall-or-straight evidence, which frees the dome wheel (two and a half turns). The telescope's focus wheel is sharp part-way and blurs again past it; the writing shows on a screen above the eyepiece. Three word dials click into notches, and a lever runs the map; a wrong phrase only draws a remark. A spare glyph sheet is on the desk. The mine trail gate (east) then opens.

### 11. Hidden entrance · `hidden-entrance`
**Status: playable**
- **Story:** An old mine above the lake. A skeleton in a scout leader's uniform with a last note.
- **Puzzle:** A boulder of 300 kg above a slope, and a wall that hums (`area.breakable`). Free the boulder: pull out the wedge, lever it with a beam, or let the ore cart hit it. All three work. The first try rolls past the wall into a pit†; set the rail switch or planks so that the slope leads to the wall. The boulder comes back by the winch.
- **Behind the wall:** a clean corridor with soft light. **Sets** `entrance.open`.
- **As built†:** the pit lies right in front of the wall, and two planks bridge it (one on the ground, one nailed to the powder shed). No rail switch. Steps lead out of the pit. Worked by hand: the wedge is tugged loose, the beam is fitted under the boulder and heaved, the brake lever is heavy, and the winch is cranked round four turns to haul the boulder back (wedge and cart reset too). One tall-or-straight answer, on the phone to Dot, after the wall breaks. The humming wall is the ring's service hatch. Since Brian's second test the wedge and the nailed plank need the crowbar.

## Act III: under the lake

### 12. Ring tunnel hub · `ring-hub`
**Status: playable**
- **Story:** A huge curved tunnel, warm, old and very advanced. The walls show people of many centuries who came to look, and one that is blank. Machines mend the walls and ignore Wally.
- **Puzzle 1, poking ball:** Through a grating, poke a ball with a staff along a trough. It falls into a bucket, whose weight lifts the first gate.
- **Puzzle 2, totems:** Three stands, three totems: frog, fish, deer. The order is on the wall in glyphs: `FISH FROG DEER`. It is the order in which life left the lake.
- **As built†:** the pictures end in a blank one (look at it for the tall or straight answer). The ball is in a cage with a slot for the staff. **By hand:** the staff is swung through the slot, and the ball clicks, ticks as it rolls and buzzes the hand. A totem snaps onto its stand loose and is twisted half a turn clockwise to seat it; twisting it back frees it. Puzzle 2 has a spare glyph sheet. Gate "SLEEPERS" (west) leads to the pods, gate "CONTROL" (east) to the core; either puzzle can be done first.
- **Sets** `hub.ball_solved`, `hub.totems_solved`. Gate 1 leads to the pods, gate 2 to the core.

### 13. Simulation pod chamber · `pods`
**Status: playable**
- **Story:** People asleep in glass pods, smiling. Each has a small screen with their dream: always a success. A pilot from 1944 gets a parade. Theo is marrying his girlfriend. One pod is empty and has a fresh label in glyphs: `WALLY`.
- **Puzzle:** It is dark. Follow the cables with the flashlight from Theo's pod to the right fuse. Pulling it does not wake him; it only shows a line: `WAKES WHEN THE TOWN SLEEPS`. That is the reason to go to the core.
- **Tone:** gentle and uneasy. The dreams must look like the start of ending A, so that the twist is fair. **Sets** `pods.seen`.
- **As built†:** Six pods in a dark hall, one cable each to a rack of six fuses by the core door. A fuse is twisted anticlockwise by hand, then pulled. A wrong one disturbs that sleeper's screen; push it back and twist it home. Theo's fuse opens the core door after the tall-or-straight video diary. Every dream has the same front row (Ed, Bea and Lou). The empty pod has `WALLY` in glyphs and starts "True-ish Tales Live" as he passes, with Dot saying she always believed him: ending A should repeat both. A spare flashlight is by the south door.

### 14. Android control core · `core`
**Status: playable**
- **Story:** One machine speaks for the whole town, with everybody's cheerful phrases (`machine`). It is polite, and a bit sad. "They asked us to look after things."
- **Puzzle:** Five pads and five weights shaped like townspeople: sheriff, grocer, waitress, clerk, and the boy Amos. Order them by the year each was replaced, from the dates on the wall painting. Amos has no date: he goes last. Then the shutdown lever comes up. Pull it with both hands.
- **Tall or straight:** the core asks what he will tell people. **Sets** `androids.off`.
- **As built†:** Five stands in a row, FIRST to LAST. A figure clicks onto a stand and holds until pulled off. Years on the wall: Sheriff Hale 1958, Peggy 1961, Mr. Lindqvist 1967, Marjorie 1974, Amos none. A wrong full row turns the lamps amber; from the second miss the core says how many are right. The lever rises with two grips: it only moves while both hands pull round and down, and it squeaks and buzzes as it moves and clanks at each tooth (one click on a normal screen); one hand or a locked lever answers with a groan or thud. The core asks its question before the lever unlocks. It also explains the generator mystery.

### 15. Town after the shutdown · `aftermath`
**Status: playable**
- **Story:** Main street at dawn, silent. Peggy stands with the coffee pot, tipped over. Golf carts roll to a stop. The Peabodys sit with their marshmallows. Theo stumbles out of the lake, awake. Amos finds Peggy: he now knows that she died in 1961. This is the saddest scene. No jokes until Theo speaks.
- **Play:** No hard puzzle. Walk, look, and tick off in the notepad who was a robot and who is a person: real are Amos, Theo and Dr. Okafor. Amos asks for one thing: help him sit Peggy down and close her eyes.
- **Shut people down** with `character.shutDown()`. **Ends** when the lake lights up and a stair opens in the dock. **Sets** `robots.known`.
- **As built†:** By hand: take the coffee pot out of Peggy's grip, draw the chair out behind her, ease her down into it, and draw your hand down over her face to close her eyes. Look in on the grocer, sheriff, Marjorie, the Peabodys and the deputy; Dr. Okafor calls on the sheriff's radio; Theo walks out of the lake after Peggy is at rest, with this area's tall or straight. The notepad gets a line for each person. When all are done the lake lights and the stair opens at the end of a dock on main street.

## Act IV: the choice

### 16. Inner sanctuary · `sanctuary`
**Status: playable**
- **Story:** The old beings: tall, slow, kind reptiles. **The Elder** and **the Keeper**. They were here before us and saw what happens to what we find. The town was their fence. They explain the pulse (the ship wakes) and count Wally's tall and straight answers.
- **Puzzle:** One small one: to be heard, he has to put something true on the scale. He can put down the camera, the photo or the notepad. Only when he puts down the camera, so that nobody will ever see proof, do they answer him.
- **Choice:** two levers, always both open: **send the video** or **keep the secret**. **Sets** `choice.made`, and `choice.expose` for the first.
- **As built†:** He walks in and they speak. His tall or straight is "why did you come?", then two piles of stones and a board show the count (a total of one or none has its own line). The Keeper has seen the Moose Man video, and cried. His camera, notepad and photo lie on a stone table. A thing put on the scale clicks into place and pulls off again, and only the camera makes them answer; it then stays there. The two choice levers are heavy and pulled toward you, squeak and buzz as they move, and stay locked until the offer is made. A third, warm seat is not explained.

### 17. Two endings · `endings`
**Status: playable**
- **Ending A, false fame** (`choice.expose`): A TV studio. The `host`, cheers, a counter of viewers that only goes up, Dot in tears: "I always believed you." Every line he told tall comes back as true. The player can pick up awards. Then details repeat: the same three faces in the audience, a marshmallow that never browns. A flicker. Through the studio wall, the glass of the pod. The last view is from inside, with the label `WALLY`.
- **Ending B, the starship** (not `choice.expose`): He records a last video: "I went to Crater Lake. Nice people. Nothing to see." The first time he makes a story *smaller* than it was. Then the ship rises through the ring, and the player pulls the last lever. The lake, the earth, the Milky Way, and a dark sky that is not empty.
- **Both:** a short closing screen with the number of tall and straight answers. **Sets** `game.finished`.
- **As built†:** One area, two scenes, picked by the lever in 16. The closing screen offers "See the other ending", so both can be played in one sitting (the debug menu alone always gives B).
  - **A, false fame:** Pick up an award. Toast a marshmallow by holding it in the flame: it never browns, Ed, Bea and Lou repeat, and the set flickers. Pull back the curtain, then wipe the fogged glass with Dot's handkerchief. Then he is inside the pod. The "confirmed true" board lists what he actually claimed each time he told it tall; if he never did, only the Moose Man.
  - **B, the starship:** On a stone disc in the lake, click the camera onto the tripod, turn the knob under it once round, twist off the lens cap and pull it away. After the video the disc turns out to be the ship and the lake drops away. Pull the last heavy lever: lake, earth, Milky Way, and other lights.


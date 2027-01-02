import type { Look, PropLook, V3 } from './area';
import { interlude, STORY, storyArea, storyNumber, type AreaId, type StoryFlag } from '../story';

const KEY = 'crater-lake-progress';
const JUNK = 'loose:';

/** How a loose object was made, so that it can be made again in another area. */
export interface Made {
  look: Omit<PropLook, 'parent'>;
  parts: Omit<Look, 'parent'>[];
  page?: { text: string; handwritten: boolean };
  tip?: V3;
  label?: string;
}

/** Something that lies somewhere: a carried item by its name, or a loose object by how it was made. */
export interface Thing {
  cab?: boolean;
  secured?: number;
  item?: string;
  made?: Made;
  at: V3;
  turn: [number, number, number, number];
}

export interface Note { id: string; text: string; done: boolean; }

interface Saved {
  area: AreaId;
  flags: string[];
  sack: string[];
  notes: Note[];
  /** Times Wally stretched the truth, and times he told it straight. The final choice looks back on this. */
  tall: number;
  straight: number;
  /** What he claimed when he told it tall, for ending A to make true. */
  boasts: string[];
  /** What the player put down, by area. */
  left: Record<string, Thing[]>;
  /** What lies in the bed of the truck and in its toolbox. It goes where the truck goes. */
  truck: Thing[];
  /** Loose objects in the backpack, by their name in `sack`. */
  loose: Record<string, Made>;
  /** What was in the player's hands, for when the page is closed meanwhile. */
  hands: string[];
  /** Lasting changes to places, such as a door that was broken open, and hints that are no longer needed. */
  marks: string[];
}

const fresh = (): Saved => ({ area: 'roadside', flags: [], sack: [], notes: [], tall: 0, straight: 0, boasts: [], left: {}, truck: [], loose: {}, hands: [], marks: [] });

/** Everything that is remembered between areas and between visits to the page. */
export class Progress {
  private saved = fresh();
  private written = '';

  constructor(private flagChanged?: (flag: StoryFlag, on: boolean) => void) {
    try {
      this.saved = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
      if (this.saved.area !== 'test-room' && !storyArea(this.saved.area)) this.saved = fresh();
      this.packHands();
    } catch { /* private window, or notes from an older version */ }
  }

  get area() { return this.saved.area; }
  get sack(): readonly string[] { return this.saved.sack; }
  get notes(): readonly Note[] { return this.saved.notes; }
  get tall() { return this.saved.tall; }
  get straight() { return this.saved.straight; }
  /** Whether there is a story to go on with. */
  get begun() {
    const { area, flags, sack, notes, hands, marks } = this.saved;
    return area !== 'roadside' || [flags, sack, notes, hands, marks].some((list) => list.length > 0);
  }
  get boasts(): readonly string[] { return this.saved.boasts; }

  has(flag: StoryFlag) { return this.saved.flags.includes(flag); }

  set(flag: StoryFlag, on = true) {
    if (this.has(flag) !== on) this.flagChanged?.(flag, on);
    this.saved.flags = this.saved.flags.filter((f) => f !== flag);
    if (on) this.saved.flags.push(flag);
    this.save();
  }

  enter(area: AreaId) {
    this.saved.area = area;
    this.save();
  }

  putInSack(item: string) {
    if (!this.saved.sack.includes(item)) this.saved.sack.push(item);
    this.save();
  }

  takeFromSack(item: string) {
    this.saved.sack = this.saved.sack.filter((i) => i !== item);
    delete this.saved.loose[item];
    this.save();
  }

  // --- Where things are ---------------------------------------------------------------------------------------------

  leftIn(area: AreaId): readonly Thing[] { return this.saved.left[area] ?? []; }
  get truck(): readonly Thing[] { return this.saved.truck; }
  looseIn(key: string): Made | undefined { return this.saved.loose[key]; }

  /** Whether an item has been put down somewhere: in this area, or anywhere at all, the truck included. */
  isLeft(item: string, area?: AreaId) {
    const things = area ? this.leftIn(area) : [...Object.values(this.saved.left).flat(), ...this.saved.truck];
    return things.some((t) => t.item === item);
  }

  /** Remembers where everything is now. Without `truck`, what lies in the truck stays as it was. */
  keep(area: AreaId, now: { left: Thing[]; truck?: Thing[]; hands: string[]; loose: Record<string, Made>; stockedTruck?: boolean }) {
    this.saved.left[area] = now.left;
    if (now.truck) this.saved.truck = now.truck;
    this.saved.hands = now.hands;
    this.saved.loose = now.loose;
    if (now.stockedTruck && !this.marked('truck.contents')) this.saved.marks.push('truck.contents');
    this.save();
  }

  /** What is in the hands goes in the backpack. */
  packHands() {
    for (const item of this.saved.hands) if (!this.saved.sack.includes(item)) this.saved.sack.push(item);
    this.saved.hands = [];
    this.save();
  }

  /** Puts a loose object in the backpack. Returns the name it has there. */
  putLoose(made: Made): string {
    let number = 1;
    while (this.saved.loose[JUNK + number]) number++;
    this.saved.loose[JUNK + number] = made;
    this.putInSack(JUNK + number);
    return JUNK + number;
  }

  marked(mark: string) { return this.saved.marks.includes(mark); }
  mark(mark: string) {
    if (this.marked(mark)) return;
    this.saved.marks.push(mark);
    this.save();
  }

  /** Adds a line to the notepad. Returns false when it was there already. */
  note(id: string, text: string): boolean {
    if (this.saved.notes.some((n) => n.id === id)) return false;
    this.saved.notes.push({ id, text, done: false });
    this.save();
    return true;
  }

  check(id: string): boolean {
    const note = this.saved.notes.find((n) => n.id === id);
    if (!note || note.done) return false;
    note.done = true;
    this.save();
    return true;
  }

  /** Remembers whether Wally exaggerated or told it as it was. */
  tell(how: 'tall' | 'straight', claim?: string) {
    this.saved[how]++;
    if (how === 'tall' && claim && !this.saved.boasts.includes(claim)) this.saved.boasts.push(claim);
    this.save();
  }

  /** Pretends that everything before this area has been played and nothing after it. Used by the debug menu. */
  assume(area: AreaId) {
    const scene = interlude(area);
    const number = storyNumber(scene?.after ?? area);
    if (!number) return;
    const before = STORY.filter((a) => a.number < number);
    this.saved = { ...fresh(), area, flags: before.flatMap((a) => [...a.sets]), sack: before.flatMap((a) => [...a.gives]) };
    this.save();
  }

  /** Undoes what was done and found in one area, so that it can be played again. */
  forget(area: AreaId) {
    const { sets = [], gives = [] } = storyArea(area) ?? {};
    this.saved.flags = this.saved.flags.filter((f) => !sets.includes(f));
    const other = (t: Thing) => !gives.includes(t.item ?? '');
    this.saved.sack = this.saved.sack.filter((i) => !gives.includes(i));
    this.saved.left = Object.fromEntries(Object.entries(this.saved.left).map(([id, things]) => [id, things.filter(other)]));
    this.saved.truck = this.saved.truck.filter(other);
    this.saved.marks = this.saved.marks.filter((m) => !m.startsWith(`${area}.`));
    this.saved.notes = this.saved.notes.filter((n) => !n.id.startsWith(`${area}.`));
    this.save();
  }

  startOver() {
    this.saved = fresh();
    this.save();
  }

  private save() {
    const text = JSON.stringify(this.saved);
    if (text === this.written) return;
    this.written = text;
    try { localStorage.setItem(KEY, text); } catch { /* private window */ }
  }
}

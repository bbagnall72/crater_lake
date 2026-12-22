import { STORY, storyArea, type AreaId, type StoryFlag } from '../story';

const KEY = 'crater-lake-progress';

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
}

const fresh = (): Saved => ({ area: 'roadside', flags: [], sack: [], notes: [], tall: 0, straight: 0, boasts: [] });

/** Everything that is remembered between areas and between visits to the page. */
export class Progress {
  private saved = fresh();

  constructor() {
    try {
      this.saved = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
      if (this.saved.area !== 'test-room' && !storyArea(this.saved.area)) this.saved = fresh();
    } catch { /* private window, or notes from an older version */ }
  }

  get area() { return this.saved.area; }
  get sack(): readonly string[] { return this.saved.sack; }
  get notes(): readonly Note[] { return this.saved.notes; }
  get tall() { return this.saved.tall; }
  get straight() { return this.saved.straight; }
  get boasts(): readonly string[] { return this.saved.boasts; }

  has(flag: StoryFlag) { return this.saved.flags.includes(flag); }

  set(flag: StoryFlag, on = true) {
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
    const number = storyArea(area)?.number;
    if (!number) return;
    const before = STORY.filter((a) => a.number < number);
    this.saved = { ...fresh(), area, flags: before.flatMap((a) => [...a.sets]), sack: before.flatMap((a) => [...a.gives]) };
    this.save();
  }

  /** Undoes what was done and found in one area, so that it can be played again. */
  forget(area: AreaId) {
    const { sets = [], gives = [] } = storyArea(area) ?? {};
    this.saved.flags = this.saved.flags.filter((f) => !sets.includes(f));
    this.saved.sack = this.saved.sack.filter((i) => !gives.includes(i));
    this.saved.notes = this.saved.notes.filter((n) => !n.id.startsWith(`${area}.`));
    this.save();
  }

  startOver() {
    this.saved = fresh();
    this.save();
  }

  private save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.saved)); } catch { /* private window */ }
  }
}

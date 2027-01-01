const KEY = 'crater-lake-settings';

/** What the player has chosen for good, whatever story is played. */
class Settings {
  /** The words of whoever speaks, also on the radio, are written out. */
  captions = true;
  fps = false;
  footsteps = true;
  batterySaver = false;
  hands = true;
  turn = 30;

  constructor() {
    try { Object.assign(this, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* private window */ }
  }

  set(change: Partial<Pick<Settings, 'captions' | 'fps' | 'footsteps' | 'batterySaver' | 'hands' | 'turn'>>) {
    Object.assign(this, change);
    try { localStorage.setItem(KEY, JSON.stringify(this)); } catch { /* private window */ }
  }
}

export const settings = new Settings();

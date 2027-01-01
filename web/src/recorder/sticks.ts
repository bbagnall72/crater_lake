import type { Hand } from '../engine/hand';

/** Milliseconds within which the clicks of two thumbs count as one, and after which the next such click counts. */
const [TOGETHER, AGAIN] = [500, 900];

/** Both thumbsticks clicked: recording starts or stops. Nobody presses two sticks in the same frame, or holds both down for long. */
export class StickClicks {
  private down = [false, false];
  private at = [-Infinity, -Infinity];
  private combined = false;
  private toggledAt = -Infinity;
  private crouchedAt = -Infinity;

  constructor(
    private toggle: () => void,
    private mark: (hand: Hand) => void,
    private crouch: (hand: Hand) => void,
  ) {}

  reset() {
    this.down = [false, false];
    this.at = [-Infinity, -Infinity];
    this.crouchedAt = -Infinity;
    this.combined = false;
  }

  update(left: Hand, right: Hand) {
    const now = performance.now();
    const hands = [left, right];
    const down = hands.map((hand) => !!hand.source?.gamepad?.buttons[3]?.pressed);
    const was = this.down;
    this.down = down;
    down.forEach((pressed, i) => { if (pressed && !was[i]) this.at[i] = now; });
    const pressedNow = down.some((pressed, i) => pressed && !was[i]);
    if (pressedNow && (down[0] && down[1] || Math.abs(this.at[0] - this.at[1]) < TOGETHER)) {
      this.combined = true;
      if (now - this.crouchedAt < TOGETHER) this.crouch(right); // the right thumb was up again before the left one came
      this.crouchedAt = -Infinity;
      if (now - this.toggledAt < AGAIN) return;
      this.toggledAt = now;
      this.toggle();
      return;
    }
    if (!this.combined) {
      if (was[0] && !down[0] && left.source && now - this.at[0] < 1000) this.mark(left);
      if (was[1] && !down[1] && right.source) {
        this.crouchedAt = now;
        this.crouch(right);
      }
    }
    if (!down[0] && !down[1]) this.combined = false;
  }
}

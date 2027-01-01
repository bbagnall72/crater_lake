import type { Hand } from '../engine/hand';

export class StickClicks {
  private leftDown = false;
  private rightDown = false;
  private leftAt = 0;
  private togetherAt: number | null = null;
  private combined = false;
  private toggled = false;

  constructor(
    private toggle: () => void,
    private mark: (hand: Hand) => void,
    private crouch: (hand: Hand) => void,
  ) {}

  reset() {
    this.leftDown = this.rightDown = this.combined = this.toggled = false;
    this.togetherAt = null;
  }

  update(left: Hand, right: Hand) {
    const leftDown = !!left.source?.gamepad?.buttons[3]?.pressed;
    const rightDown = !!right.source?.gamepad?.buttons[3]?.pressed;
    if (!leftDown && !rightDown && !this.leftDown && !this.rightDown) return;
    const now = performance.now();
    if (leftDown && !this.leftDown) this.leftAt = now;
    if (leftDown && rightDown) {
      this.combined = true;
      this.togetherAt ??= now;
      if (!this.toggled && now - this.togetherAt >= 1000) {
        this.toggled = true;
        this.toggle();
      }
    } else {
      this.togetherAt = null;
      if (!this.combined) {
        if (left.source && this.leftDown && !leftDown && now - this.leftAt < 1000) this.mark(left);
        if (right.source && this.rightDown && !rightDown) this.crouch(right);
      }
    }
    this.leftDown = leftDown;
    this.rightDown = rightDown;
    if (!leftDown && !rightDown) this.reset();
  }
}

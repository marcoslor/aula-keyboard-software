/**
 * Reads swipes out of wheel events. A trackpad goes on sending them for a second
 * or more after the fingers have left, so one swipe is one step however long it
 * coasts, and the next swipe counts even if the last is still coasting.
 */

/** How far to swipe for a step, in pixels. */
export const STEP = 60;
/** Nothing for this long, and whatever comes next is a new swipe. */
export const REST = 130;
/** A swipe can waver at the start, so it isn't taken for two. */
const SETTLE = 220;

export class Swipes {
  private sum = 0;
  private last = -Infinity;
  /** When the swipe under way made its step, if it did. */
  private stepped: number | null = null;
  private way = 0;
  private peak = 0;
  private low = 0;

  /** Where it has got to, −1 to 1, and whether that made a step. `notch` is a click of a mouse's wheel. */
  feed(by: number, now: number, notch = false): { at: number; step: -1 | 0 | 1 } {
    if (!by) return { at: this.at, step: 0 };
    const size = Math.abs(by);
    const fresh = now - this.last > REST;
    this.last = now;
    if (fresh || (this.stepped !== null && this.again(by, size, now))) this.start();
    if (this.stepped !== null) {
      // Fingers speed up and slow down, and after them it only slows down.
      if (size > this.peak) this.peak = this.low = size;
      this.low = Math.min(this.low, size);
      return { at: 0, step: 0 };
    }
    // Changing one's mind halfway starts over.
    if (Math.sign(by) !== Math.sign(this.sum)) this.sum = 0;
    this.sum += notch && fresh ? Math.sign(by) * STEP : by;
    if (Math.abs(this.sum) < STEP) return { at: this.at, step: 0 };
    this.stepped = now;
    this.way = Math.sign(by);
    this.peak = this.low = size;
    return { at: 0, step: this.way as -1 | 1 };
  }

  start(): void {
    this.sum = 0;
    this.stepped = null;
  }

  private get at(): number {
    return this.sum / STEP;
  }

  private again(by: number, size: number, now: number): boolean {
    // Coasting never turns around. A pixel or two can be a finger lifting.
    if (Math.sign(by) !== this.way) return size > 2;
    return now - this.stepped! > SETTLE && this.low < this.peak * 0.6 && size > this.low * 1.6 + 3;
  }
}

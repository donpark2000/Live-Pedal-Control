// The screen with ten patches: which ten it shows, and whether it's in front of the one for
// editing a patch. Looking at another ten changes no sound. The ten with the patch that plays
// come back by themselves when the patch changes, here or on the pedal.

const TENS = 10; // 00-09 to 90-99

export class Tens {
  constructor() { this.reset(); }

  /** As after Connect: the ten patches first. */
  reset() {
    this.isOpen = true;
    this.ten = 0;
    this.slot = null; // the patch it last went along with
  }

  /** @param {number | null} slot the patch that plays; null while not known */
  follow(slot) {
    if (slot === null || slot === this.slot) return;
    this.slot = slot;
    this._toPatch();
  }

  turn(by) { this.ten = (this.ten + by + TENS) % TENS; }

  /** To editing the patch, or back: then at the ten with the patch that plays. */
  toggle() {
    this.isOpen = !this.isOpen;
    if (this.isOpen && this.slot !== null) this._toPatch();
  }

  get slots() { return Array.from({ length: 10 }, (_, i) => this.ten * 10 + i); }

  _toPatch() { this.ten = Math.floor(this.slot / 10); }
}

const NUMBER_ROOM = 22; // the patch's number, above its name

/**
 * The size for the names on the buttons, in px: the same for all, so that the widest just fits on one line.
 * @param button {width, height} inside a button's border
 * @param widest the width of the widest name at 100 px, with a space at each end
 */
export function nameSize({ width, height }, widest) {
  const size = Math.min((width / widest) * 100, (height - NUMBER_ROOM) / 1.15);
  return Math.max(10, Math.floor(size * 2) / 2);
}

export const twoDigits = (slot) => String(slot).padStart(2, "0");

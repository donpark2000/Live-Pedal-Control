// Which module's settings are shown. The developer's rule (2026-12-29): the one turned on last,
// here or on the pedal, as settings are changed while listening. Arrows reach the others that
// are on. Never one that makes no sound, and nothing changes under a finger on the slider.

const heard = (m) => m.on && !m.blocked;

export class Selection {
  constructor() {
    this.bit = null;
    this.held = false; // a finger is on the slider
    this._newPatch(null);
  }

  _newPatch(slot) {
    this.slot = slot;
    this.shown = []; //       modules shown in this patch, the latest last
    this.focus = new Map(); // module -> the setting its slider was on
    this.was = null;
  }

  /** @param {{bit: number, on: boolean, blocked: boolean}[] | null} modules in the screen's order; null while not known */
  update(slot, modules) {
    if (!modules) return;
    const fresh = slot !== this.slot;
    if (fresh) this._newPatch(slot);
    this.modules = modules;
    const turnedOn = this.was ? modules.filter((m) => heard(m) && !this.was.has(m.bit)) : [];
    this.was = new Set(modules.filter((m) => m.on).map((m) => m.bit));
    if (this.held && !fresh) return;
    if (turnedOn.length) this._show(turnedOn.at(-1).bit);
    else if (!this._isHeard(this.bit)) this.bit = this.shown.findLast((b) => this._isHeard(b)) ?? modules.find(heard)?.bit ?? null;
  }

  /** To the next module that is on, or the one before. */
  move(by) {
    const on = this.reachable();
    if (on.length) this._show(on[(on.indexOf(this.bit) + by + on.length) % on.length]);
  }

  reachable() { return (this.modules ?? []).filter(heard).map((m) => m.bit); }

  _isHeard(bit) { return this.modules.some((m) => m.bit === bit && heard(m)); }

  _show(bit) {
    this.shown = [...this.shown.filter((b) => b !== bit), bit];
    this.bit = bit;
  }
}

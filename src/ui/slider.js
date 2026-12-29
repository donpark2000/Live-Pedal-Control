// A slider that is one wide bar. It moves by how far the finger moves, from the number it
// shows: just touching it changes nothing, so the sound never jumps.

import { el } from "./touch.js";

/** Where a finger `dx` pixels from where it came down puts the value. */
export const slideTo = (from, dx, width, min, max) => from + (dx / Math.max(1, width)) * (max - min);

export class Slider {
  /** @param about {name, min, max, step, text(value), change(value), hold(held)} */
  constructor(about) {
    this.about = about;
    this.fill = el("i");
    this.number = el("span");
    this.element = el("div", { className: "slider", tabIndex: 0 }, this.fill, el("span", { textContent: about.name }), this.number);
    const set = (k, v) => this.element.setAttribute(k, v);
    set("role", "slider");
    set("aria-label", about.name);
    set("aria-valuemin", about.min);
    set("aria-valuemax", about.max);
    this.from = null;
    this.enable(true);
    const e = this.element;
    e.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0 || !this.enabled || this.from) return;
      this.from = { id: ev.pointerId, x: ev.clientX, value: this.value };
      try { e.setPointerCapture(ev.pointerId); } catch { /* a made-up event, in a test */ }
      about.hold(true);
    });
    e.addEventListener("pointermove", (ev) => {
      if (this.from?.id === ev.pointerId) about.change(slideTo(this.from.value, ev.clientX - this.from.x, e.clientWidth, about.min, about.max));
    });
    for (const end of ["pointerup", "pointercancel", "lostpointercapture"]) e.addEventListener(end, (ev) => { if (this.from?.id === ev.pointerId) this.letGo(); });
    e.addEventListener("keydown", (ev) => {
      const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[ev.key];
      if (!by) return;
      ev.preventDefault();
      this.step(by);
    });
  }

  step(by) { if (this.enabled) this.about.change(this.value + by * this.about.step); }

  /** Whatever the finger does next is no longer for this slider. */
  letGo() {
    if (!this.from) return;
    this.from = null;
    this.about.hold(false);
  }

  enable(enabled) {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    this.element.setAttribute("aria-disabled", String(!enabled));
    if (!enabled) this.letGo();
  }

  show(value) {
    if (value === this.value) return;
    this.value = value;
    const { min, max, text } = this.about;
    const place = (v) => (100 * (Math.min(max, Math.max(min, v)) - min)) / (max - min);
    const zero = place(0); // -50 to 50 fills from the middle
    this.fill.style.left = `${Math.min(zero, place(value))}%`;
    this.fill.style.width = `${Math.abs(place(value) - zero)}%`;
    this.fill.classList.toggle("down", value < 0);
    this.number.textContent = text(value);
    this.element.setAttribute("aria-valuenow", value);
    this.element.setAttribute("aria-valuetext", text(value));
  }
}

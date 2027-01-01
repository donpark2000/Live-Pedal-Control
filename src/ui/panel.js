// The settings of one module: a tile with a number for each, and one big slider for the
// tile in focus. A setting with a few choices changes at a touch, and leaves the slider alone.

import { isLocked, valueText } from "../core/effects.js";
import { nameOf } from "../core/gp50.js";
import { Slider } from "./slider.js";
import { el, onTouch } from "./touch.js";

export class Panel {
  /** @param at the page's elements: {panel, which, effect, restore, settings, before, after} */
  constructor({ at, live, selection, hold, redraw }) {
    Object.assign(this, { at, live, selection, hold, redraw });
    this.key = "";
    this.slider = null;
    this.tiles = [];
    onTouch(at.before, () => this._move(-1));
    onTouch(at.after, () => this._move(1));
    at.restore.onclick = () => live.restoreEffect(selection.bit); // on letting go, as in the list of effects
  }

  _move(by) {
    this.slider?.letGo();
    this.selection.move(by);
    this.redraw();
  }

  draw() {
    const { live, selection: { bit }, at } = this;
    at.panel.classList.toggle("away", !live.ready);
    this.slider?.enable(live.ready);
    if (!live.ready) return; // what was there stays, greyed
    at.panel.classList.toggle("empty", bit === null);
    if (bit === null) {
      this.slider?.letGo();
      this.key = "";
      return;
    }
    const { code, name, settings } = live.effect(bit);
    const values = live.values(bit);
    const locked = settings.map((s) => isLocked(s, values));
    const key = [live.shownSlot, bit, code, ...locked].join();
    if (key !== this.key) {
      this.key = key;
      this._build(bit, settings, locked);
    }
    at.which.textContent = nameOf(bit);
    at.effect.textContent = name;
    at.restore.hidden = !live.canRestore(bit);
    at.before.disabled = at.after.disabled = this.selection.reachable().length < 2;
    for (const t of this.tiles) t.show(values);
    if (this.focus) this.slider.show(values[this.focus.pos]);
  }

  _build(bit, settings, locked) {
    this.slider?.letGo();
    this.slider = this.focus = null;
    this.big = el("div", { id: "big" });
    this.tiles = settings.map((s, i) => {
      const number = el("b");
      const tile = el("button", { className: "tile" }, el("small", { textContent: s.name }), number);
      const show = (values) => { number.textContent = valueText(s, values[s.pos]); };
      if (locked[i]) {
        tile.disabled = true;
        tile.classList.add("locked");
        tile.setAttribute("aria-label", `${s.name}: change it on the pedal`);
        return { s, tile, show: s.isSync ? show : () => { number.textContent = "synced"; } };
      }
      if (s.choices) {
        tile.classList.add("choice");
        onTouch(tile, () => this.live.change(bit, s.pos, (Math.round(this.live.values(bit)[s.pos]) + 1) % s.choices.length));
        return { s, tile, show: (values) => { show(values); tile.classList.toggle("set", values[s.pos] >= 0.5); } };
      }
      onTouch(tile, () => { this._take(bit, s); this.redraw(); });
      return { s, tile, show, slides: true };
    });
    const sliding = this.tiles.filter((t) => t.slides);
    const first = sliding.find((t) => t.s.pos === this.selection.focus.get(bit)) ?? sliding[0];
    if (first) this._take(bit, first.s);
    this.at.settings.replaceChildren(...this.tiles.map((t) => t.tile), this.big);
  }

  /** Gives the slider to a setting. It starts at the setting's present number. */
  _take(bit, s) {
    if (this.focus === s) return;
    this.slider?.letGo();
    this.focus = s;
    this.selection.focus.set(bit, s.pos);
    for (const t of this.tiles) t.tile.classList.toggle("focus", t.s === s);
    this.slider = new Slider({ name: s.name, min: s.min, max: s.max, step: s.step, text: (v) => valueText(s, v), change: (v) => this.live.change(bit, s.pos, v), hold: (held) => this.hold("setting", held) });
    const step = (sign, by) => onTouch(el("button", { textContent: sign, ariaLabel: `${s.name} ${by > 0 ? "up" : "down"} one step` }), () => this.slider.step(by));
    this.big.replaceChildren(step("−", -1), this.slider.element, step("+", 1));
  }
}

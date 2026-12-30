// The popup to choose another effect from, for the module whose settings are shown. It covers
// everything but those settings, so they can be changed while comparing, and the patch can't
// be changed by accident.

import { nameOf } from "../core/gp50.js";
import { el } from "./touch.js";

export class Chooser {
  /** @param at the page's elements: {name, chooser, title, said, own, done, list, play} */
  constructor({ at, live, selection, redraw }) {
    Object.assign(this, { at, live, selection, redraw });
    this.isOpen = false;
    this.key = "";
    this.tiles = [];
    // All on letting go, not on touching: a finger that scrolls the list chooses nothing.
    at.name.onclick = () => this._open(!this.isOpen);
    at.done.onclick = () => this._open(false);
    at.own.onclick = () => live.restoreEffect(selection.bit);
    // Opened, or the tablet turned: the rows are others, so find the present effect again.
    new ResizeObserver(() => { if (this.isOpen) this._scrollTo(this.tiles.find((t) => t.tile.ariaPressed === "true")?.tile); }).observe(at.list, { box: "border-box" });
  }

  _open(open) {
    this.isOpen = open;
    this.key = "";
    this.redraw();
  }

  draw() {
    const { at, live, selection: { bit } } = this;
    if (!live.ready || bit === null) this.isOpen = false; // another patch, or the connection went
    at.chooser.hidden = !this.isOpen;
    at.play.classList.toggle("choosing", this.isOpen);
    if (!live.ready || bit === null) return;
    const choices = live.choices(bit);
    at.name.disabled = !this.isOpen && choices.length < 2;
    at.name.setAttribute("aria-expanded", String(this.isOpen));
    if (!this.isOpen) return;
    const now = live.effect(bit).code;
    const key = [bit, ...choices.map((c) => c.code)].join();
    const isNew = key !== this.key;
    if (isNew) this._build(bit, choices);
    this.key = key;
    for (const { code, tile } of this.tiles) tile.setAttribute("aria-pressed", String(code === now));
    if (isNew) this._scrollTo(this.tiles.find((t) => t.code === now)?.tile);
    at.said.textContent = live.note;
    const own = live.ownEffect(bit);
    at.own.lastElementChild.textContent = own.name;
    at.own.disabled = own.code === now || !choices.some((c) => c.code === own.code);
  }

  _build(bit, choices) {
    this.at.title.replaceChildren(nameOf(bit), el("span", { textContent: " effects" }));
    this.tiles = choices.map((c) => ({
      ...c, tile: el("button", { className: "choose", onclick: () => this.live.chooseEffect(bit, c.code) }, el("b", { textContent: c.name }), el("small", { textContent: c.basedOn })),
    }));
    const tiles = (own) => this.tiles.filter((t) => t.own === own).map((t) => t.tile);
    const mine = tiles(true);
    this.at.list.replaceChildren(...tiles(false), ...(mine.length ? [el("h2", { textContent: "Your own" }), ...mine] : []));
  }

  _scrollTo(tile) {
    const { list } = this.at;
    list.scrollTop = tile ? tile.offsetTop - (list.clientHeight - tile.offsetHeight) / 2 : 0;
  }
}

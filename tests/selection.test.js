import assert from "node:assert/strict";
import { test } from "node:test";
import { blockerOf, MODULES, nameOf } from "../src/core/gp50.js";
import { Selection } from "../src/ui/selection.js";
import { bitOf } from "./helpers.js";

/** A selection fed as the page feeds it. */
function make(...on) {
  const s = new Selection();
  const state = { slot: 0, on: new Set(on) };
  const update = () => s.update(state.slot, MODULES.map(({ name, bit }) => ({ bit, on: state.on.has(name), blocked: blockerOf(bit) !== null && state.on.has("N->S") })));
  update();
  return {
    s, update, state,
    shows: () => (s.bit === null ? null : nameOf(s.bit)),
    turn(name) { if (!state.on.delete(name)) state.on.add(name); update(); return this.shows(); },
    go(slot, ...names) { state.slot = slot; state.on = new Set(names); update(); return this.shows(); },
    arrow(by) { s.move(by); return this.shows(); },
  };
}

test("turning a module on shows it; turning it off brings back the one before; another one off changes nothing", () => {
  const t = make("NR", "PRE", "AMP", "CAB", "DLY", "RVB");
  assert.equal(t.shows(), "NR");
  assert.equal(t.turn("MOD"), "MOD");
  assert.equal(t.turn("DST"), "DST");
  assert.equal(t.turn("PRE"), "DST");
  assert.equal(t.turn("DST"), "MOD");
  assert.equal(t.turn("MOD"), "NR"); // the first that is on
});

test("the arrows go round the modules that are on, in the screen's order", () => {
  const t = make("NR", "AMP", "RVB");
  assert.deepEqual([t.arrow(1), t.arrow(1), t.arrow(1), t.arrow(-1), t.arrow(-1)], ["AMP", "RVB", "NR", "RVB", "AMP"]);
  assert.equal(make().arrow(1), null);
});

test("N->S on: AMP and CAB can't be reached, and turning one on behind the sign shows nothing", () => {
  const t = make("NR", "AMP", "CAB", "RVB");
  t.arrow(1); // AMP
  assert.equal(t.turn("N->S"), "N->S");
  assert.deepEqual([t.arrow(1), t.arrow(1), t.arrow(1)], ["RVB", "NR", "N->S"]);
  t.turn("AMP");
  assert.equal(t.turn("AMP"), "N->S");
  assert.equal(t.turn("N->S"), "NR"); // the one shown last before it that is heard
  assert.deepEqual(t.s.reachable().map(nameOf), ["NR", "AMP", "CAB", "RVB"]);
});

test("a new patch: the same module if it's on there, or the first that is; none on: none shown", () => {
  const t = make("NR", "AMP", "DLY");
  t.turn("RVB");
  t.s.focus.set(bitOf("RVB"), 2);
  assert.equal(t.go(1, "PRE", "RVB"), "RVB");
  assert.equal(t.s.focus.size, 0);
  assert.equal(t.go(2, "PRE", "DLY"), "PRE");
  assert.equal(t.go(3), null);
  assert.equal(t.turn("EQ"), "EQ");
});

test("a finger on the slider: nothing changes under it, but a new patch does", () => {
  const t = make("NR", "AMP");
  t.arrow(1);
  t.s.held = true;
  assert.equal(t.turn("DLY"), "AMP");
  assert.equal(t.turn("AMP"), "AMP"); // even turned off
  t.s.held = false;
  t.update();
  assert.equal(t.shows(), "NR");
  t.s.held = true;
  assert.equal(t.go(1, "EQ"), "EQ");
});

test("while the modules aren't known, the last one stays; a reconnection isn't a turning on", () => {
  const t = make("NR", "AMP");
  t.arrow(1);
  t.s.update(null, null);
  assert.equal(t.shows(), "AMP");
  t.update();
  assert.equal(t.shows(), "AMP");
});

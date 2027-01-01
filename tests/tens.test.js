import assert from "node:assert/strict";
import { test } from "node:test";
import { nameSize, Tens, twoDigits } from "../src/ui/tens.js";

const at = (slot) => { const t = new Tens(); t.follow(slot); return t; };

test("the ten with the patch that plays; on and back go round and change nothing else", () => {
  const t = at(42);
  assert.deepEqual(t.slots, [40, 41, 42, 43, 44, 45, 46, 47, 48, 49]);
  t.turn(1);
  assert.equal(t.slots[0], 50);
  t.follow(42); // drawn again, same patch: the page stays where you're looking
  assert.equal(t.slots[0], 50);
  for (let i = 0; i < 5; i++) t.turn(1);
  assert.equal(t.slots[0], 0);
  t.turn(-1);
  assert.deepEqual([t.slots[0], t.slots[9]], [90, 99]);
});

test("another patch brings its ten along, from here or from the pedal; not knowing the patch changes nothing", () => {
  const t = at(49);
  t.follow(50);
  assert.equal(t.slots[0], 50);
  t.turn(1);
  t.follow(null); // the connection dropped
  assert.equal(t.slots[0], 60);
  t.follow(50); //   and is back, on the same patch
  assert.equal(t.slots[0], 60);
  t.follow(0);
  assert.equal(t.slots[0], 0);
});

test("to editing and back: the ten with the patch that plays, also if it changed meanwhile", () => {
  const t = at(42);
  t.turn(3);
  t.toggle();
  assert.equal(t.isOpen, false);
  t.toggle();
  assert.deepEqual([t.isOpen, t.slots[0]], [true, 40]);
  t.toggle();
  t.follow(17);
  assert.equal(t.isOpen, false, "a new patch doesn't leave the editing screen");
  t.toggle();
  assert.equal(t.slots[0], 10);
  t.toggle();
  t.reset();
  assert.deepEqual([t.isOpen, t.slots[0]], [true, 0]);
  t.toggle();
  t.toggle(); // before any patch is known
  assert.equal(t.slots[0], 0);
  assert.deepEqual([twoDigits(7), twoDigits(42)], ["07", "42"]);
});

test("the names' size: the widest fills its button, in a low one the height decides, and never too small to read", () => {
  const widest = 690; // at 100 px
  const size = nameSize({ width: 180, height: 80 }, widest);
  assert.equal(size, 26);
  assert.ok((widest * size) / 100 <= 180 && (widest * (size + 0.5)) / 100 > 180, "as large as fits");
  assert.equal(nameSize({ width: 360, height: 45 }, widest), 20);
  assert.equal(nameSize({ width: 60, height: 10 }, widest), 10);
});

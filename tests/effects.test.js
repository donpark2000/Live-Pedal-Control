import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { EFFECT_LIST } from "../src/core/effect-list.js";
import { effectOf, fit, isLocked, placeOf, valueText } from "../src/core/effects.js";
import { HIGHEST, LOWEST, mayBeSent, settingMessage, SETTINGS } from "../src/core/gp50.js";
import { LIST, listText, MAP } from "../tools/make-effect-list.js";

const codes = Object.keys(EFFECT_LIST).map(Number);
const setting = (code, name) => effectOf(code).settings.find((s) => s.name === name);
const ECHO = 0x0b000009, CHORUS = 0x04000000, EQ = 0x01000035;

test("the effect list is the Patch Manager's (where that is beside this project)", (t) => {
  assert.equal(codes.length, 212);
  if (!existsSync(MAP)) return t.skip("no Patch Manager here");
  const now = (text) => text.replaceAll("\r\n", "\n");
  assert.equal(now(readFileSync(LIST, "utf8")), now(listText(readFileSync(MAP, "utf8"))), "run: node tools/make-effect-list.js");
});

test("every setting of every effect: known places and ranges, and both its ends may be sent", () => {
  let n = 0;
  for (const code of codes) {
    const { name, settings } = effectOf(code);
    assert.ok(name && settings.length >= 1 && settings.length <= SETTINGS, name);
    assert.equal(new Set(settings.map((s) => s.pos)).size, settings.length, name);
    for (const s of settings) {
      assert.ok(s.pos < SETTINGS && s.min < s.max && [0.1, 1].includes(s.step), `${name} ${s.name}`);
      assert.ok(s.min >= LOWEST && s.max <= HIGHEST);
      if (s.choices) assert.deepEqual([s.min, s.max], [0, s.choices.length - 1], `${name} ${s.name}`);
      for (const v of [s.min, s.max]) assert.ok(mayBeSent(settingMessage(9, s.pos, v)), `${name} ${s.name} ${v}`);
      n++;
    }
  }
  assert.equal(n, 856);
});

test("values: kept within the range and on its steps, and written as the pedal would", () => {
  const rate = setting(CHORUS, "Rate"), low = setting(EQ, "125Hz"), trail = setting(ECHO, "Trail");
  assert.deepEqual([fit(rate, 0.512), fit(rate, 0.3), fit(rate, -4), fit(rate, 99)], [0.5, 0.3, 0.1, 10]);
  assert.deepEqual([fit(low, -51), fit(low, -0.4), fit(low, 22.6)].map((v) => v + 0), [-50, 0, 23]);
  assert.deepEqual([valueText(rate, 0.5), valueText(low, -12), valueText(trail, 1), valueText(trail, 7)], ["0.5", "-12", "On", "?"]);
});

test("tempo sync is left to the pedal, and so is a time while it's synced", () => {
  const locked = (values) => effectOf(ECHO).settings.filter((s) => isLocked(s, values)).map((s) => s.name);
  assert.deepEqual(locked([20, 400, 30, 30, 50, 50, 0, 1]), ["Sync"]);
  assert.deepEqual(locked([20, 4, 30, 30, 50, 50, 1, 1]), ["Time", "Sync"]);
  let syncs = 0;
  for (const code of codes) syncs += effectOf(code).settings.filter((s) => s.isSync).length;
  assert.equal(syncs, 22); // 21 effects, one with two
});

test("SnapTones and user IRs have a place in the pedal's own lists; an unknown effect has no settings", () => {
  assert.deepEqual(placeOf(0x0f000034), { list: "snapTones", index: 52 });
  assert.deepEqual(placeOf(0x0a100013), { list: "irs", index: 19 });
  assert.deepEqual([placeOf(0x0f000050), placeOf(0x0a100014), placeOf(0x07000004)], [null, null, null]);
  assert.deepEqual(effectOf(0x12345678), { name: "Unknown effect", settings: [] });
});

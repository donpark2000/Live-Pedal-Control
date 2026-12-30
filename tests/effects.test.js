import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { EFFECT_LIST } from "../src/core/effect-list.js";
import { choicesFor, defaultsOf, effectOf, effectsFor, fit, isLocked, placeOf, valueText } from "../src/core/effects.js";
import { HIGHEST, LOWEST, mayBeSent, MODULES, settingMessage, SETTINGS } from "../src/core/gp50.js";
import { bitOf } from "./helpers.js";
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
      assert.ok(fit(s, s.def) === s.def && defaultsOf(code)[s.pos] === s.def, `${name} ${s.name}: ${s.def}`);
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
  assert.deepEqual(effectOf(0x12345678), { name: "Unknown effect", basedOn: "", settings: [] });
});

test("what each module can choose from: every effect in one module, and only the user's places that are filled", () => {
  const count = (name) => effectsFor(bitOf(name)).length;
  assert.deepEqual(MODULES.map((m) => count(m.name)), [1, 12, 10, 80, 32, 41, 5, 11, 10, 10]); // 212 in all
  const place = (name, loaded) => ({ name, loaded });
  const lists = {
    snapTones: Array.from({ length: 80 }, (_, i) => place(i < 50 ? `F${i}` : i === 53 ? "Mine" : `Empty ${i - 49}`, i === 53)),
    irs: Array.from({ length: 20 }, (_, i) => place(i === 2 ? "My Cab" : `User IR ${i + 1}`, i === 2)),
  };
  const tones = choicesFor(bitOf("N->S"), lists, 0x0f000000);
  assert.equal(tones.length, 51);
  assert.deepEqual([tones[0], tones[50]], [{ code: 0x0f000000, name: "F0", basedOn: "", own: false }, { code: 0x0f000035, name: "Mine", basedOn: "", own: true }]);
  assert.deepEqual(choicesFor(bitOf("CAB"), lists, 0x0a000012).filter((c) => c.own).map((c) => c.name), ["My Cab"]);
  assert.equal(choicesFor(bitOf("N->S"), lists, 0x0f00004f).at(-1).name, "Empty 30"); // the one in use, though empty
  assert.equal(choicesFor(bitOf("N->S"), {}, 0x0f000000).length, 50); // the names weren't read
  assert.equal(choicesFor(bitOf("AMP"), {}, 0x07000004).find((c) => c.name === "UK 800").basedOn, "Marshall JCM800");
});

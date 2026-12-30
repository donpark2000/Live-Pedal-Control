import assert from "node:assert/strict";
import { test } from "node:test";
import { unpacker } from "../src/core/ble-link.js";
import { effectsFor } from "../src/core/effects.js";
import { buildFrame, effectMessage, decodeNames, decodePatch, decodePlaces, mayBeSent, meaningOf, moduleMessage, MODULES, parseFrame, patchMessage, readMessage, Reply, settingMessage, toHex, volumeMessage, withEffect, withModules, withSetting, withVolume } from "../src/core/gp50.js";
import { realBody, realSettings } from "./helpers.js";

test("messages are byte for byte what the pedal is known to take", () => {
  // Our pedal answered this one on 2026-12-28 (settings, 12 10): the same frame, built here.
  assert.equal(toHex([0x80, 0x80, ...buildFrame(1, 0, [0x12, 0x10])]), toHex(realSettings.sent));
  assert.deepEqual(parseFrame(readMessage("patch")).payload, [0x12, 0x41]);
  assert.deepEqual(parseFrame(moduleMessage(8, true)).payload, [0x11, 0x49, 8, 0, 0, 0, 1, 0, 0, 0]);
  assert.equal(moduleMessage(8, true).length, 30);
  // The codes published at rvalladares.com/gp5/sysex.php for preset 50, and for volume 0 and 3.
  const plain = (msg) => toHex(msg).replaceAll(" ", "");
  assert.equal(plain(patchMessage(50)), "f00e09000100000006010104030302000000000000f7");
  assert.equal(plain(volumeMessage(0)), "f00f0200010000000a0101040200010200000000000000000000000000f7");
  assert.equal(plain(volumeMessage(3)), "f00c0800010000000a0101040200010200000000000003000000000000f7");
  // Our pedal announced NR's knob at 24 with this (log of 2026-12-29); a change has 11 for 12.
  const announced = [0x12, 0x48, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0xc0, 0x41];
  assert.deepEqual(parseFrame(settingMessage(0, 0, 24)).payload, [0x11, ...announced.slice(1)]);
  // Choosing an effect: [0x11, 0x47, module u32, module u32, effect u32], from Editor_GP-5_GP-50's README.
  assert.deepEqual(parseFrame(effectMessage(3, 0x07000004)).payload, [0x11, 0x47, 3, 0, 0, 0, 3, 0, 0, 0, 4, 0, 0, 7]);
  assert.deepEqual(meaningOf([0x12, 0x47, 3, 0, 0, 0, 3, 0, 0, 0, 4, 0, 0, 7]), { kind: "effect", bit: 3, code: 0x07000004 });
  assert.deepEqual(meaningOf([0x12, 0x47, 3]), { kind: "effect", bit: null, code: null });
  assert.deepEqual(meaningOf(announced), { kind: "setting", bit: 0, pos: 0, value: 24 });
});

test("only the reads and the five live changes can be sent; a save, a patch write or a guess can't", () => {
  const upTo = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
  const allowed = [...["slot", "patch", "names", "snapTones", "irs"].map(readMessage), ...MODULES.flatMap((m) => [moduleMessage(m.bit, true), moduleMessage(m.bit, false)]),
    ...MODULES.flatMap(({ bit }) => effectsFor(bit).map((code) => effectMessage(bit, code))), ...upTo(100, patchMessage), ...upTo(101, volumeMessage), ...upTo(80, (i) => settingMessage(i >> 3, i & 7, i * 50 - 50))];
  assert.equal(allowed.filter(mayBeSent).length, 518);
  let refused = 0;
  for (let kind = 0; kind < 256; kind++) {
    for (let fn = 0; fn < 256; fn++) {
      const plain = kind === 0x12 && [0x40, 0x41, 0x43, 0x24, 0x20].includes(fn);
      assert.equal(mayBeSent(buildFrame(1, 0, [kind, fn])), plain, `${kind} ${fn}`);
      if (!plain) refused++;
    }
  }
  assert.equal(refused, 65531);
  const save = [0x11, 0x4a, 5, 0, 0, 0, ...Array(10).fill(0x20)];
  const f32 = (v) => [...new Uint8Array(new Float32Array([v]).buffer)];
  const setting = (bit, pos, v) => [0x11, 0x48, bit, 0, 0, 0, pos, 0, 0, 0, ...f32(v)];
  assert.equal(mayBeSent(buildFrame(1, 0, setting(3, 0, 50))), true);
  const wrong = [
    save, [0x11, 0x1d, 5, 0, 0, 0], [0x11, 0x43, 100, 0, 0, 0], [0x11, 0x43, 5], [0x12, 0x43, 5, 0, 0, 0], // a patch that isn't, a short one, a write as a read
    [0x11, 0x42, 1, 0x20, 0, 0, 101, 0, 0, 0], [0x11, 0x42, 2, 0x20, 4, 0, 50, 0, 0, 0], // too loud; the tempo
    setting(10, 0, 50), setting(3, 8, 50), setting(3, 0, -51), setting(3, 0, 4001), setting(3, 0, NaN), setting(3, 0, Infinity), [...setting(3, 0, 50), 0],
    [0x11, 0x47, 3, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0x0b], [0x11, 0x47, 3, 0, 0, 0, 2, 0, 0, 0, 4, 0, 0, 7], // a delay as an amp; two modules
    [0x11, 0x47, 3, 0, 0, 0, 3, 0, 0, 0, 5, 0, 0, 7], [0x11, 0x47, 9, 0, 0, 0, 9, 0, 0, 0, 80, 0, 0, 0x0f], // no such effect, no such SnapTone
    [0x11, 0x4d, 1, 0, 0, 0, 2, 0, 0, 0], // the CTRL switches
  ];
  for (const payload of [...wrong, [0x11, 0x49, 10, 0, 0, 0, 1, 0, 0, 0], [0x11, 0x49, 1, 0, 0, 0, 2, 0, 0, 0]]) {
    assert.equal(mayBeSent(buildFrame(1, 0, payload)), false, toHex(payload));
  }
});

test("a real patch: which modules are on, and one bit changes only that", () => {
  assert.equal(realBody.length, 511);
  assert.equal(decodePatch(realBody).mask, 0x19f); // NR PRE DST AMP CAB, DLY RVB
  const other = withModules(realBody, 0x19f ^ (1 << 7));
  assert.equal(decodePatch(other).mask, 0x11f);
  assert.equal(other.filter((b, i) => b !== realBody[i]).length, 1);
  assert.throws(() => decodePatch(realBody.slice(1)), /510 bytes/);
  assert.throws(() => decodePatch([0, ...realBody.slice(0, -1)]), /has 01 20 01 00 at 44/);
});

test("a real patch: its volume, effects and settings, and each can be changed by itself", () => {
  const p = decodePatch(realBody);
  assert.equal(p.volume, 50);
  assert.deepEqual(p.effects, [0x1b, 1, 0x0300002b, 0x07000004, 0x0a000012, 0x01000035, 0x04000000, 0x0b000000, 0x0c000001, 0x0f000000]);
  assert.deepEqual(p.values[3], [50, 50, 50, 40, 60, 1, 0, 0]); // AMP, Dark Twin
  assert.deepEqual(p.values[7].slice(0, 5), [13, 500, 26, 0, 0]); // DLY, Pure
  const same = (body, changes) => assert.deepEqual(decodePatch(body), { ...p, ...changes });
  same(withVolume(realBody, 80), { volume: 80 });
  same(withEffect(realBody, 0, 5), { effects: p.effects.with(0, 5) });
  same(withSetting(realBody, 9, 7, 33), { values: p.values.with(9, p.values[9].with(7, 33)) });
});

test("SnapTone and IR names: a flag for each, then the names; a short list is refused", () => {
  const list = [...Array.from({ length: 20 }, (_, i) => (i ? 1 : 0)), ...Array.from({ length: 20 }, (_, i) => Array.from({ length: 16 }, (_, k) => `IR ${i}\0old`.charCodeAt(k) || 0)).flat()];
  const names = decodePlaces(20)(list);
  assert.deepEqual([names.length, names[0], names[19]], [20, { loaded: true, name: "IR 0" }, { loaded: false, name: "IR 19" }]);
  assert.throws(() => decodePlaces(80)(list), /340 bytes, expected 1360/);
});

test("the names: by place in the list, cut at the first zero; a short list is refused", () => {
  const list = Array.from({ length: 100 }, (_, i) => [i === 14 ? 15 : i, 0, 0, 0, ...Array.from({ length: 16 }, (_, k) => `Patch ${i}\0rest`.charCodeAt(k) || 0)]).flat();
  const names = decodeNames(list);
  assert.deepEqual([names.length, names[0], names[14], names[99]], [100, "Patch 0", "Patch 14", "Patch 99"]);
  assert.throws(() => decodeNames(list.slice(100)), /1900 bytes/);
});

test("our pedal's real packets are put together, and any one flipped bit is noticed", () => {
  const messages = [];
  const u = unpacker((m) => messages.push(m));
  realSettings.packets.forEach((p) => u.push(p));
  assert.equal(messages.length, realSettings.packets.length);
  const frames = messages.map(parseFrame);
  assert.deepEqual(frames.map((f) => [f.total, f.index]), [[2, 0], [2, 1]]);
  assert.equal(frames[0].payload.length, 100);
  let caught = 0;
  for (let i = 1; i < messages[0].length - 1; i++) {
    const bad = Uint8Array.from(messages[0]);
    bad[i] ^= 1;
    assert.throws(() => parseFrame(bad));
    caught++;
  }
  assert.equal(caught, messages[0].length - 2);
});

test("a reply in pieces: any order, a missing one named, another reply's left alone", () => {
  const all = [0x12, 0x41, ...realBody];
  const pieces = [0, 1, 2, 3, 4, 5].map((i) => ({ total: 6, index: i, payload: all.slice(i * 100, i * 100 + 100) }));
  const reply = new Reply("patch");
  const got = [3, 0, 1, 5, 2].map((i) => reply.push(pieces[i]));
  assert.ok(got.every((g) => g === null));
  assert.match(reply.progress(), /piece 4 of 6 missing/);
  assert.deepEqual(reply.push(pieces[4]), realBody);
  assert.equal(new Reply("patch").takes({ total: 1, index: 0, payload: [0x12, 0x49, 1] }), false);
});

test("a message broken off in the middle doesn't spoil the next", () => {
  const messages = [], other = [];
  const u = unpacker((m) => messages.push(toHex(m)), (t) => other.push(t));
  const msg = [...readMessage("slot")];
  u.push([0x80, 0x80, ...msg.slice(0, 6)]);
  u.push([0x80, 0x80, ...msg]);
  u.push([0x80, 0x80, 0xc0, 5]);
  u.push([0x80, ...msg.slice(1)]); // no beginning
  assert.deepEqual(messages, [toHex(msg)]);
  assert.match(other[0], /broke off/);
  assert.match(other[1], /ordinary MIDI: c0 05/);
});

test("what the pedal says by itself", () => {
  assert.deepEqual(meaningOf([0x12, 0x49, 7, 0, 0, 0, 1, 0, 0, 0]), { kind: "module", bit: 7, on: true });
  assert.deepEqual(meaningOf([0x12, 0x43, 12, 0, 0, 0]), { kind: "patch", slot: 12 });
  assert.deepEqual(meaningOf([0x12, 0x1b, 1, 0, 0, 0]), { kind: "patch", slot: null });
  assert.deepEqual(meaningOf([0x14, 0x08, 0]), { kind: "ack" });
  assert.deepEqual(meaningOf([0x12, 0x48, 1, 0, 0, 0]), { kind: "other" });
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { unpacker } from "../src/core/ble-link.js";
import { buildFrame, decodeModules, decodeNames, mayBeSent, meaningOf, moduleMessage, MODULES, parseFrame, readMessage, Reply, toHex, withModules } from "../src/core/gp50.js";
import { realBody, realSettings } from "./helpers.js";

test("messages are byte for byte what the pedal is known to take", () => {
  // Our pedal answered this one on 2026-12-28 (settings, 12 10): the same frame, built here.
  assert.equal(toHex([0x80, 0x80, ...buildFrame(1, 0, [0x12, 0x10])]), toHex(realSettings.sent));
  assert.deepEqual(parseFrame(readMessage("patch")).payload, [0x12, 0x41]);
  assert.deepEqual(parseFrame(moduleMessage(8, true)).payload, [0x11, 0x49, 8, 0, 0, 0, 1, 0, 0, 0]);
  assert.equal(moduleMessage(8, true).length, 30);
});

test("only the three reads and module on/off can be sent; a save, a patch write or a guess can't", () => {
  const allowed = [readMessage("slot"), readMessage("patch"), readMessage("names"), ...MODULES.flatMap((m) => [moduleMessage(m.bit, true), moduleMessage(m.bit, false)])];
  assert.equal(allowed.filter(mayBeSent).length, 23);
  let refused = 0;
  for (let kind = 0; kind < 256; kind++) {
    for (let fn = 0; fn < 256; fn++) {
      const plain = kind === 0x12 && [0x40, 0x41, 0x43].includes(fn);
      assert.equal(mayBeSent(buildFrame(1, 0, [kind, fn])), plain, `${kind} ${fn}`);
      if (!plain) refused++;
    }
  }
  assert.equal(refused, 65533);
  const save = [0x11, 0x4a, 5, 0, 0, 0, ...Array(10).fill(0x20)];
  for (const payload of [save, [0x11, 0x43, 5, 0, 0, 0], [0x11, 0x49, 10, 0, 0, 0, 1, 0, 0, 0], [0x11, 0x49, 1, 0, 0, 0, 2, 0, 0, 0]]) {
    assert.equal(mayBeSent(buildFrame(1, 0, payload)), false, toHex(payload));
  }
});

test("a real patch: which modules are on, and one bit changes only that", () => {
  assert.equal(realBody.length, 511);
  assert.equal(decodeModules(realBody), 0x19f); // NR PRE DST AMP CAB, DLY RVB
  const other = withModules(realBody, 0x19f ^ (1 << 7));
  assert.equal(decodeModules(other), 0x11f);
  assert.equal(other.filter((b, i) => b !== realBody[i]).length, 1);
  assert.throws(() => decodeModules(realBody.slice(1)), /510 bytes/);
  assert.throws(() => decodeModules([0, ...realBody.slice(0, -1)]), /aren't where/);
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

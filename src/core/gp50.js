// The GP-50's messages that live control needs, and the only ones the app can send.
//
//   frame   = [crc, total, index, length, ...payload]
//   on wire = F0, each byte as two nibbles (high first), F7
//   payload = 12 43            read: which patch is selected
//             12 41            read: the current patch, with unsaved changes; no name
//             12 40            read: the names of all 100 patches
//             12 24, 12 20     read: the names of the SnapTones, of the user IRs
//             11 49 u32 u32    turn a module on or off
//             11 48 u32 u32 f32   module, setting: change a setting
//             11 47 u32 u32 u32   module, module, effect: choose an effect; its settings go to their defaults
//             11 42 01 20 00 00 u32   change the patch volume
//             11 43 u32        go to a patch
//
// The changes are to the pedal's working memory, like its own knobs: nothing is saved.
// Frames, reads and the patch layout: confirmed on our pedal by the Patch Manager. The
// on/off message is published by davidfalcaoneto/Editor_GP-5_GP-50 (MIT); it worked on our
// pedal by Bluetooth 35 times out of 35 on 2026-12-29. The other changes are published by
// the same project, tested by its author on a GP-50 by USB; all but 11 47 worked on our pedal the
// same day. It announces its own knobs in the form of 11 48. The names of SnapTones and IRs: confirmed on our pedal by the IR & NAM
// Manager. There is deliberately no save message here (4A or 1D).

import { effectsFor } from "./effects.js";

const READ = 0x12;
const LIVE = 0x11;
export const FN = Object.freeze({ patch: 0x41, slot: 0x43, names: 0x40, snapTones: 0x24, irs: 0x20, module: 0x49, setting: 0x48, effect: 0x47, volume: 0x42, edited: 0x45, listOrPatch: 0x1b });

export const SLOTS = 100;
export const BODY_LEN = 511;
export const NAME_LEN = 16;
/** Where the body holds what we use: [place, the tag and length found there]; the value comes 4 bytes on. */
const VOLUME = [44, "01 20 01 00"], MASK = [107, "01 30 04 00"], CODES = [129, "03 30 28 00"], VALUES = [173, "04 30 40 01"];
export const SETTINGS = 8; // places for settings, for each module
export const VOLUME_MAX = 100;

/** In the order the pedal shows them; `bit` is the pedal's own number for each. */
export const MODULES = Object.freeze([["NR", 0], ["PRE", 1], ["DST", 2], ["N->S", 9], ["AMP", 3], ["CAB", 4], ["EQ", 5], ["MOD", 6], ["DLY", 7], ["RVB", 8]]
  .map(([name, bit]) => Object.freeze({ name, bit })));
/**
 * While N->S (a SnapTone) is on, these make no sound, whatever their own setting; it is kept,
 * can still be changed, and counts again once N->S is off (seen on our pedal, 2026-12-29).
 */
const N_S = 9;
const BLOCKED_BY_N_S = [3, 4]; // AMP, CAB
/** @returns {number | null} the module that silences this one whenever it is on */
export const blockerOf = (bit) => (BLOCKED_BY_N_S.includes(bit) ? N_S : null);
export const nameOf = (bit) => MODULES.find((m) => m.bit === bit)?.name ?? `module ${bit}`;

export const toHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(" ");
export const u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
const u32Bytes = (v) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];

export function crc8(bytes) {
  let c = 0;
  for (const b of bytes) {
    c ^= b;
    for (let i = 0; i < 8; i++) c = (c & 0x80 ? (c << 1) ^ 0x07 : c << 1) & 0xff;
  }
  return c;
}

export function buildFrame(total, index, payload) {
  const rest = [total, index, payload.length, ...payload];
  return Uint8Array.from([0xf0, ...[crc8(rest), ...rest].flatMap((b) => [b >> 4, b & 0x0f]), 0xf7]);
}

/** @returns {{total, index, payload}} throws, saying what's wrong, on anything damaged */
export function parseFrame(msg) {
  const nib = Array.from(msg).slice(1, -1);
  if (msg[0] !== 0xf0 || msg[msg.length - 1] !== 0xf7) throw new Error("not a complete F0...F7 message");
  if (nib.length < 8 || nib.length % 2 || nib.some((n) => n > 0x0f)) throw new Error("not split into nibbles");
  const f = Array.from({ length: nib.length / 2 }, (_, i) => (nib[2 * i] << 4) | nib[2 * i + 1]);
  if (f[0] !== crc8(f.slice(1))) throw new Error("its check byte is wrong");
  const [, total, index, length, ...payload] = f;
  if (payload.length !== length) throw new Error(`${payload.length} bytes, but it says ${length}`);
  if (index >= total) throw new Error(`piece ${index} of ${total}`);
  return { total, index, payload };
}

const f32Bytes = (v) => Array.from(new Uint8Array(new Float32Array([v]).buffer)); // every browser is little-endian
const f32 = (b, i) => new DataView(Uint8Array.from(b.slice(i, i + 4)).buffer).getFloat32(0, true);

/** @param {"slot" | "patch" | "names" | "snapTones" | "irs"} what */
export const readMessage = (what) => buildFrame(1, 0, [READ, FN[what]]);
export const moduleMessage = (bit, on) => buildFrame(1, 0, [LIVE, FN.module, ...u32Bytes(bit), ...u32Bytes(on ? 1 : 0)]);

export const patchMessage = (slot) => buildFrame(1, 0, [LIVE, FN.slot, ...u32Bytes(slot)]);
export const volumeMessage = (volume) => buildFrame(1, 0, [LIVE, FN.volume, 0x01, 0x20, 0, 0, ...u32Bytes(volume)]);
export const settingMessage = (bit, pos, value) => buildFrame(1, 0, [LIVE, FN.setting, ...u32Bytes(bit), ...u32Bytes(pos), ...f32Bytes(value)]);

export const effectMessage = (bit, code) => buildFrame(1, 0, [LIVE, FN.effect, ...u32Bytes(bit), ...u32Bytes(bit), ...u32Bytes(code)]);

/** Everything the app may ever send, byte for byte. A read and a change differ by one byte, so nothing else gets out. */
const ALLOWED = new Set([
  ...["slot", "patch", "names", "snapTones", "irs"].map(readMessage),
  ...MODULES.flatMap(({ bit }) => [moduleMessage(bit, true), moduleMessage(bit, false)]),
  ...MODULES.flatMap(({ bit }) => effectsFor(bit).map((code) => effectMessage(bit, code))),
  ...Array.from({ length: SLOTS }, (_, slot) => patchMessage(slot)),
  ...Array.from({ length: VOLUME_MAX + 1 }, (_, volume) => volumeMessage(volume)),
].map(toHex));

/** The lowest and highest value of any setting of any effect. */
export const LOWEST = -50, HIGHEST = 4000;

/** A setting has too many values to list: it must be exactly what settingMessage makes, within bounds. */
function isSetting(msg) {
  let p;
  try {
    p = parseFrame(msg).payload;
  } catch {
    return false;
  }
  if (p.length !== 14 || p[0] !== LIVE || p[1] !== FN.setting) return false;
  const [bit, pos, value] = [u32(p, 2), u32(p, 6), f32(p, 10)];
  return bit < MODULES.length && pos < SETTINGS && value >= LOWEST && value <= HIGHEST && toHex(settingMessage(bit, pos, value)) === toHex(msg);
}
export const mayBeSent = (msg) => ALLOWED.has(toHex(msg)) || isSetting(msg);

/** Collects one reply, which may come in several pieces and in any order. */
export class Reply {
  constructor(what) {
    this.what = what;
    this.total = null;
    this.parts = [];
  }

  /** @returns {boolean} whether this frame belongs to the reply */
  takes({ total, index, payload }) {
    if (index === 0) return payload[0] === READ && payload[1] === FN[this.what];
    return total === this.total || this.total === null; // a later piece may come first
  }

  /** @returns {number[] | null} what follows the 2-byte echo, once every piece is here */
  push({ total, index, payload }) {
    this.total ??= total;
    if (total !== this.total) throw new Error(`a piece says ${total} in all, earlier ones ${this.total}`);
    this.parts[index] = payload;
    return this.whole();
  }

  whole() { return this.total === null || this.missing().length ? null : this.parts.flat().slice(2); }

  missing() { return Array.from({ length: this.total ?? 0 }, (_, i) => i).filter((i) => !this.parts[i]); }

  progress() { return this.total === null ? "no answer" : `piece ${this.missing().join(", ")} of ${this.total} missing (counted from 0)`; }
}

export function decodeSlot(data) {
  const slot = data[0] | ((data[1] ?? 0) << 8);
  if (data.length < 2 || slot >= SLOTS) throw new Error(`not a patch number: ${toHex(data)}`);
  return slot;
}

/** 100 x [u32, 16 bytes of name]. By place in the list: other projects saw the number be wrong. */
export function decodeNames(data) {
  const size = 4 + NAME_LEN;
  if (data.length !== SLOTS * size) throw new Error(`the names are ${data.length} bytes, expected ${SLOTS * size}`);
  return Array.from({ length: SLOTS }, (_, i) => nameText(data.slice(i * size + 4, (i + 1) * size)));
}

function nameText(bytes) {
  const end = bytes.indexOf(0);
  return String.fromCharCode(...(end < 0 ? bytes : bytes.slice(0, end))).trim();
}

/** The SnapTones or user IRs: a flag for each place (0: loaded by the user, 1: Valeton's or empty), then a name for each. */
export const decodePlaces = (count) => (data) => {
  if (data.length !== count * (1 + NAME_LEN)) throw new Error(`the names are ${data.length} bytes, expected ${count * (1 + NAME_LEN)}`);
  return Array.from({ length: count }, (_, i) => ({ loaded: data[i] === 0, name: nameText(data.slice(count + i * NAME_LEN, count + (i + 1) * NAME_LEN)) }));
};

/**
 * What we use of a patch. `mask` has a bit per module, 1 = on; `effects` a code and `values`
 * 8 numbers per module, by the module's bit.
 * @returns {{volume: number, mask: number, effects: number[], values: number[][]}}
 */
export function decodePatch(body) {
  if (body.length !== BODY_LEN) throw new Error(`the patch is ${body.length} bytes, expected ${BODY_LEN}`);
  for (const [at, tag] of [VOLUME, MASK, CODES, VALUES]) {
    if (toHex(body.slice(at, at + 4)) !== tag) throw new Error(`a GP-50 patch has ${tag} at ${at}, this one ${toHex(body.slice(at, at + 4))}`);
  }
  const each = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
  return {
    volume: body[VOLUME[0] + 4],
    mask: u32(body, MASK[0] + 4),
    effects: each(MODULES.length, (bit) => u32(body, CODES[0] + 4 + bit * 4)),
    values: each(MODULES.length, (bit) => each(SETTINGS, (pos) => f32(body, valueAt(bit, pos)))),
  };
}
const valueAt = (bit, pos) => VALUES[0] + 4 + (bit * SETTINGS + pos) * 4;

/** The same patch with something else in it: for the pretend pedal. */
function withBytes(body, at, bytes) {
  const out = Array.from(body);
  out.splice(at, bytes.length, ...bytes);
  return out;
}
export const withModules = (body, mask) => withBytes(body, MASK[0] + 4, u32Bytes(mask));
export const withVolume = (body, volume) => withBytes(body, VOLUME[0] + 4, [volume]);
export const withEffect = (body, bit, code) => withBytes(body, CODES[0] + 4 + bit * 4, u32Bytes(code));
export const withSetting = (body, bit, pos, value) => withBytes(body, valueAt(bit, pos), f32Bytes(value));

/**
 * What a message that answers no read means; `other` is left for the log.
 * 12 45 01 and 00: the patch has changes that aren't saved, or has none. In our pedal's log of
 * 2026-12-29 01 came with the first change to a patch and 00 with every new patch.
 */
export function meaningOf(payload) {
  if (payload[0] === 0x14) return { kind: "ack" };
  if (payload[1] === FN.module && payload.length >= 10 && u32(payload, 2) < 10) return { kind: "module", bit: u32(payload, 2), on: u32(payload, 6) !== 0 };
  if (payload[0] !== READ) return { kind: "other" };
  if (payload[1] === FN.setting && payload.length === 14 && u32(payload, 2) < MODULES.length && u32(payload, 6) < SETTINGS) {
    return { kind: "setting", bit: u32(payload, 2), pos: u32(payload, 6), value: f32(payload, 10) };
  }
  if (payload[1] === FN.effect) { // another effect in a module: published, not seen yet
    return payload.length === 14 && u32(payload, 2) < MODULES.length ? { kind: "effect", bit: u32(payload, 2), code: u32(payload, 10) } : { kind: "effect", bit: null, code: null };
  }
  if (payload[1] === FN.volume) return { kind: "volume" }; //                               the same
  if (payload[1] === FN.edited && payload.length === 3) return { kind: "edited", edited: payload[2] !== 0 };
  if (payload[1] === FN.slot && payload.length >= 4 && payload[2] < SLOTS) return { kind: "patch", slot: payload[2] };
  if (payload[1] === FN.listOrPatch) return { kind: "patch", slot: null }; // by USB; seen while patches are stepped through, and after a save
  return { kind: "other" };
}

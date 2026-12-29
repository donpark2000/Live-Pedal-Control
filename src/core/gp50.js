// The GP-50's messages that live control needs, and the only ones the app can send.
//
//   frame   = [crc, total, index, length, ...payload]
//   on wire = F0, each byte as two nibbles (high first), F7
//   payload = 12 43            read: which patch is selected
//             12 41            read: the current patch, with unsaved changes; no name
//             12 40            read: the names of all 100 patches
//             11 49 u32 u32    turn a module on or off, in the pedal's working memory
//
// Frames, reads and the patch layout: confirmed on our pedal by the Patch Manager. The
// on/off message is published by davidfalcaoneto/Editor_GP-5_GP-50 (MIT); it worked on our
// pedal by Bluetooth 35 times out of 35 on 2026-12-29. There is deliberately no save
// message here (4A or 1D).

const READ = 0x12;
const LIVE = 0x11;
export const FN = Object.freeze({ patch: 0x41, slot: 0x43, names: 0x40, module: 0x49, knob: 0x48, model: 0x47, order: 0x44, listOrPatch: 0x1b });

export const SLOTS = 100;
export const BODY_LEN = 511;
export const NAME_LEN = 16;
const MASK_AT = 107; // in the body: tag 3001, length 4, then a bit per module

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

/** @param {"slot" | "patch" | "names"} what */
export const readMessage = (what) => buildFrame(1, 0, [READ, FN[what]]);
export const moduleMessage = (bit, on) => buildFrame(1, 0, [LIVE, FN.module, ...u32Bytes(bit), ...u32Bytes(on ? 1 : 0)]);

/** Everything the app may ever send, byte for byte. A read and a change differ by one byte, so nothing else gets out. */
const ALLOWED = new Set([
  readMessage("slot"), readMessage("patch"), readMessage("names"),
  ...MODULES.flatMap(({ bit }) => [moduleMessage(bit, true), moduleMessage(bit, false)]),
].map(toHex));
export const mayBeSent = (msg) => ALLOWED.has(toHex(msg));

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
  return Array.from({ length: SLOTS }, (_, i) => {
    const name = data.slice(i * size + 4, (i + 1) * size);
    const end = name.indexOf(0);
    return String.fromCharCode(...(end < 0 ? name : name.slice(0, end))).trim();
  });
}

/** @returns {number} a bit per module, 1 = on */
export function decodeModules(body) {
  if (body.length !== BODY_LEN) throw new Error(`the patch is ${body.length} bytes, expected ${BODY_LEN}`);
  if (toHex(body.slice(MASK_AT, MASK_AT + 4)) !== "01 30 04 00") throw new Error("the modules aren't where a GP-50 patch has them");
  return u32(body, MASK_AT + 4);
}

/** The same patch with other modules on: for the pretend pedal. */
export function withModules(body, mask) {
  const out = Array.from(body);
  out.splice(MASK_AT + 4, 4, ...u32Bytes(mask));
  return out;
}

/**
 * What a message that answers no read means. `other` is left for the log, such as 12 45 00
 * and 12 45 01, which our pedal sends now and then; what they mean isn't known.
 */
export function meaningOf(payload) {
  if (payload[0] === 0x14) return { kind: "ack" };
  if (payload[1] === FN.module && payload.length >= 10 && u32(payload, 2) < 10) return { kind: "module", bit: u32(payload, 2), on: u32(payload, 6) !== 0 };
  if (payload[0] !== READ) return { kind: "other" };
  if (payload[1] === FN.slot && payload.length >= 4 && payload[2] < SLOTS) return { kind: "patch", slot: payload[2] };
  if (payload[1] === FN.listOrPatch) return { kind: "patch", slot: null }; // by USB; seen while patches are stepped through, and after a save
  return { kind: "other" };
}

// A pretend GP-50 on Bluetooth, for the tests and for index.html?pretend. It stands in for
// navigator.bluetooth. Its packets have the form our pedal's had on 2026-12-28: pieces of
// 100 bytes, each message whole in one packet, 80 80 F0 ... F7.
//
// Seen in our pedal's log of 2026-12-29: it answers a module message with 14 08 00, and
// announces a module or patch changed on it with 12 49 and 12 43, a knob with 12 48, and
// whether the patch has unsaved changes with 12 45. That it answers a setting, volume or
// patch message in the same way is taken from Editor_GP-5_GP-50, not seen yet.

import { defaultsOf, effectsFor } from "../core/effects.js";
import { buildFrame, decodePatch, FN, MODULES, parseFrame, u32, withEffect, withModules, withSetting, withVolume } from "../core/gp50.js";
import { realClock, sleep } from "../core/clock.js";

const PIECE = 100;
const u32Bytes = (v) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];
const f32Bytes = (v) => [...new Uint8Array(new Float32Array([v]).buffer)];
const f32 = (b, i) => new DataView(Uint8Array.from(b.slice(i, i + 4)).buffer).getFloat32(0, true);
const text = (name) => Array.from({ length: 16 }, (_, i) => name.charCodeAt(i) || 0);
const FULL = [[7, 0x0b000009, [20, 400, 30, 30, 50, 50, 0, 1]], [3, 0x0700002f, [55, 50, 50, 45, 60, 55, 40, 0]]]; // the fullest effects: Ring Echo, UK 50JP
const error = (name, text) => Object.assign(new Error(text), { name });

export class PretendPedal {
  constructor({ body, clock = realClock, patchName = "Pretend", name = "GP-50 BLE", answerMs = 20, pieceMs = 100, answers = true, announces = true, interleaves = false, repeats = false, reloads = true }) {
    Object.assign(this, { clock, name, answerMs, pieceMs, answers, announces, interleaves, repeats, reloads }); // repeats: it also announces the app's own changes; reloads: it starts a patch afresh when told to go to the one it's on (not known of ours)
    this.stored = Array.from({ length: 100 }, (_, i) => withModules(body, i ? (0x19f ^ (i * 37)) & 0x3ff : 0x19f));
    for (let i = 1; i < 100; i += 2) for (const [bit, code, values] of FULL) {
      this.stored[i] = values.reduce((b, v, pos) => withSetting(b, bit, pos, v), withEffect(this.stored[i], bit, code));
    }
    this.snapTones = Array.from({ length: 80 }, (_, i) => (!i ? "My Own SnapTone" : i < 50 ? `Tone ${i + 1}` : i < 54 ? `My Tone ${i - 49}` : `Empty ${i - 49}`));
    this.irs = Array.from({ length: 20 }, (_, i) => (i < 3 ? `My Cab ${i + 1}` : `User IR ${i + 1}`));
    this.names = this.stored.map((_, i) => `${patchName} ${i}`);
    this.slot = 0;
    this.current = this.stored[0]; // the working memory
    this.received = []; // payloads of every message that got through
    this.refused = []; //  and those a real pedal shouldn't be sent
    this.connected = false;
    this.zombie = false; // as Chrome on Android after its Bluetooth went off and on: "connected", but nothing gets out;
    // "new page": the same after loading the page again, when listening fails too
    this.connects = 0;
    this.closed = 0; // times the app closed the connection
    this.reachable = true; // in pairing mode and in range
    this.choosing = null; // an error for the browser's window to end with
    this.loseCommand = () => false; // (payload) => whether it never reaches the pedal
    this.losePacket = () => false; //  (payload) => whether it never reaches the app
    this.silent = false; // connected, but answers nothing
    this.busyUntil = 0;
    this.heard = { port: [], device: [] };
  }

  get mask() { return decodePatch(this.current).mask; }
  get volume() { return decodePatch(this.current).volume; }
  effect(moduleName) { return decodePatch(this.current).effects[MODULES.find((m) => m.name === moduleName).bit]; }
  setting(moduleName, pos) { return decodePatch(this.current).values[MODULES.find((m) => m.name === moduleName).bit][pos]; }
  isOn(moduleName) { return ((this.mask >>> MODULES.find((m) => m.name === moduleName).bit) & 1) === 1; }

  // ---------------------------------------------------------- done on the pedal itself

  switchModule(moduleName) {
    const { bit } = MODULES.find((m) => m.name === moduleName);
    this._set(bit, !this.isOn(moduleName));
    if (this.announces) this._announce([0x12, FN.module, ...u32Bytes(bit), ...u32Bytes(this.isOn(moduleName) ? 1 : 0)]);
  }

  turnKnob(moduleName, pos, value) {
    const { bit } = MODULES.find((m) => m.name === moduleName);
    this.current = withSetting(this.current, bit, pos, value);
    if (this.announces) this._announce([0x12, FN.setting, ...u32Bytes(bit), ...u32Bytes(pos), ...f32Bytes(value)]);
  }

  chooseEffect(moduleName, code) {
    const { bit } = MODULES.find((m) => m.name === moduleName);
    this._putEffect(bit, code);
    if (this.announces) this._announce([0x12, FN.effect, ...u32Bytes(bit), ...u32Bytes(bit), ...u32Bytes(code)]);
  }

  choosePatch(slot) {
    this.slot = slot;
    this.current = this.stored[slot]; // unsaved changes are gone, as on the real one
    if (this.announces) this._announce([0x12, FN.slot, slot, 0, 0, 0]);
  }

  drop() {
    if (!this.connected || this.zombie) return;
    this.connected = false;
    this.heard.port = [];
    [...this.heard.device].forEach((fn) => fn());
  }

  // ---------------------------------------------------------- navigator.bluetooth

  async requestDevice(options) {
    this.asked = options;
    if (this.choosing) throw this.choosing;
    const { heard } = this;
    return {
      name: this.name,
      addEventListener: (_, fn) => heard.device.push(fn),
      removeEventListener: (_, fn) => { heard.device = heard.device.filter((f) => f !== fn); },
      gatt: { connect: () => this._connect(), disconnect: () => { if (this.connected) this.closed++; this.drop(); } },
    };
  }

  async _connect() {
    this.connects++;
    if (!this.reachable && !this.zombie) throw error("NetworkError", "Bluetooth Device is no longer in range.");
    await sleep(this.clock, this.zombie ? 14 : 300);
    this.connected = true;
    return { getPrimaryService: async () => ({ getCharacteristic: async () => ({
      properties: { read: true, writeWithoutResponse: true, notify: true },
      addEventListener: (_, fn) => this.heard.port.push(fn),
      startNotifications: async () => {
        if (this.zombie === "new page") throw error("NotSupportedError", "GATT operation failed for unknown reason.");
        if (!this.connected) throw error("NetworkError", "GATT Server is disconnected.");
      },
      writeValueWithoutResponse: async (packet) => {
        if (this.zombie) throw error("NotSupportedError", "GATT operation failed for unknown reason.");
        if (!this.connected) throw error("NetworkError", "GATT Server is disconnected.");
        this._receive(Array.from(packet));
      },
    }) }) };
  }

  _receive(packet) {
    if (packet[0] !== 0x80 || packet[1] !== 0x80) return this.refused.push(packet);
    const { total, payload } = parseFrame(packet.slice(2));
    if (this.loseCommand(payload)) return;
    const [kind, fn] = payload;
    if (total === 1 && kind === 0x12 && payload.length === 2 && fn === FN.slot) this._answer([0x12, fn, this.slot, 0]);
    else if (total === 1 && kind === 0x12 && payload.length === 2 && fn === FN.patch) this._answer([0x12, fn, ...this.current]);
    else if (total === 1 && kind === 0x12 && payload.length === 2 && fn === FN.names) {
      this._answer([0x12, fn, ...this.names.flatMap((name, slot) => [slot, 0, 0, 0, ...text(name)])]);
    } else if (total === 1 && kind === 0x12 && payload.length === 2 && [FN.snapTones, FN.irs].includes(fn)) {
      const names = fn === FN.irs ? this.irs : this.snapTones;
      this._answer([0x12, fn, ...names.map((n) => (n.startsWith("My") ? 0 : 1)), ...names.flatMap(text)]);
    } else if (total === 1 && kind === 0x11 && payload.length === 6 && fn === FN.slot && u32(payload, 2) < 100) {
      if (this.reloads || u32(payload, 2) !== this.slot) this.current = this.stored[u32(payload, 2)];
      this.slot = u32(payload, 2);
      this._did(payload);
    } else if (total === 1 && kind === 0x11 && payload.length === 10 && fn === FN.volume && u32(payload, 2) === 0x2001 && u32(payload, 6) <= 100) {
      this.current = withVolume(this.current, u32(payload, 6));
      this._did(payload);
    } else if (total === 1 && kind === 0x11 && payload.length === 14 && fn === FN.setting && u32(payload, 2) < 10 && u32(payload, 6) < 8) {
      this.current = withSetting(this.current, u32(payload, 2), u32(payload, 6), f32(payload, 10));
      this._did(payload);
    } else if (total === 1 && kind === 0x11 && payload.length === 10 && fn === FN.module && u32(payload, 2) < 10 && u32(payload, 6) < 2) {
      this._set(u32(payload, 2), u32(payload, 6) === 1);
      this._did(payload);
    } else if (total === 1 && kind === 0x11 && payload.length === 14 && fn === FN.effect && u32(payload, 2) === u32(payload, 6) && effectsFor(u32(payload, 2)).includes(u32(payload, 10))) {
      this._putEffect(u32(payload, 2), u32(payload, 10));
      this._did(payload);
    } else return this.refused.push(packet);
    this.received.push(payload);
  }

  _set(bit, on) {
    this.current = withModules(this.current, (on ? this.mask | (1 << bit) : this.mask & ~(1 << bit)) >>> 0);
  }

  /** Another effect, with its settings at their defaults, as published for the real one. */
  _putEffect(bit, code) {
    this.current = defaultsOf(code).reduce((b, v, pos) => withSetting(b, bit, pos, v), withEffect(this.current, bit, code));
  }

  /** Its answer to a change. */
  _did(payload) {
    if (this.answers) this._answer([0x14, 0x08, 0x00]);
    if (this.repeats) this._answer([0x12, ...payload.slice(1)]);
  }

  _answer(payload) { if (!this.silent) this._say(payload); }

  /** After what it's saying, or in the middle of it: which the real one does isn't known. */
  _announce(payload) {
    if (!this.interleaves) return this._say(payload);
    const { busyUntil } = this;
    this.busyUntil = 0;
    this._say(payload);
    this.busyUntil = busyUntil;
  }

  /** One packet after another, about as fast as the real one. */
  _say(payload) {
    const total = Math.ceil(payload.length / PIECE);
    for (let i = 0; i < total; i++) {
      const piece = payload.slice(i * PIECE, (i + 1) * PIECE);
      this.busyUntil = Math.max(this.busyUntil + (i ? this.pieceMs : 0), this.clock.now() + this.answerMs);
      const to = this.heard.port; // whoever listens now, not after a reconnection
      this.clock.setTimeout(() => {
        if (!this.connected || to !== this.heard.port || this.losePacket(piece, i)) return;
        const bytes = new Uint8Array([9, 9, 0x80, 0x80, ...buildFrame(total, i, piece)]); // the browser's view needn't start at the buffer's start
        to.forEach((fn) => fn({ target: { value: new DataView(bytes.buffer, 2) } }));
      }, this.busyUntil - this.clock.now());
    }
  }
}

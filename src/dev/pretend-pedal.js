// A pretend GP-50 on Bluetooth, for the tests and for index.html?pretend. It stands in for
// navigator.bluetooth. Its packets have the form our pedal's had on 2026-12-28: pieces of
// 100 bytes, each message whole in one packet, 80 80 F0 ... F7.
//
// Seen in our pedal's log of 2026-12-29: it answers a module message with 14 08 00, and
// announces a module or patch changed on it with 12 49 and 12 43.

import { buildFrame, decodeModules, FN, MODULES, parseFrame, u32, withModules } from "../core/gp50.js";
import { realClock, sleep } from "../core/clock.js";

const PIECE = 100;
const u32Bytes = (v) => [v & 0xff, (v >>> 8) & 0xff, 0, 0];
const error = (name, text) => Object.assign(new Error(text), { name });

export class PretendPedal {
  constructor({ body, clock = realClock, patchName = "Pretend", name = "GP-50 BLE", answerMs = 20, pieceMs = 100, answers = true, announces = true, interleaves = false }) {
    Object.assign(this, { clock, name, answerMs, pieceMs, answers, announces, interleaves });
    this.stored = Array.from({ length: 100 }, (_, i) => withModules(body, i ? (0x19f ^ (i * 37)) & 0x3ff : 0x19f));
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

  get mask() { return decodeModules(this.current); }
  isOn(moduleName) { return ((this.mask >>> MODULES.find((m) => m.name === moduleName).bit) & 1) === 1; }

  // ---------------------------------------------------------- done on the pedal itself

  switchModule(moduleName) {
    const { bit } = MODULES.find((m) => m.name === moduleName);
    this._set(bit, !this.isOn(moduleName));
    if (this.announces) this._announce([0x12, FN.module, ...u32Bytes(bit), ...u32Bytes(this.isOn(moduleName) ? 1 : 0)]);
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
      this._answer([0x12, fn, ...this.names.flatMap((name, slot) => [slot, 0, 0, 0, ...Array.from({ length: 16 }, (_, i) => name.charCodeAt(i) || 0)])]);
    } else if (total === 1 && kind === 0x11 && payload.length === 10 && fn === FN.module && u32(payload, 2) < 10 && u32(payload, 6) < 2) {
      this._set(u32(payload, 2), u32(payload, 6) === 1);
      if (this.answers) this._answer([0x14, 0x08, 0x00]);
    } else return this.refused.push(packet);
    this.received.push(payload);
  }

  _set(bit, on) {
    this.current = withModules(this.current, (on ? this.mask | (1 << bit) : this.mask & ~(1 << bit)) >>> 0);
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

// A Bluetooth link to the GP-50 that mends itself: whole MIDI messages in and out, through
// Web Bluetooth. Knows nothing of what the messages mean.
//
//   packet = header, then for each message: time stamp, the message
//   A long SysEx goes on in the next packet: header, more data. Header and time stamps are
//   0x80-0xFF; data is below 0x80. Our pedal sends each message whole, up to 212 bytes.
//
// "connected" means that the pedal has answered, not that the browser says so. On Android,
// when Bluetooth is turned off and on, Chrome isn't told that the connection is gone: it
// reports no loss, opens the dead connection again in 15 ms, even after disconnecting, and
// only sending fails (our log of 2026-12-29; Chromium's BluetoothDeviceAndroid keeps its
// gatt_connected_). The page can't mend that, only notice it: see `stuck`.
//
// Grown from the IR & NAM Manager's src/core/ble-midi.js, which read names from our pedal
// on 2026-12-28. New here: reconnecting, and longer messages out (32 bytes for on/off).

import { sleep, within } from "./clock.js";
import { toHex } from "./gp50.js";

export const MIDI_SERVICE = "03b80e5a-ede8-4b33-a751-6ce34ec4c700";
export const MIDI_CHARACTERISTIC = "7772e5db-3868-4112-a1a9-f2669d106bf3";
/** The most that published code sends the pedal in one packet. */
const PACKET_MAX = 100;
const FIRST_TRIES = 3; // connecting fails now and then on our pedal, and works on the next try
const SEND_TRIES = 2; // the browser refusing twice in a row means the connection is gone
const STUCK_AFTER = 3; // connections in a row that turn out to be dead
const TOO_QUICK_MS = 100; // a real connection took 1157 ms to open, a dead one 14 (log of 2026-12-29)
export const LINK_TIMING = Object.freeze({ stepMs: 15000, againMs: 500, againMaxMs: 5000, sendAgainMs: 100 });

export function toPacket(msg) {
  const packet = Uint8Array.from([0x80, 0x80, ...msg]);
  if (packet.length > PACKET_MAX) throw new Error(`${packet.length} bytes don't fit a packet of ${PACKET_MAX}`);
  return packet;
}

/** Puts SysEx messages back together: push(packet) calls onMessage with each whole one. Other MIDI is only reported. */
export function unpacker(onMessage, onOther = () => {}) {
  let sysex = null; // the one being collected, over several packets
  const breakOff = () => {
    if (sysex) onOther(`a message broke off after ${sysex.length} bytes`);
    sysex = null;
  };
  return {
    push(packet) {
      if (!(packet[0] >= 0x80)) return onOther(`not a BLE-MIDI packet: ${toHex(packet)}`);
      for (let i = 1; i < packet.length; i++) {
        let b = packet[i];
        if (b < 0x80) {
          sysex?.push(b);
          continue;
        }
        const ends = sysex && b === 0xf7; // some senders leave out the time stamp before F7
        const stamped = packet[i + 1] >= 0x80 && !(ends && packet[i + 1] !== 0xf7);
        if (stamped) b = packet[++i];
        if (b === 0xf0) {
          breakOff();
          sysex = [b];
        } else if (b === 0xf7) {
          if (sysex) onMessage(Uint8Array.from([...sysex, b]));
          sysex = null;
        } else if (stamped && b < 0xf0) {
          breakOff();
          onOther(`ordinary MIDI: ${toHex(packet.slice(i, i + 3))}`);
        }
      }
    },
  };
}

/** States: "off", "connecting" (first time), "connected", "reconnecting". */
export class BleLink {
  constructor({ bluetooth, log, clock, timing = LINK_TIMING }) {
    Object.assign(this, { bluetooth, log, clock, timing });
    this.state = "off";
    this.onState = () => {};
    this.onMessage = () => {};
    this.probe = async () => {}; // must reject unless the pedal answers
    this.stuck = false; // the browser keeps handing out a dead connection
    this.device = null;
    this.port = null;
    this.run = 0; // goes up whenever what was under way no longer counts
    bluetooth?.addEventListener?.("availabilitychanged", ({ value }) => {
      log.info(`Bluetooth on this device is ${value ? "on" : "off"}`);
      if (!value && this.state === "connected") this._lost("Bluetooth was turned off on this device", true);
    });
    this._gone = () => { if (this.state === "connected") this._lost("the connection was lost"); };
  }

  /** Lets the user choose the pedal in the browser's own window. Call it straight from a click. */
  async connect() {
    if (this.state !== "off") return;
    if (!this.bluetooth) throw new Error("This browser can't use Bluetooth. Use Chrome or Edge, on Android or a computer.");
    const run = ++this.run;
    this.stuck = false;
    this._set("connecting");
    try {
      const device = await this.bluetooth.requestDevice({ filters: [{ services: [MIDI_SERVICE] }, { namePrefix: "GP-50" }], optionalServices: [MIDI_SERVICE] });
      if (run !== this.run) return;
      this.log.info(`Bluetooth: "${device.name}" chosen`);
      if (!/GP-50(?!\d)/i.test(device.name ?? "")) throw new Error(`“${device.name ?? "That device"}” isn't a GP-50. Choose “GP-50 BLE”.`);
      this.device = device;
      device.addEventListener("gattserverdisconnected", this._gone);
      await this._openUntil(run, FIRST_TRIES);
    } catch (e) {
      if (run !== this.run) return;
      this.log.error(`Connecting: ${e.name}: ${e.message}`);
      this.disconnect();
      if (e.name === "NotFoundError") throw new Error("No pedal was chosen. If GP-50 BLE wasn't listed, put the pedal in pairing mode.");
      throw e;
    }
  }

  disconnect() {
    this.run++;
    this.port = null;
    const device = this.device;
    this.device = null;
    this._set("off");
    device?.removeEventListener("gattserverdisconnected", this._gone);
    device?.gatt.disconnect();
  }

  /** For a link that looks alive but isn't: the pedal has stopped answering. */
  restart(why) {
    if (this.state !== "connected") return;
    this._lost(why, true);
  }

  /** Resolves once the browser has taken it, which doesn't prove the pedal got it. If it can't be sent, the connection is taken for lost. */
  async send(msg) {
    const { port, run } = this;
    if (!port) throw new Error("not connected");
    const packet = toPacket(msg);
    this.log.debug(`-> ${toHex(packet)}`);
    const stillOurs = () => { if (run !== this.run) throw new Error("the connection was lost"); };
    for (let attempt = 1; ; attempt++) {
      try {
        await (port.properties.writeWithoutResponse ? port.writeValueWithoutResponse(packet) : port.writeValueWithResponse(packet));
        return stillOurs();
      } catch (e) {
        stillOurs();
        this.log.warn(`Sending, try ${attempt} of ${SEND_TRIES}: ${e.message}`);
        if (attempt === SEND_TRIES) {
          if (this.state === "connected") this._lost("the browser can't send any more", true);
          throw Object.assign(new Error(`couldn't send: ${e.message}`), { unsent: true });
        }
        await sleep(this.clock, this.timing.sendAgainMs);
        stillOurs();
      }
    }
  }

  _set(state) {
    if (state === this.state) return;
    this.log.info(`Bluetooth: ${this.state} -> ${state}`);
    this.state = state;
    this.onState(state);
  }

  _lost(why, stillOpen = false) {
    this.log.warn(`Bluetooth: ${why}`);
    this.port = null;
    const run = ++this.run;
    this._set("reconnecting");
    if (stillOpen) this.device?.gatt.disconnect(); // before the new connection is asked for
    // After the state is out, so a listener that disconnects at once is respected.
    if (run === this.run) this._openUntil(run, Infinity);
  }

  async _openUntil(run, tries) {
    let dead = 0; // connections in a row that opened, but were dead
    for (let attempt = 1; run === this.run; attempt++) {
      const t0 = this.clock.now();
      const { device } = this;
      try {
        const port = await this._open(run);
        if (run !== this.run) return;
        this.log.info(`Bluetooth: open on try ${attempt}, in ${Math.round(this.clock.now() - t0)} ms`);
        this.port = port;
        await this.probe();
        if (run !== this.run) return;
        this.stuck = false;
        this._set("connected");
        return;
      } catch (e) {
        if (run !== this.run) return;
        this.port = null;
        this.log.warn(`Bluetooth, try ${attempt}: ${e.step ?? "asking"}: ${e.name}: ${e.message}`);
        dead = e.unsent || e.dead ? dead + 1 : 0;
        if (this.stuck !== dead >= STUCK_AFTER) {
          this.stuck = !this.stuck;
          if (this.stuck) this.log.warn("The browser keeps handing out a dead connection: the browser has to be stopped");
          this.onState(this.state);
        }
        device.gatt.disconnect(); // also gives up a try that's still under way
        if (attempt >= tries) throw new Error(this.stuck ? "The browser is holding on to an old, dead connection." : `Couldn't connect to the pedal (${e.step ? `${e.step}: ` : ""}${e.message}). Put it in pairing mode and try again.`);
        await sleep(this.clock, Math.min(this.timing.againMs * attempt, this.timing.againMaxMs));
      }
    }
  }

  async _open(run) {
    // A dead connection "opens" at once, then fails: at the first message if the page has listened
    // on it before, but already at listening if the page is new.
    let quick = false;
    const step = async (name, job) => {
      try {
        return await within(this.clock, this.timing.stepMs, job);
      } catch (e) {
        throw Object.assign(new Error(e.message), { name: e.name, step: name, dead: quick });
      }
    };
    const t0 = this.clock.now();
    const server = await step("connecting", this.device.gatt.connect());
    const ms = Math.round(this.clock.now() - t0);
    quick = ms < TOO_QUICK_MS;
    this.log.info(`Bluetooth: the browser says connected, after ${ms} ms`);
    const service = await step("finding MIDI", server.getPrimaryService(MIDI_SERVICE));
    const port = await step("finding MIDI", service.getCharacteristic(MIDI_CHARACTERISTIC));
    const messages = unpacker((msg) => this.onMessage(msg), (text) => this.log.info(`Bluetooth: ${text}`));
    const listener = this.listener = {}; // the browser may give the same port again, with the listeners of earlier tries still on it
    port.addEventListener("characteristicvaluechanged", ({ target: { value } }) => {
      if (run !== this.run || listener !== this.listener) return; // from a connection, or a try, that's gone
      const packet = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
      this.log.debug(`<- ${toHex(packet)}`);
      messages.push(packet);
    });
    await step("listening", port.startNotifications());
    return port;
  }
}

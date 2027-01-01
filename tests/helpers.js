import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BleLink } from "../src/core/ble-link.js";
import { Live } from "../src/core/live.js";
import { Logger } from "../src/core/log.js";
import { MODULES } from "../src/core/gp50.js";
import { PretendPedal } from "../src/dev/pretend-pedal.js";

const real = JSON.parse(readFileSync(new URL("fixtures/real.json", import.meta.url), "utf8"));
export const bytes = (hex) => hex.split(" ").map((h) => parseInt(h, 16));
export const realBody = bytes(real.patchBody);
export const realSettings = { sent: bytes(real.settings.sent), packets: real.settings.packets.map(bytes) };
export const bitOf = (name) => MODULES.find((m) => m.name === name).bit;

/** Time that moves only when told to, in fixed steps, so no test depends on the computer's speed. */
export class TestClock {
  constructor() { this.time = 1000; this.timers = []; this.n = 0; }
  now() { return this.time; }
  setTimeout(fn, ms) {
    const timer = { fn, at: this.time + Math.max(0, ms), n: this.n++ };
    this.timers.push(timer);
    return timer;
  }
  clearTimeout(timer) { this.timers = this.timers.filter((t) => t !== timer); }
  async run(ms) {
    const until = this.time + ms;
    for (;;) {
      await new Promise((r) => setImmediate(r)); // lets every promise that can go on, go on
      const next = this.timers.filter((t) => t.at <= until).sort((a, b) => a.at - b.at || a.n - b.n)[0];
      if (!next) break;
      this.clearTimeout(next);
      this.time = next.at;
      next.fn();
    }
    this.time = until;
  }
}

/** A pretend pedal with the app on it, connected unless told otherwise. */
export async function rig({ connect = true, ...options } = {}) {
  const clock = new TestClock();
  const log = new Logger({ now: () => clock.now() });
  log.debugEnabled = true;
  const pedal = new PretendPedal({ body: realBody, clock, ...options });
  const link = new BleLink({ bluetooth: pedal, log, clock });
  const live = new Live({ link, log, clock });
  const press = (name) => live.press(bitOf(name));
  // What the page last drew, not what it would draw if asked now.
  let drawn = {};
  live.onChange = () => { drawn = Object.fromEntries(MODULES.map((m) => [m.name, live.module(m.bit)])); };
  const shows = (name) => drawn[name] ?? null;
  if (connect) {
    const connecting = link.connect(); // done once the pedal has answered, which takes time
    await clock.run(8000);
    await connecting;
  }
  /** Moves a setting as a slider does. */
  const change = (name, pos, value) => live.change(bitOf(name), pos, value);
  return { clock, log, pedal, link, live, press, shows, change };
}

/** The same counts; a drop's time is by the page's own clock, so that is left out. */
export function agreesOnCounts(a, b) {
  const plain = ({ drops, ...rest }) => ({ ...rest, drops: drops.map((d) => d.backAfterMs) });
  assert.deepEqual(plain(a), plain(b));
}

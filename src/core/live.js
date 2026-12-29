// Live control of one GP-50: keeps the modules' state, sends each press, checks that the
// pedal did it, and counts how that goes.
//
// A press is sent at once. When no more presses come for a moment, the patch is read back
// and compared: that read, not the pedal's short answer, is what proves a press. A press
// the pedal didn't do is sent again; that is safe, as the message says "on" or "off", not
// "switch". Changes made on the pedal are taken over, never fought.
//
// One message at a time: other projects report that the pedal locks up if they outrun it.

import { sleep } from "./clock.js";
import { blockerOf, decodeModules, decodeNames, decodeSlot, mayBeSent, meaningOf, moduleMessage, MODULES, nameOf, parseFrame, readMessage, Reply, toHex } from "./gp50.js";

export const TIMING = Object.freeze({
  answerMs: 300, //      for the pedal's short answer to a press
  checkAfterMs: 400, //  after the last press, before reading back
  firstPieceMs: 1500, // for a reply to begin
  nextPieceMs: 600, //   and for each further piece: 100 ms apart as a rule, 336 at most (log of 2026-12-29)
  lateMs: 100, //        for a piece still missing when the last has come
  quietMs: 300, //       before asking again
  settleMs: 150, //      after the pedal says its patch changed; it may still be stepping
  slotEveryMs: 3000, //  is it there, and on the same patch?
  patchEveryMs: 20000, // has anything changed without a word?
});
export const TRIES = 3;

const newStats = () => ({
  presses: 0, confirmed: 0, missed: 0, failed: 0, notChecked: 0,
  noAnswer: 0, delays: [], drops: [], rereads: 0, unannounced: 0, connectedMs: 0,
});

export class Live {
  constructor({ link, log, clock, timing = TIMING }) {
    Object.assign(this, { link, log, clock, timing });
    this.onChange = () => {};
    this.note = ""; // the last thing the player should know
    this.stats = newStats();
    this.names = null; // of all patches, once read
    this._forget();
    this.since = null; // connected since
    this.dropped = false; // whether the last drop in the counts is still going on
    this.waiter = null; // who gets the next frames
    this.run = 0;
    link.onMessage = (msg) => this._message(msg);
    link.onState = (state) => this._linkState(state);
    link.probe = () => this._ask("slot");
    this.was = link.state;
  }

  /** The current patch's name, once it has been read. */
  get name() { return this.names?.[this.slot] ?? ""; }

  /**
   * `on` is the module's own setting; `blocked` means it makes no sound even so.
   * @returns {{on: boolean, waiting: boolean, blocked: boolean} | null} null while it isn't known
   */
  module(bit) {
    if (!this.ready) return null;
    const want = this.toSend.get(bit) ?? this.unchecked.get(bit);
    const blocker = blockerOf(bit);
    return {
      on: want ? want.on : ((this.mask >>> bit) & 1) === 1,
      waiting: Boolean(want),
      blocked: blocker !== null && this.module(blocker).on,
    };
  }

  press(bit) {
    const now = this.module(bit);
    if (!now) return;
    this.stats.presses++;
    this.note = "";
    const before = this.toSend.get(bit); // pressed again before it went out
    this.toSend.set(bit, { on: !now.on, at: this.clock.now(), tries: 0, presses: (before?.presses ?? 0) + 1 });
    this.lastPress = this.clock.now();
    this._wake();
    this.onChange();
  }

  /** The counts so far; connected time up to now. */
  results() {
    return { ...this.stats, connectedMs: this.stats.connectedMs + (this.since === null ? 0 : this.clock.now() - this.since) };
  }

  /** The counts, for after the page is loaded again; its clock starts from zero then. */
  carry() {
    const now = this.clock.now();
    const stats = this.results();
    return { stats: { ...stats, drops: stats.drops.map(({ at, backAfterMs }) => ({ ago: now - at, backAfterMs })) }, dropped: this.dropped };
  }

  takeUp({ stats, dropped }) {
    const now = this.clock.now();
    this.stats = { ...newStats(), ...stats, drops: stats.drops.map(({ ago, backAfterMs }) => ({ at: now - ago, backAfterMs })) };
    this.dropped = dropped;
  }

  startOver() {
    this._giveUpPresses();
    this.stats = newStats();
    if (this.since !== null) this.since = this.clock.now();
    this.dropped = false;
    this.note = "";
    this.log.info("Counts set back to zero");
    this.onChange();
  }

  // ------------------------------------------------------------ the link

  _forget() {
    this.ready = false;
    this.slot = null;
    this.mask = 0;
    this.toSend = new Map(); //    bit -> {on, at, tries, presses}
    this.unchecked = new Map(); // bit -> {on, tries, presses}: sent, not yet read back
    this.staleAt = null; // when to read everything again
    this.lastPress = this.lastSlot = this.lastPatch = 0;
  }

  _giveUpPresses() {
    for (const p of [...this.toSend.values(), ...this.unchecked.values()]) this.stats.notChecked += p.presses;
    this.toSend.clear();
    this.unchecked.clear();
  }

  _linkState(state) {
    if (state === this.was) return this.onChange(); // only `stuck` changed
    this.was = state;
    const now = this.clock.now();
    if (state === "connected") {
      this.since = now;
      const drop = this.stats.drops.at(-1);
      if (this.dropped) {
        this.dropped = false;
        drop.backAfterMs = now - drop.at;
        this.log.info(`Back after ${Math.round(drop.backAfterMs)} ms`);
      }
      this._work(++this.run);
    } else {
      if (this.since !== null) {
        this.stats.connectedMs += now - this.since;
        this.since = null;
        if (state === "reconnecting") this.stats.drops.push({ at: now, backAfterMs: null });
        this.dropped = state === "reconnecting";
      }
      this.run++;
      this._giveUpPresses();
      this._forget();
      if (state === "off") this.names = null; // they may be edited before the next time
      this.waiter?.fail(new Error("the connection was lost"));
      this._wake();
    }
    this.onChange();
  }

  // ------------------------------------------------------------ the work, one thing at a time

  async _work(run) {
    try {
      this.staleAt = this.clock.now(); // so the first thing done is to read everything
      while (run === this.run) {
        const job = this._next();
        if (job.wait > 0) await this._rest(job.wait);
        else await job.do();
        this.onChange();
      }
    } catch (e) {
      if (run !== this.run) return; // the link is gone; it starts this again when it's back
      this.log.error(e.message);
      this.link.restart(`starting the connection again: ${e.message}`);
    }
  }

  _next() {
    const now = this.clock.now();
    if (this.staleAt !== null) return { wait: this.staleAt - now, do: () => this._readAll() };
    if (this.toSend.size) return { wait: 0, do: () => this._sendPress() };
    if (this.unchecked.size) return { wait: this.lastPress + this.timing.checkAfterMs - now, do: () => this._check() };
    const patch = { wait: this.lastPatch + this.timing.patchEveryMs - now, do: () => this._readAll() };
    const slot = { wait: this.lastSlot + this.timing.slotEveryMs - now, do: () => this._lookAtSlot() };
    return patch.wait <= slot.wait ? patch : slot;
  }

  _rest(ms) {
    return new Promise((resolve) => {
      const timer = this.clock.setTimeout(() => this._wake(), ms);
      this.wakeUp = () => { this.clock.clearTimeout(timer); resolve(); };
    });
  }

  _wake() {
    const wake = this.wakeUp;
    this.wakeUp = null;
    wake?.();
  }

  async _sendPress() {
    const [bit, press] = this.toSend.entries().next().value;
    this.toSend.delete(bit);
    const earlier = this.unchecked.get(bit)?.presses ?? 0;
    this.unchecked.set(bit, { on: press.on, tries: press.tries + 1, presses: press.presses + earlier });
    const what = `${nameOf(bit)} ${press.on ? "on" : "off"}${press.tries ? `, sent again (try ${press.tries + 1})` : ""}`;
    const answered = this._answer(bit, press.on);
    const { run } = this;
    try {
      await this._send(moduleMessage(bit, press.on));
    } catch (e) {
      if (run !== this.run) return;
      this.log.warn(`${what}: couldn't send: ${e.message}`); // the check will send it again
      this.waiter?.done(false);
    }
    const ok = await answered;
    if (run !== this.run) return;
    if (!ok) this.stats.noAnswer++;
    const ms = this.clock.now() - press.at;
    if (ok && !press.tries) this.stats.delays.push(ms);
    this.log.info(`${what}: ${ok ? `answered ${Math.round(ms)} ms after the press` : "no answer"}`);
  }

  _answer(bit, on) {
    return new Promise((resolve) => {
      const done = (ok) => {
        this.clock.clearTimeout(timer);
        this.waiter = null;
        resolve(ok);
      };
      const timer = this.clock.setTimeout(() => done(false), this.timing.answerMs);
      this.waiter = {
        done, fail: () => done(false),
        frame: ({ total, payload }) => {
          if (total !== 1) return false;
          const m = meaningOf(payload);
          if (m.kind !== "ack" && !(m.kind === "module" && m.bit === bit && m.on === on)) return false;
          this.log.info(`The pedal's answer: ${toHex(payload)}`);
          done(true);
          return true;
        },
      };
    });
  }

  /** Reads back the patch, and settles every press sent before it. */
  async _check() {
    const mask = await this._read("patch", { giveWay: true });
    if (mask === null || this.staleAt !== null) return; // later, or with everything else
    const isOn = (bit) => ((mask >>> bit) & 1) === 1;
    if ([...this.unchecked].some(([bit, p]) => isOn(bit) !== p.on && !this.toSend.has(bit))) {
      // Before sending anything again: is it still the same patch?
      if (await this._read("slot") !== this.slot) {
        this.stats.unannounced++;
        this.log.warn("The patch changed without a word from the pedal");
        this._patchChanged();
        return;
      }
      if (this.staleAt !== null) return;
    }
    this._takeOver(mask);
    for (const [bit, p] of [...this.unchecked]) {
      if (this.toSend.has(bit)) continue; // pressed again meanwhile: checked with that press
      this.unchecked.delete(bit);
      if (isOn(bit) === p.on) {
        this.stats.confirmed += p.presses;
        continue;
      }
      if (p.tries === 1) this.stats.missed++;
      this.log.warn(`${nameOf(bit)} isn't ${p.on ? "on" : "off"} after try ${p.tries} of ${TRIES}`);
      if (p.tries < TRIES) this.toSend.set(bit, { ...p, at: this.clock.now() });
      else {
        this.stats.failed += p.presses;
        this.note = `${nameOf(bit)} didn't turn ${p.on ? "on" : "off"}. Press it again.`;
      }
    }
  }

  /** Is the pedal still there, and on the same patch? */
  async _lookAtSlot() {
    const slot = await this._read("slot");
    if (slot === this.slot || this.staleAt !== null) return;
    this.stats.unannounced++;
    this.log.warn(`The pedal is on another patch (${slot}), and didn't say so`);
    this._patchChanged();
  }

  async _readAll() {
    const told = this.staleAt !== null; // the pedal said that something changed
    this.staleAt = null;
    const slot = await this._read("slot");
    if (slot !== this.slot) {
      if (this.slot !== null) this.log.info(`Patch ${this.slot} -> ${slot}`);
      this._giveUpPresses(); // they were meant for the other patch
      this.ready = false;
      this.slot = slot;
      this.onChange();
    }
    if (!this.names) await this._readNames();
    const mask = await this._read("patch", { giveWay: this.ready });
    if (mask === null && told) this.staleAt ??= this.clock.now();
    if (mask === null || this.staleAt !== null) return;
    const mine = [...this.toSend.keys(), ...this.unchecked.keys()];
    const silent = told || !this.ready ? [] : MODULES.filter(({ bit }) => ((this.mask ^ mask) >>> bit) & 1 && !mine.includes(bit));
    if (silent.length) {
      this.stats.unannounced += silent.length;
      this.log.warn(`Changed without a word from the pedal: ${silent.map((m) => m.name).join(", ")}`);
    }
    this._takeOver(mask);
    this.ready = true;
  }

  /** Once per Connect, before the buttons work, as it takes 2-3 s: after that a name is there at once. */
  async _readNames() {
    const { run } = this;
    try {
      this.names = await this._read("names", { keep: new Reply("names") });
    } catch (e) {
      if (run !== this.run) throw e;
      this.names = []; // the modules matter more: carry on without
      this.log.warn(`No patch names: ${e.message}`);
    }
  }

  _takeOver(mask) {
    this.mask = mask;
    this.lastPatch = this.clock.now();
  }

  _patchChanged() {
    this._giveUpPresses();
    this.ready = false;
    this.staleAt = this.clock.now() + this.timing.settleMs;
    this._wake();
  }

  // ------------------------------------------------------------ messages

  /**
   * @param giveWay return null if a read fails while a press is waiting to go out
   * @param {Reply} keep collects the pieces of every try together: for what doesn't change meanwhile
   */
  async _read(what, { giveWay = false, keep = null } = {}) {
    for (let attempt = 1; ; attempt++) {
      const { run } = this;
      try {
        const data = await this._ask(what, keep);
        const value = { slot: decodeSlot, patch: decodeModules, names: decodeNames }[what](data);
        this.lastSlot = this.clock.now(); // any answer shows it's there
        return value;
      } catch (e) {
        if (run !== this.run) throw e;
        this.log.warn(`Reading the ${what}, try ${attempt} of ${TRIES}: ${e.message}`);
        if (attempt === TRIES) throw new Error(`the pedal didn't answer ${TRIES} times`);
        this.stats.rereads++;
        if (giveWay && !this.toSend.size) await this._rest(this.timing.quietMs); // a press ends this rest
        else if (!giveWay) await sleep(this.clock, this.timing.quietMs); // so what's late isn't taken for the next answer
        if (run !== this.run) throw e;
        if (giveWay && this.toSend.size) return null;
      }
    }
  }

  _ask(what, keep = null) {
    return new Promise((resolve, reject) => {
      const reply = keep ?? new Reply(what);
      const t0 = this.clock.now();
      let timer;
      const end = (settle, value) => {
        this.clock.clearTimeout(timer);
        this.waiter = null;
        settle(value);
      };
      const fail = (e) => end(reject, e);
      const wait = (ms) => {
        this.clock.clearTimeout(timer);
        timer = this.clock.setTimeout(() => (reply.whole() ? end(resolve, reply.whole()) : fail(new Error(reply.progress()))), ms);
      };
      this.waiter = {
        what, fail, done: () => {},
        frame: (f) => {
          if (!reply.takes(f)) return false;
          try {
            const data = reply.push(f);
            const last = f.index === f.total - 1;
            // With pieces kept from before, it may be whole while the pedal is still sending: hear it out.
            if (!data || (keep && !last)) wait(last ? this.timing.lateMs : this.timing.nextPieceMs);
            else {
              this.log.debug(`Read the ${what} in ${Math.round(this.clock.now() - t0)} ms`);
              end(resolve, data);
            }
          } catch (e) {
            fail(e);
          }
          return true;
        },
      };
      wait(this.timing.firstPieceMs);
      this._send(readMessage(what)).catch(fail);
    });
  }

  /** The only way out to the pedal. */
  async _send(msg) {
    if (!mayBeSent(msg)) throw new Error(`Refused to send (not on the list): ${toHex(msg)}`);
    await this.link.send(msg);
  }

  _message(msg) {
    let frame;
    try {
      frame = parseFrame(msg);
    } catch (e) {
      this.log.warn(`A damaged message, left out: ${e.message}`);
      return;
    }
    if (this.waiter?.frame(frame)) return;
    if (frame.index > 0 || frame.total > 1) return this.log.info(`Part of no answer awaited: ${toHex(frame.payload)}`);
    this._unasked(frame.payload);
  }

  /** The pedal says something by itself: something was changed on it. */
  _unasked(payload) {
    const m = meaningOf(payload);
    this.log.info(`The pedal says: ${toHex(payload)}${m.kind === "module" ? ` (${nameOf(m.bit)} ${m.on ? "on" : "off"})` : ""}`);
    if (m.kind === "patch" && m.slot === null) {
      this.staleAt = this.clock.now() + this.timing.settleMs; // perhaps only a save: keep the buttons until the read says otherwise
      this._wake();
    } else if (m.kind === "patch") {
      this._patchChanged();
    } else if (m.kind === "module") {
      // A read under way may have been answered before this change: read again.
      if (!this.ready || this.waiter?.what === "patch") this.staleAt = this.clock.now() + this.timing.settleMs;
      const sent = this.unchecked.get(m.bit);
      if (sent && sent.on !== m.on) { // changed on the pedal after our press: that wins
        this.stats.notChecked += sent.presses;
        this.unchecked.delete(m.bit);
      }
      this.mask = m.on ? (this.mask | (1 << m.bit)) >>> 0 : (this.mask & ~(1 << m.bit)) >>> 0;
    }
    this.onChange();
  }
}

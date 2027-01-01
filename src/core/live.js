// Live control of one GP-50: keeps the modules' state, sends each press, checks that the
// pedal did it, and counts how that goes.
//
// A press is sent at once. When no more presses come for a moment, the patch is read back
// and compared: that read, not the pedal's short answer, is what proves a press. A press
// the pedal didn't do is sent again; that is safe, as the message says "on" or "off", not
// "switch". Changes made on the pedal are taken over, never fought.
//
// Settings and the volume work the same way, but only the newest value goes out: a slider
// makes more of them than the pedal can take. A patch change is proven by asking the pedal
// which patch it is on. Choosing an effect puts its settings to their defaults, so if that has
// to be sent again, so do the settings changed after it.
//
// One message at a time: other projects report that the pedal locks up if they outrun it.

import { sleep } from "./clock.js";
import { choicesFor, defaultsOf, effectOf, effectsFor, fit, isLocked, placeOf, valueText } from "./effects.js";
import { blockerOf, decodeNames, decodePatch, decodePlaces, decodeSlot, effectMessage, mayBeSent, meaningOf, moduleMessage, MODULES, nameOf, parseFrame, patchMessage, readMessage, Reply, settingMessage, SLOTS, toHex, VOLUME_MAX, volumeMessage } from "./gp50.js";

export const TIMING = Object.freeze({
  answerMs: 300, //      for the pedal's short answer to a press
  checkAfterMs: 400, //  after the last press, before reading back
  checkSettingsMs: 1200, // after the last slider move: longer, as a read holds up the next move
  echoMs: 2000, //       for the pedal to repeat a change of ours; it isn't one made on the pedal
  firstPieceMs: 1500, // for a reply to begin
  nextPieceMs: 600, //   and for each further piece: 100 ms apart as a rule, 336 at most (log of 2026-12-29)
  lateMs: 100, //        for a piece still missing when the last has come
  quietMs: 300, //       before asking again
  settleMs: 150, //      after the pedal says its patch changed; it may still be stepping
  slotEveryMs: 3000, //  is it there, and on the same patch?
  patchEveryMs: 20000, // has anything changed without a word?
});
export const TRIES = 3;
const DECODE = { slot: decodeSlot, patch: decodePatch, names: decodeNames, snapTones: decodePlaces(80), irs: decodePlaces(20) };
const VOLUME = "volume";
const keyOf = (bit, pos) => `${bit}:${pos}`;
const effectKey = (bit) => keyOf(bit, "effect");
const same = (a, b) => Math.abs(a - b) < 0.01;

const newStats = () => ({
  presses: 0, confirmed: 0, missed: 0, failed: 0, notChecked: 0,
  noAnswer: 0, delays: [], drops: [], rereads: 0, unannounced: 0, connectedMs: 0,
  patches: 0, patchesMissed: 0, patchesFailed: 0, //    patch changes made here
  settings: 0, settingsMissed: 0, settingsFailed: 0, // messages sent for settings, effects and volume
});

export class Live {
  constructor({ link, log, clock, timing = TIMING }) {
    Object.assign(this, { link, log, clock, timing });
    this.onChange = () => {};
    this.note = ""; // the last thing the player should know
    this.stats = newStats();
    this.names = null; // of all patches, once read
    this.lists = {}; //   the pedal's SnapTones and user IRs: {name, loaded}[]
    this.own = null; //   {slot, effects: {code, values}[]}: what the patch had, by module
    this.holding = false; // a finger is on a slider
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

  /** The patch the pedal is on, or is being sent to. */
  get shownSlot() { return this.wantSlot?.slot ?? this.slot; }

  /** Its name, once the names have been read. */
  get name() { return this.names?.[this.shownSlot] ?? ""; }

  /**
   * `on` is the module's own setting; `blocked` means it makes no sound even so.
   * @returns {{on: boolean, waiting: boolean, blocked: boolean} | null} null while it isn't known
   */
  module(bit) {
    if (!this.ready) return null;
    const want = this.toSend.get(bit) ?? this.unchecked.get(bit);
    const blocker = blockerOf(bit);
    return {
      on: want ? want.on : ((this.patch.mask >>> bit) & 1) === 1,
      waiting: Boolean(want),
      blocked: blocker !== null && this.module(blocker).on,
    };
  }

  /** The effect in a module. @returns {{code: number, name: string, settings: object[]} | null} */
  effect(bit) {
    if (!this.patch) return null;
    return this._effect(this.wants.get(effectKey(bit))?.value ?? this.patch.effects[bit]);
  }

  _effect(code) {
    const place = placeOf(code);
    const { name, settings } = effectOf(code);
    return { code, name: (place && this.lists[place.list]?.[place.index]?.name) || name, settings };
  }

  /** What there is to choose from. @returns {{code, name, basedOn, own}[]} */
  choices(bit) { return choicesFor(bit, this.lists, this.effect(bit)?.code); }

  /** The effect the patch itself has, which may be the present one. */
  ownEffect(bit) {
    const own = this.own?.effects[bit];
    return own ? this._effect(own.code) : null;
  }

  /** Whether there is another effect in the module than the patch's own, which can come back. */
  canRestore(bit) {
    const own = this.ready && this.ownEffect(bit);
    return Boolean(own) && own.code !== this.effect(bit).code && this.choices(bit).some((c) => c.code === own.code);
  }

  /** The 8 numbers of a module, with what is on its way to the pedal. */
  values(bit) {
    const wanted = this.wants.get(effectKey(bit));
    return (wanted ? defaultsOf(wanted.value) : this.patch.values[bit]).map((v, pos) => this.wants.get(keyOf(bit, pos))?.value ?? v);
  }

  get volume() { return this.wants.get(VOLUME)?.value ?? this.patch?.volume ?? null; }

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

  /** Changes a setting to the nearest value it can have. */
  change(bit, pos, value) {
    const setting = this.effect(bit)?.settings.find((s) => s.pos === pos);
    if (!this.ready || !setting || !Number.isFinite(value) || isLocked(setting, this.values(bit))) return;
    const v = fit(setting, value);
    const { code } = this.effect(bit);
    this._want(keyOf(bit, pos), v, this.values(bit)[pos], {
      bit,
      message: () => settingMessage(bit, pos, v), what: `${nameOf(bit)} ${setting.name}`, text: valueText(setting, v),
      isIn: (patch) => patch.effects[bit] === code && same(patch.values[bit][pos], v),
    });
  }

  /** Puts another effect in a module. Its settings go to their defaults. */
  chooseEffect(bit, code) {
    const now = this.effect(bit)?.code;
    if (!this.ready || code === now || !effectsFor(bit).includes(code)) return;
    const own = this.own.effects[bit];
    if (own.code === now) own.values = this.values(bit); // as they are left, to come back to
    this._forgetWants(bit);
    this._want(effectKey(bit), code, now, {
      bit, isEffect: true, message: () => effectMessage(bit, code), what: `${nameOf(bit)} effect`, text: this._effect(code).name,
      isIn: (patch) => patch.effects[bit] === code,
    });
  }

  /** Back to the patch's own effect, with its settings as they were when it was left. */
  restoreEffect(bit) {
    const own = this.own?.effects[bit];
    if (!own || own.code === this.effect(bit)?.code) return;
    this.chooseEffect(bit, own.code);
    if (this.effect(bit).code !== own.code) return;
    const { name, settings } = this.effect(bit);
    for (const s of settings) if (!isLocked(s, own.values)) this.change(bit, s.pos, own.values[s.pos]);
    if (settings.some((s) => s.isSync && own.values[s.pos] >= 0.5)) { // not ours to switch
      this.note = `${name} is back without its tempo sync. Leave the patch and come back to get that too.`;
      this.onChange();
    }
  }

  _forgetWants(bit) {
    for (const [key, w] of [...this.wants]) if (w.bit === bit) this.wants.delete(key);
  }

  changeVolume(value) {
    if (!this.ready || !Number.isFinite(value)) return;
    const v = Math.min(VOLUME_MAX, Math.max(0, Math.round(value)));
    this._want(VOLUME, v, this.volume, { message: () => volumeMessage(v), what: "Volume", text: String(v), isIn: (patch) => patch.volume === v });
  }

  _want(key, value, now, about) {
    if (same(value, now)) return;
    this.note = "";
    this.wants.set(key, { ...about, value, due: true, tries: 0 });
    this.lastChange = this.clock.now();
    this._wake();
    this.onChange();
  }

  /** While a finger is on a slider nothing long is read, as that would hold up its next move. */
  hold(holding) {
    if (this.holding === holding) return;
    this.holding = holding;
    this.lastChange = this.clock.now();
    this._wake();
  }

  /** Goes to the next patch, or the one before. Again before it's there: one further. */
  stepPatch(by) {
    if (this.slot !== null) this.goToPatch((this.shownSlot + by + SLOTS) % SLOTS);
  }

  /** Goes to a patch; to the present one too, to start it afresh. Touched twice on the way there counts once. */
  goToPatch(slot) {
    if (this.slot === null || this.link.state !== "connected" || this.wantSlot?.slot === slot) return;
    this.stats.patches++;
    this.note = "";
    this.wantSlot = { slot, due: true, tries: 0, again: slot === this.slot, answered: false };
    this._giveUp();
    this.ready = false;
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
    if (this.toSend.size + this.unchecked.size) this.staleAt ??= this.clock.now(); // what became of them?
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
    this.patch = null;
    this.wantSlot = null; // {slot, due, tries}: a patch change under way
    this.sentSlots = []; //  {slot, at}, and
    this.sentValues = []; // {key, value, at}: to know the pedal repeating them
    this.wants = new Map(); // key -> {value, due, tries, ...}: settings on their way; `due` until sent
    this.toSend = new Map(); //    bit -> {on, at, tries, presses}
    this.unchecked = new Map(); // bit -> {on, tries, presses}: sent, not yet read back
    this.staleAt = null; // when to read everything again
    this.lastPress = this.lastChange = this.lastSlot = this.lastPatch = 0;
  }

  _giveUpPresses() {
    for (const p of [...this.toSend.values(), ...this.unchecked.values()]) this.stats.notChecked += p.presses;
    this.toSend.clear();
    this.unchecked.clear();
  }

  /** Everything under way was meant for the patch that was there. */
  _giveUp() {
    this._giveUpPresses();
    this.wants.clear();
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
      this._giveUp();
      this._forget();
      if (state === "off") { // they may be edited before the next time
        this.names = null;
        this.lists = {};
        this.own = null;
      }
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
    if (this.wantSlot?.due) return { wait: 0, do: () => this._sendPatch() };
    if (this.staleAt !== null) return { wait: this.staleAt - now, do: () => this._readAll() };
    if (this.toSend.size) return { wait: 0, do: () => this._sendPress() };
    if ([...this.wants.values()].some((w) => w.due)) return { wait: 0, do: () => this._sendSetting() };
    const check = (at) => ({ wait: at - now, do: () => this._check() });
    if (this.unchecked.size) return check(this.lastPress + this.timing.checkAfterMs);
    const slot = { wait: this.lastSlot + this.timing.slotEveryMs - now, do: () => this._lookAtSlot() };
    if (this.holding) return slot;
    const patch = this.wants.size ? check(this.lastChange + this.timing.checkSettingsMs)
      : { wait: this.lastPatch + this.timing.patchEveryMs - now, do: () => this._readAll() };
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
    const ok = await this._sendChange(moduleMessage(bit, press.on), what, (m) => m.kind === "module" && m.bit === bit && m.on === press.on);
    if (ok === null) return;
    if (!ok) this.stats.noAnswer++;
    const ms = this.clock.now() - press.at;
    if (ok && !press.tries) this.stats.delays.push(ms);
    this.log.info(`${what}: ${ok ? `answered ${Math.round(ms)} ms after the press` : "no answer"}`);
  }

  /** The newest value of the setting that has waited longest. */
  async _sendSetting() {
    const due = [...this.wants].filter(([, w]) => w.due);
    const [key, want] = due.find(([, w]) => w.isEffect) ?? due[0]; // a setting sent before its effect would be undone
    want.due = false;
    want.tries++;
    this.stats.settings++;
    this._remember(this.sentValues, { key, value: want.value });
    const t0 = this.clock.now();
    const what = `${want.what} ${want.text}${want.tries > 1 ? `, sent again (try ${want.tries})` : ""}`;
    const ok = await this._sendChange(want.message(), what, () => false);
    if (ok !== null) this.log.info(`${what}: ${ok ? `answered in ${Math.round(this.clock.now() - t0)} ms` : "no answer"}`);
  }

  async _sendPatch() {
    const want = this.wantSlot;
    want.due = false;
    want.tries++;
    this._remember(this.sentSlots, { slot: want.slot });
    const what = `To patch ${want.slot}${want.tries > 1 ? `, sent again (try ${want.tries})` : ""}`;
    const ok = await this._sendChange(patchMessage(want.slot), what, (m) => m.kind === "patch" && m.slot === want.slot);
    if (ok === null) return;
    want.answered = ok;
    this.log.info(`${what}: ${ok ? "answered" : "no answer"}`);
    this.staleAt = this.clock.now() + this.timing.settleMs;
  }

  _remember(list, sent) {
    const now = this.clock.now();
    while (list.length && now - list[0].at > this.timing.echoMs) list.shift();
    list.push({ ...sent, at: now });
  }

  _isEcho(list, matches) {
    return list.some((x) => this.clock.now() - x.at <= this.timing.echoMs && matches(x));
  }

  /** @returns {Promise<boolean | null>} whether the pedal answered; null if the connection went meanwhile */
  async _sendChange(msg, what, matches) {
    const answered = this._answer(matches);
    const { run } = this;
    try {
      await this._send(msg);
    } catch (e) {
      if (run !== this.run) return null;
      this.log.warn(`${what}: couldn't send: ${e.message}`); // the check will send it again
      this.waiter?.done(false);
    }
    const ok = await answered;
    if (run !== this.run) return null;
    if (ok) this.lastSlot = Math.max(this.lastSlot, this.clock.now() - this.timing.slotEveryMs / 2); // it's there: no hurry to ask
    return ok;
  }

  _answer(matches) {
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
          if (m.kind !== "ack" && !matches(m)) return false;
          this.log.debug(`The pedal's answer: ${toHex(payload)}`);
          done(true);
          return true;
        },
      };
    });
  }

  /** Reads back the patch, and settles every press and setting sent before it. */
  async _check() {
    const patch = await this._read("patch", { giveWay: true });
    if (patch === null || this.staleAt !== null || this.wantSlot) return; // later, or with everything else
    const isOn = (bit) => ((patch.mask >>> bit) & 1) === 1;
    const sent = () => [...this.wants].filter(([, w]) => !w.due); // the others were moved again meanwhile
    if ([...this.unchecked].some(([bit, p]) => isOn(bit) !== p.on && !this.toSend.has(bit)) || sent().some(([, w]) => !w.isIn(patch))) {
      // Before sending anything again: is it still the same patch?
      if (await this._read("slot") !== this.slot) {
        this.stats.unannounced++;
        this.log.warn("The patch changed without a word from the pedal");
        this._patchChanged();
        return;
      }
      if (this.staleAt !== null || this.wantSlot) return;
    }
    this._takeOver(patch);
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
    for (const [key, w] of sent()) {
      if (!this.wants.has(key)) continue; // given up with its effect
      if (w.isIn(patch)) {
        this.wants.delete(key);
        continue;
      }
      if (w.tries === 1) this.stats.settingsMissed++;
      this.log.warn(`${w.what} isn't ${w.text} after try ${w.tries} of ${TRIES}`);
      if (w.tries < TRIES) w.due = true;
      else {
        this.wants.delete(key);
        if (w.isEffect) this._forgetWants(w.bit);
        this.stats.settingsFailed++;
        this.note = `${w.what} didn't change. Try it again.`;
      }
    }
    this.lastChange = this.clock.now(); // for what is sent again
  }

  /** Is the pedal still there, and on the same patch? */
  async _lookAtSlot() {
    const slot = await this._read("slot");
    if (slot === this.slot || this.staleAt !== null || this.wantSlot) return;
    this.stats.unannounced++;
    this.log.warn(`The pedal is on another patch (${slot}), and didn't say so`);
    this._patchChanged();
  }

  async _readAll() {
    const told = this.staleAt !== null; // the pedal said that something changed
    this.staleAt = null;
    const slot = await this._read("slot");
    if (this.wantSlot?.due) return; // on to yet another
    // The same patch again: its number says nothing about whether the message arrived, only the answer does.
    if (this.wantSlot?.again && this.wantSlot.slot === slot && !this.wantSlot.answered && this.wantSlot.tries < TRIES) {
      this.wantSlot.due = true;
      return;
    }
    if (this.wantSlot && this.wantSlot.slot !== slot) {
      const { tries, slot: wanted } = this.wantSlot;
      if (tries === 1) this.stats.patchesMissed++;
      this.log.warn(`On patch ${slot}, not ${wanted}, after try ${tries} of ${TRIES}`);
      if (tries < TRIES) {
        this.wantSlot.due = true;
        return;
      }
      this.stats.patchesFailed++;
      this.note = "The patch didn't change. Press it again.";
    }
    this.wantSlot = null;
    if (slot !== this.slot) {
      if (this.slot !== null) this.log.info(`Patch ${this.slot} -> ${slot}`);
      this._giveUp(); // it was meant for the other patch
      this.ready = false;
      this.slot = slot;
      this.onChange();
    }
    if (!this.names) await this._readNames();
    if (this.wantSlot) return;
    const patch = await this._read("patch", { giveWay: this.ready });
    if (this.wantSlot) return;
    if (patch === null && told) this.staleAt ??= this.clock.now();
    if (patch === null || this.staleAt !== null) return;
    const mine = [...this.toSend.keys(), ...this.unchecked.keys()];
    const silent = told || !this.ready ? [] : MODULES.filter(({ bit }) => ((this.patch.mask ^ patch.mask) >>> bit) & 1 && !mine.includes(bit));
    if (silent.length) {
      this.stats.unannounced += silent.length;
      this.log.warn(`Changed without a word from the pedal: ${silent.map((m) => m.name).join(", ")}`);
    }
    this._takeOver(patch);
    if (!this.ready && this.own?.slot !== slot) this.own = { slot, effects: patch.effects.map((code, bit) => ({ code, values: patch.values[bit] })) };
    this.ready = true;
  }

  /** Once per Connect, before the buttons work, as it takes 4-5 s: after that a name is there at once. */
  async _readNames() {
    const { run } = this;
    const list = async (what) => {
      try {
        return await this._read(what, { keep: new Reply(what) });
      } catch (e) {
        if (run !== this.run) throw e;
        this.log.warn(`No ${what}: ${e.message}`); // the modules matter more: carry on without
        return [];
      }
    };
    const names = await list("names");
    this.lists = { snapTones: await list("snapTones"), irs: await list("irs") };
    this.names = names;
  }

  _takeOver(patch) {
    this.patch = patch;
    this.lastPatch = this.clock.now();
  }

  _patchChanged() {
    this._giveUp();
    this.wantSlot = null;
    this.sentSlots = [];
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
        const value = DECODE[what](data);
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
    if (m.kind === "patch" && (this.wantSlot || m.slot === this.slot) && (m.slot === null || this._isEcho(this.sentSlots, (x) => x.slot === m.slot))) {
      return; // our own patch change; it is checked by asking
    }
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
      if (this.patch) this.patch.mask = (m.on ? this.patch.mask | (1 << m.bit) : this.patch.mask & ~(1 << m.bit)) >>> 0;
    } else if (m.kind === "setting") {
      const key = keyOf(m.bit, m.pos);
      if (this._isEcho(this.sentValues, (x) => x.key === key && same(x.value, m.value))) return;
      if (!this.ready || this.waiter?.what === "patch") this.staleAt = this.clock.now() + this.timing.settleMs;
      this.wants.delete(key); // turned on the pedal after our change: that wins
      if (this.patch) this.patch.values[m.bit][m.pos] = m.value;
    } else if (m.kind === "effect" && this._isEcho(this.sentValues, (x) => x.key === effectKey(m.bit) && x.value === m.code)) {
      return;
    } else if (m.kind === "effect" || (m.kind === "volume" && !this._isEcho(this.sentValues, (x) => x.key === VOLUME))) {
      if (m.kind === "effect" && m.bit !== null) this._forgetWants(m.bit); // chosen on the pedal after ours: that wins
      if (this.ready) this.staleAt = this.clock.now() + this.timing.settleMs; // what it is now, the patch says
      this._wake();
    } else if (m.kind === "edited" && !m.edited) { // a new patch: look soon, as once its own message didn't come (2026-12-29)
      this.lastSlot = Math.min(this.lastSlot, this.clock.now() + 2 * this.timing.settleMs - this.timing.slotEveryMs);
      this._wake();
    }
    this.onChange();
  }
}

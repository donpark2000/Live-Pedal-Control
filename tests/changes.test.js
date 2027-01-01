// Settings, volume and patch changes on the pretend pedal. The modules are in live.test.js.
import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultsOf, effectOf, effectsFor } from "../src/core/effects.js";
import { MODULES, withSetting } from "../src/core/gp50.js";
import { bitOf, rig } from "./helpers.js";

const sent = (r, fn) => r.pedal.received.filter((p) => p[0] === 0x11 && p[1] === fn);
const reads = (r, fn) => r.pedal.received.filter((p) => p[0] === 0x12 && p[1] === fn).length;

/** The screen and the pedal say the same, and nothing is under way. */
function agrees({ live, pedal }, about = "") {
  assert.ok(live.ready, `ready ${about}`);
  assert.equal(live.wants.size + live.toSend.size + live.unchecked.size, 0, `still under way ${about}`);
  assert.equal(live.wantSlot, null);
  assert.equal(live.shownSlot, pedal.slot, `patch ${about}`);
  assert.equal(live.volume, pedal.volume, `volume ${about}`);
  let n = 0;
  for (const { name, bit } of MODULES) {
    assert.equal(live.module(bit).on, pedal.isOn(name), `${name} ${about}`);
    assert.equal(live.effect(bit).code, pedal.effect(name), `${name}'s effect ${about}`);
    live.values(bit).forEach((v, pos) => { assert.ok(Math.abs(v - pedal.setting(name, pos)) < 1e-6, `${name} ${pos}: ${v} ${about}`); n++; });
  }
  assert.equal(n, 80);
  assert.deepEqual(pedal.refused, []);
}

const AMP = bitOf("AMP"), DLY = bitOf("DLY");
const TWIN = 0x07000004, JCM = effectsFor(AMP).find((c) => effectOf(c).name === "UK 800");
const choose = (r, name, n) => { const of = effectsFor(bitOf(name)); r.live.chooseEffect(bitOf(name), of[n % of.length]); };

/** A finger moving a slider: a new value every 20 ms. */
async function drag(r, name, pos, from, to, { release = true } = {}) {
  r.live.hold(true);
  for (let v = from; v !== to; v += Math.sign(to - from)) {
    r.change(name, pos, v + Math.sign(to - from));
    await r.clock.run(20);
  }
  if (release) r.live.hold(false);
}

test("a slider: shown at once, only the newest values sent, and checked when the finger is gone", async () => {
  const r = await rig({ answerMs: 170 }); // as our pedal does
  const before = reads(r, 0x41);
  await drag(r, "AMP", 0, 50, 90, { release: false });
  assert.equal(r.live.values(bitOf("AMP"))[0], 90);
  await r.clock.run(500);
  const steps = sent(r, 0x48).length;
  assert.ok(steps >= 4 && steps <= 8, `${steps} messages for 40 values`);
  assert.equal(r.pedal.setting("AMP", 0), 90);
  await r.clock.run(15000); // the finger rests on it
  assert.equal(reads(r, 0x41), before, "nothing long is read under a finger");
  r.live.hold(false);
  await r.clock.run(3000);
  assert.equal(reads(r, 0x41), before + 1);
  assert.equal(sent(r, 0x48).length, steps);
  agrees(r);
  const s = r.live.results();
  assert.deepEqual([s.settings, s.settingsMissed, s.settingsFailed, s.presses], [steps, 0, 0, 0]);
});

test("a value beyond the range or between steps is fitted; the same value again sends nothing", async () => {
  const r = await rig();
  r.change("EQ", 0, -99);
  r.change("MOD", 1, 0.74); // Rate, in tenths
  r.live.changeVolume(130);
  await r.clock.run(3000);
  assert.equal(r.pedal.setting("EQ", 0), -50);
  assert.ok(Math.abs(r.pedal.setting("MOD", 1) - 0.7) < 1e-6);
  assert.equal(r.pedal.volume, 100);
  agrees(r);
  const n = r.pedal.received.length;
  r.change("EQ", 0, -50);
  r.live.changeVolume(100);
  r.change("EQ", 0, NaN);
  r.change("EQ", 7, 50); // this effect has no such setting
  await r.clock.run(100);
  assert.equal(r.pedal.received.length, n);
});

test("tempo sync can't be switched, nor a synced time moved", async () => {
  const r = await rig();
  r.change("DLY", 3, 1); // Sync
  await r.clock.run(1000);
  assert.equal(sent(r, 0x48).length, 0);
  r.pedal.turnKnob("DLY", 3, 1);
  r.pedal.turnKnob("DLY", 1, 4); // now a note length
  await r.clock.run(1000);
  assert.deepEqual(r.live.values(bitOf("DLY")).slice(1, 4), [4, 26, 1]);
  r.change("DLY", 1, 300);
  await r.clock.run(1000);
  assert.equal(sent(r, 0x48).length, 0);
  agrees(r);
});

test("a lost setting or volume is noticed and sent again; one that never gets through goes back and says so", async () => {
  for (const answers of [true, false]) {
    const r = await rig({ answers });
    let lose = 2;
    r.pedal.loseCommand = (p) => p[0] === 0x11 && lose-- > 0;
    r.change("AMP", 0, 70);
    r.live.changeVolume(66);
    await r.clock.run(6000);
    assert.deepEqual([r.pedal.setting("AMP", 0), r.pedal.volume], [70, 66]);
    agrees(r, `answers: ${answers}`);
    const s = r.live.results();
    assert.deepEqual([s.settings, s.settingsMissed, s.settingsFailed], [4, 2, 0]);

    r.pedal.loseCommand = (p) => p[0] === 0x11;
    r.change("AMP", 0, 20);
    await r.clock.run(9000);
    agrees(r);
    assert.equal(r.live.values(bitOf("AMP"))[0], 70);
    assert.match(r.live.note, /AMP Gain didn't change/);
    assert.equal(r.live.results().settingsFailed, 1);
  }
});

test("a module pressed while a finger is on the slider goes out and is checked all the same", async () => {
  const r = await rig();
  await drag(r, "AMP", 0, 50, 60, { release: false });
  r.press("MOD");
  await r.clock.run(2000);
  assert.equal(r.pedal.isOn("MOD"), true);
  assert.equal(r.live.results().confirmed, 1);
  r.live.hold(false);
  await r.clock.run(3000);
  agrees(r);
});

test("a knob turned on the pedal is followed, and wins over an unchecked change of ours", async () => {
  const r = await rig();
  r.pedal.turnKnob("NR", 0, 41);
  await r.clock.run(50);
  assert.equal(r.live.values(bitOf("NR"))[0], 41);
  r.change("PRE", 0, 80);
  await r.clock.run(500);
  r.pedal.turnKnob("PRE", 0, 33);
  await r.clock.run(3000);
  assert.equal(r.pedal.setting("PRE", 0), 33);
  agrees(r);
});

test("a pedal that repeats our own changes doesn't pull the slider back", async () => {
  const r = await rig({ repeats: true, answerMs: 170 });
  const seen = [];
  r.live.hold(true);
  for (let v = 51; v <= 90; v++) {
    r.change("AMP", 0, v);
    await r.clock.run(20);
    seen.push(r.live.values(bitOf("AMP"))[0]);
  }
  assert.deepEqual(seen, Array.from({ length: 40 }, (_, i) => 51 + i));
  r.live.hold(false);
  r.live.changeVolume(20);
  await r.clock.run(4000);
  r.live.stepPatch(1);
  await r.clock.run(3000);
  agrees(r);
  assert.equal(r.live.results().patchesMissed, 0);
});

test("patch up and down: the name at once, then its modules; round the ends; quick presses add up", async () => {
  const r = await rig();
  r.change("AMP", 0, 99);
  r.press("MOD");
  r.live.stepPatch(1);
  assert.deepEqual([r.live.shownSlot, r.live.name, r.live.module(0)], [1, "Pretend 1", null]);
  await r.clock.run(3000);
  assert.equal(r.pedal.slot, 1);
  agrees(r);
  r.live.stepPatch(-1);
  r.live.stepPatch(-1);
  await r.clock.run(3000);
  assert.equal(r.pedal.slot, 99);
  agrees(r);
  for (const wait of [30, 90, 200, 350, 600, 10]) {
    r.live.stepPatch(1);
    await r.clock.run(wait);
  }
  assert.equal(r.live.shownSlot, 5);
  await r.clock.run(3000);
  assert.equal(r.pedal.slot, 5);
  agrees(r);
  const s = r.live.results();
  assert.deepEqual([s.patches, s.patchesMissed, s.patchesFailed, s.unannounced], [9, 0, 0, 0]);
});

const toSlot = (r) => sent(r, 0x43).map((p) => p[2]);

test("straight to any patch: its name at once; a second touch on the way there sends nothing more", async () => {
  const r = await rig();
  r.press("MOD");
  r.live.changeVolume(11);
  r.live.goToPatch(87);
  assert.deepEqual([r.live.shownSlot, r.live.name, r.live.module(0)], [87, "Pretend 87", null]);
  await r.clock.run(100);
  r.live.goToPatch(87);
  await r.clock.run(3000);
  assert.deepEqual([r.pedal.slot, toSlot(r)], [87, [87]]);
  agrees(r);
  r.live.goToPatch(3);
  await r.clock.run(40);
  r.live.goToPatch(99); // changed their mind
  await r.clock.run(3000);
  assert.equal(r.pedal.slot, 99);
  agrees(r);
  r.live.goToPatch(0);
  await r.clock.run(3000);
  assert.equal(r.pedal.volume, r.live.volume);
  assert.notEqual(r.live.volume, 11, "back with its saved volume");
  agrees(r);
});

test("the present patch again starts it afresh: volume, modules, settings and effect as saved", async () => {
  const r = await rig();
  const saved = { volume: r.pedal.volume, mask: r.pedal.mask, amp: r.pedal.effect("AMP"), gain: r.pedal.setting("DST", 0) };
  const now = () => ({ volume: r.pedal.volume, mask: r.pedal.mask, amp: r.pedal.effect("AMP"), gain: r.pedal.setting("DST", 0) });
  r.live.changeVolume(saved.volume === 20 ? 30 : 20);
  r.press("MOD");
  choose(r, "AMP", 3);
  r.change("DST", 0, 77);
  await r.clock.run(4000);
  for (const key of Object.keys(saved)) assert.notEqual(now()[key], saved[key], key);
  r.live.goToPatch(0);
  assert.equal(r.live.ready, false);
  await r.clock.run(3000);
  assert.deepEqual(now(), saved);
  agrees(r);
  const s = r.live.results();
  assert.deepEqual([toSlot(r), s.patches, s.patchesMissed, r.live.note], [[0], 1, 0, ""]);
});

test("a change made just before starting the patch afresh never lands on it", async () => {
  for (let ms = 0; ms < 1500; ms += 50) {
    const r = await rig();
    const { volume, mask } = r.pedal;
    r.live.changeVolume(20);
    r.change("DST", 0, 77);
    r.press("EQ");
    await r.clock.run(ms);
    r.live.goToPatch(0);
    await r.clock.run(4000);
    assert.deepEqual([r.pedal.volume, r.pedal.mask], [volume, mask], `at ${ms} ms`);
    assert.notEqual(r.pedal.setting("DST", 0), 77, `at ${ms} ms`);
    agrees(r, `at ${ms} ms`);
  }
});

test("the present patch again, and the message is lost: sent again; with no answers at all, 3 times and no more", async () => {
  const r = await rig();
  r.live.changeVolume(20);
  await r.clock.run(3000);
  let lose = 1;
  r.pedal.loseCommand = (p) => p[0] === 0x11 && lose-- > 0;
  r.live.goToPatch(0);
  await r.clock.run(4000);
  assert.notEqual(r.pedal.volume, 20);
  agrees(r);
  const quiet = await rig({ answers: false });
  quiet.live.goToPatch(0);
  await quiet.clock.run(10000);
  assert.deepEqual(toSlot(quiet), [0, 0, 0]);
  agrees(quiet);
});

test("a pedal that ignores the present patch's number: the screen still shows what the pedal has", async () => {
  const r = await rig({ reloads: false });
  r.live.changeVolume(20);
  r.press("MOD");
  await r.clock.run(3000);
  r.live.goToPatch(0);
  await r.clock.run(3000);
  assert.equal(r.pedal.volume, 20);
  agrees(r);
});

test("no patch is chosen without a connection, or before the pedal has said which it's on", async () => {
  const r = await rig({ connect: false });
  r.live.goToPatch(5);
  r.live.stepPatch(1);
  await r.clock.run(1000);
  assert.deepEqual([r.pedal.received.length, r.live.wantSlot], [0, null]);
});

test("a change is never sent to the patch after it", async () => {
  for (let ms = 0; ms < 1500; ms += 50) {
    const r = await rig();
    r.change("AMP", 0, 77);
    r.press("EQ");
    await r.clock.run(ms);
    r.live.stepPatch(2);
    await r.clock.run(4000);
    assert.equal(r.pedal.setting("AMP", 0), 50, `at ${ms} ms`);
    assert.equal(r.pedal.isOn("EQ"), ((0x19f ^ 74) >> bitOf("EQ") & 1) === 1);
    agrees(r, `at ${ms} ms`);
  }
});

test("a lost patch change is sent again; one that never gets through goes back and says so", async () => {
  const r = await rig();
  let lose = 1;
  r.pedal.loseCommand = (p) => p[0] === 0x11 && lose-- > 0;
  r.live.stepPatch(1);
  await r.clock.run(4000);
  assert.equal(r.pedal.slot, 1);
  agrees(r);
  r.pedal.loseCommand = (p) => p[0] === 0x11;
  r.live.stepPatch(1);
  await r.clock.run(6000);
  assert.equal(r.pedal.slot, 1);
  agrees(r);
  assert.match(r.live.note, /patch didn't change/);
  const s = r.live.results();
  assert.deepEqual([s.patches, s.patchesMissed, s.patchesFailed], [2, 2, 1]);
});

test("a patch chosen by foot at any moment of ours wins, or ours does; the screen never disagrees", async () => {
  let foot = 0, ours = 0;
  for (let ms = 0; ms < 1500; ms += 25) {
    for (const repeats of [false, true]) {
      const r = await rig({ repeats });
      r.live.stepPatch(1);
      await r.clock.run(ms);
      r.pedal.choosePatch(40);
      await r.clock.run(5000);
      agrees(r, `at ${ms} ms`);
      if (r.pedal.slot === 40) foot++;
      else ours++;
    }
  }
  assert.equal(foot + ours, 120);
  assert.ok(foot >= 110, `the foot, which came last, won ${foot} times, ours ${ours}`);
});

test("the message of a new patch goes missing: found soon after the pedal says nothing is unsaved", async () => {
  const r = await rig({ announces: false });
  await r.clock.run(200);
  r.pedal.choosePatch(7);
  r.pedal._say([0x12, 0x45, 0]);
  await r.clock.run(1300);
  assert.equal(r.live.shownSlot, 7);
  agrees(r);
});

test("another effect chosen on the pedal: its name and settings are read", async () => {
  const r = await rig();
  assert.equal(r.live.effect(bitOf("AMP")).name, "Dark Twin");
  r.pedal.chooseEffect("AMP", 0x0700002f);
  await r.clock.run(2000);
  assert.equal(r.live.effect(bitOf("AMP")).name, "UK 50JP");
  assert.equal(r.live.effect(bitOf("AMP")).settings.length, 7);
  r.pedal.chooseEffect("AMP", 0x12345678);
  await r.clock.run(2000);
  assert.deepEqual(r.live.effect(bitOf("AMP")).settings, []);
  agrees(r);
});

test("a SnapTone goes by its own name; without the names, by its number", async () => {
  const r = await rig();
  assert.equal(r.live.effect(bitOf("N->S")).name, "My Own SnapTone");
  const none = await rig({ connect: false });
  none.pedal.loseCommand = (p) => p[1] === 0x24;
  const connecting = none.link.connect();
  await none.clock.run(16000);
  await connecting;
  assert.equal(none.live.effect(bitOf("N->S")).name, "SnapTone 1");
  agrees(none);
});

test("a drop at any moment of a slide or a patch change leaves nothing hanging, and sends nothing late", async () => {
  for (let ms = 0; ms < 1600; ms += 80) {
    const r = await rig();
    await drag(r, "AMP", 0, 50, 60, { release: false });
    if (ms % 160) r.live.stepPatch(1);
    await r.clock.run(ms);
    r.pedal.drop();
    r.change("AMP", 0, 5); // still sliding
    r.live.stepPatch(1);
    r.live.hold(false);
    const n = sent(r, 0x48).length + sent(r, 0x43).length;
    await r.clock.run(15000);
    assert.equal(sent(r, 0x48).length + sent(r, 0x43).length, n, `at ${ms} ms`);
    agrees(r, `at ${ms} ms`);
  }
});

test("everything at once, 1 message in 8 lost: the pedal and the screen end up the same", async () => {
  const r = await rig({ repeats: true });
  let n = 0, lost = 0;
  r.pedal.loseCommand = (p) => p[0] === 0x11 && n++ % 8 === 5 && ++lost > 0;
  for (let i = 0; i < 300; i++) {
    const { name } = MODULES[(i * 7) % 10];
    if (i % 10 === 1) choose(r, name, i);
    else if (i % 20 === 10) r.live.restoreEffect(bitOf(name));
    else if (i % 5 < 2) r.press(name);
    else if (i % 5 === 2) await drag(r, name, 0, 40, 40 + (i % 13));
    else if (i % 5 === 3) r.live.changeVolume((i * 17) % 101);
    else if (i % 20 === 4) r.live.stepPatch(i % 40 === 4 ? 1 : -1);
    else if (i % 20 === 9) r.pedal.turnKnob(name, 0, i % 90);
    await r.clock.run([10, 90, 250, 700, 1300][(i * 3) % 5]);
    if (i % 50 === 49) {
      await r.clock.run(12000);
      agrees(r, `after ${i + 1}`);
    }
  }
  assert.ok(lost > 20, `${lost} lost`);
  const s = r.live.results();
  assert.deepEqual([s.failed, s.settingsFailed, s.patchesFailed], [0, 0, 0]);
  assert.equal(s.presses, s.confirmed + s.notChecked);
});

test("choosing an effect: shown at once with its defaults, sent once, and proven by reading back", async () => {
  const r = await rig({ answerMs: 170 });
  r.live.chooseEffect(AMP, JCM);
  assert.equal(r.live.effect(AMP).name, "UK 800");
  assert.deepEqual(r.live.values(AMP), defaultsOf(JCM));
  r.change("AMP", 0, 81);
  await r.clock.run(4000);
  assert.deepEqual([r.pedal.effect("AMP"), r.pedal.setting("AMP", 0), sent(r, 0x47).length], [JCM, 81, 1]);
  agrees(r);
  r.live.chooseEffect(AMP, JCM); // the one it has
  r.live.chooseEffect(AMP, 0x0b000000); // a delay
  r.live.chooseEffect(AMP, 0x07999999);
  await r.clock.run(1000);
  assert.equal(sent(r, 0x47).length, 1);
});

test("back to the patch's own effect: with its settings as they were left", async () => {
  const r = await rig();
  r.change("AMP", 0, 77);
  await r.clock.run(300);
  assert.equal(r.live.ownEffect(AMP).code, TWIN);
  r.live.restoreEffect(AMP); // nothing to go back from
  assert.equal(sent(r, 0x47).length, 0);
  for (const c of [JCM, effectsFor(AMP)[0], effectsFor(AMP)[9]]) {
    r.live.chooseEffect(AMP, c);
    await r.clock.run(700);
  }
  r.change("AMP", 0, 3); // of another effect: not to be kept
  await r.clock.run(3000);
  r.live.restoreEffect(AMP);
  assert.deepEqual(r.live.values(AMP).slice(0, 6), [77, 50, 50, 40, 60, 1]);
  await r.clock.run(4000);
  assert.deepEqual([r.pedal.effect("AMP"), r.pedal.setting("AMP", 0), r.pedal.setting("AMP", 3)], [TWIN, 77, 40]);
  agrees(r);
  r.live.stepPatch(1);
  await r.clock.run(3000);
  assert.equal(r.live.ownEffect(AMP).name, "UK 50JP"); // the new patch's
});

test("the way back is offered only with another effect than the patch's own, and not while that isn't known", async () => {
  const r = await rig();
  const offered = () => MODULES.map((m) => m.bit).filter((bit) => r.live.canRestore(bit));
  assert.deepEqual(offered(), []);
  r.change("AMP", 0, 77); // a setting alone doesn't count
  assert.deepEqual(offered(), []);
  r.live.chooseEffect(AMP, JCM);
  assert.deepEqual(offered(), [AMP], "at once");
  await r.clock.run(3000);
  assert.deepEqual(offered(), [AMP]);
  r.live.restoreEffect(AMP);
  assert.deepEqual(offered(), []);
  await r.clock.run(3000);
  r.pedal.chooseEffect("AMP", JCM); // on the pedal
  await r.clock.run(3000);
  assert.deepEqual(offered(), [AMP]);
  r.live.stepPatch(1);
  assert.deepEqual(offered(), [], "while the patch changes");
  await r.clock.run(3000);
  assert.deepEqual(offered(), [], "the next patch has its own");
  r.live.stepPatch(-1);
  await r.clock.run(3000);
  assert.deepEqual(offered(), [], "as saved again");
});

test("an effect that had tempo sync comes back without it, and says so", async () => {
  const r = await rig();
  r.pedal.stored[1] = [[1, 4], [6, 1]].reduce((b, [pos, v]) => withSetting(b, DLY, pos, v), r.pedal.stored[1]);
  assert.equal(effectOf(0x0b000009).settings.find((s) => s.isSync).pos, 6);
  r.live.stepPatch(1);
  await r.clock.run(3000);
  r.live.chooseEffect(DLY, 0x0b000000);
  await r.clock.run(3000);
  r.live.restoreEffect(DLY);
  assert.match(r.live.note, /without its tempo sync/);
  await r.clock.run(4000);
  assert.equal(r.pedal.setting("DLY", 6), 0);
  assert.equal(r.pedal.setting("DLY", 1), defaultsOf(0x0b000009)[1], "not the note length as a time");
  agrees(r);
});

test("a lost effect is sent again, and the settings changed after it too; one that never arrives goes back", async () => {
  for (const answers of [true, false]) {
    const r = await rig({ answers });
    let lose = 1;
    r.pedal.loseCommand = (p) => p[0] === 0x11 && p[1] === 0x47 && lose-- > 0;
    r.live.chooseEffect(AMP, JCM);
    r.change("AMP", 0, 90);
    await r.clock.run(8000);
    assert.deepEqual([r.pedal.effect("AMP"), r.pedal.setting("AMP", 0)], [JCM, 90]);
    assert.deepEqual(r.pedal.received.filter((p) => p[0] === 0x11).map((p) => p[1]), [0x48, 0x47, 0x48], "the lost one apart: the effect before its setting");
    agrees(r, `answers: ${answers}`);
    r.pedal.loseCommand = (p) => p[0] === 0x11 && p[1] === 0x47;
    r.live.chooseEffect(AMP, TWIN);
    await r.clock.run(2000);
    r.change("AMP", 4, 11);
    for (let i = 0; i < 100 && !r.live.note; i++) await r.clock.run(100);
    assert.equal(r.live.wants.size, 0, "its settings are given up with it");
    await r.clock.run(5000);
    assert.equal(r.live.effect(AMP).code, JCM);
    assert.match(r.live.note, /AMP effect didn't change/);
    agrees(r, `answers: ${answers}`);
  }
});

test("a pedal that repeats our choice of effect doesn't undo a setting moved right after it", async () => {
  const r = await rig({ repeats: true, answerMs: 170 });
  r.live.chooseEffect(AMP, JCM);
  for (let v = 51; v < 80; v++) {
    r.change("AMP", 0, v);
    await r.clock.run(20);
    assert.deepEqual([r.live.effect(AMP).code, r.live.values(AMP)[0]], [JCM, v]);
  }
  await r.clock.run(4000);
  assert.equal(r.pedal.setting("AMP", 0), 79);
  agrees(r);
});

test("an effect chosen on the pedal while ours is on its way: they end up the same, and the pedal's wins", async () => {
  const foot = effectsFor(AMP)[20];
  let won = 0, n = 0;
  for (let ms = 0; ms < 2400; ms += 60) for (const repeats of [false, true]) {
    const r = await rig({ repeats, answerMs: 60 });
    r.live.chooseEffect(AMP, JCM);
    r.change("AMP", 0, 88);
    await r.clock.run(ms);
    r.pedal.chooseEffect("AMP", foot);
    await r.clock.run(6000);
    agrees(r, `at ${ms} ms`);
    n++;
    if (r.pedal.effect("AMP") === foot) won++;
  }
  assert.ok(won >= n - 4, `the pedal's won ${won} of ${n}`);
});

test("an effect is never put in the patch after, whenever the patch changes", async () => {
  for (let ms = 0; ms < 2400; ms += 80) {
    const r = await rig();
    r.live.chooseEffect(AMP, JCM);
    r.change("AMP", 0, 88);
    await r.clock.run(ms);
    if (ms % 160) r.pedal.choosePatch(2);
    else r.live.stepPatch(2);
    await r.clock.run(5000);
    assert.deepEqual([r.pedal.slot, r.pedal.effect("AMP"), r.pedal.setting("AMP", 0)], [2, TWIN, 50], `at ${ms} ms`);
    agrees(r, `at ${ms} ms`);
  }
});

test("after a drop, the patch's own effect is still known", async () => {
  const r = await rig();
  r.live.chooseEffect(AMP, JCM);
  await r.clock.run(3000);
  r.pedal.drop();
  await r.clock.run(15000);
  assert.deepEqual([r.live.effect(AMP).code, r.live.ownEffect(AMP).code], [JCM, TWIN]);
  r.live.restoreEffect(AMP);
  await r.clock.run(4000);
  assert.deepEqual([r.pedal.effect("AMP"), r.pedal.setting("AMP", 0)], [TWIN, 50]);
  agrees(r);
});

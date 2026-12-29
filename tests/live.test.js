import assert from "node:assert/strict";
import { test } from "node:test";
import { MODULES } from "../src/core/gp50.js";
import { rig } from "./helpers.js";

/** Every press is accounted for exactly once, and nothing was sent that shouldn't be. */
function settled({ live, pedal }) {
  const s = live.results();
  assert.equal(live.toSend.size + live.unchecked.size, 0, "presses still under way");
  assert.equal(s.presses, s.confirmed + s.failed + s.notChecked);
  assert.deepEqual(pedal.refused, []);
  return s;
}
function agrees({ shows, pedal, live }) {
  let n = 0;
  for (const { name } of MODULES) {
    const blocked = ["AMP", "CAB"].includes(name) && pedal.isOn("N->S");
    assert.deepEqual(shows(name), { on: pedal.isOn(name), waiting: false, blocked }, name);
    n++;
  }
  assert.equal(n, 10);
  if (!live.ready) return;
  assert.equal(live.shownSlot, pedal.slot);
  assert.equal(live.volume, pedal.volume);
  let settings = 0;
  for (const { name, bit } of MODULES) {
    live.values(bit).forEach((v, pos) => { assert.ok(Math.abs(v - pedal.setting(name, pos)) < 1e-6, `${name} ${pos}: ${v}`); settings++; });
  }
  assert.equal(settings, 80);
}

test("connecting only reads, and shows the pedal's own state", async () => {
  const r = await rig();
  agrees(r);
  assert.ok(r.pedal.received.length >= 2);
  assert.ok(r.pedal.received.every(([kind]) => kind === 0x12));
});

test("a press goes out at once, shows at once, and is checked by reading back", async () => {
  const r = await rig();
  assert.equal(r.shows("MOD").on, false);
  r.press("MOD");
  assert.deepEqual(r.shows("MOD"), { on: true, waiting: true, blocked: false });
  await r.clock.run(30);
  assert.equal(r.pedal.isOn("MOD"), true);
  assert.equal(r.shows("MOD").waiting, true); // answered, but not proven yet
  await r.clock.run(1500);
  agrees(r);
  const s = settled(r);
  assert.deepEqual([s.presses, s.confirmed, s.missed, s.noAnswer], [1, 1, 0, 0]);
  assert.deepEqual(s.delays, [20]);
});

test("a lost press is noticed, counted and sent again, whether or not the pedal ever answers", async () => {
  for (const answers of [true, false]) {
    const r = await rig({ answers });
    let lose = 1;
    r.pedal.loseCommand = (p) => p[0] === 0x11 && lose-- > 0;
    r.press("DLY");
    await r.clock.run(3000);
    assert.equal(r.pedal.isOn("DLY"), false);
    agrees(r);
    const s = settled(r);
    assert.deepEqual([s.presses, s.confirmed, s.missed, s.failed], [1, 1, 1, 0], `answers: ${answers}`);
  }
});

test("a press that never gets through: 3 tries, then the button goes back and says so", async () => {
  const r = await rig();
  let sent = 0;
  r.pedal.loseCommand = (p) => p[0] === 0x11 && ++sent > 0;
  r.press("DLY");
  await r.clock.run(8000);
  assert.equal(sent, 3);
  agrees(r);
  const s = settled(r);
  assert.deepEqual([s.confirmed, s.missed, s.failed], [0, 1, 1]);
  assert.match(r.live.note, /DLY didn't turn off/);
});

test("fast playing: 200 presses, 1 in 7 lost, end with the pedal and the screen agreeing", async () => {
  const r = await rig();
  let n = 0, lost = 0;
  r.pedal.loseCommand = (p) => p[0] === 0x11 && n++ % 7 === 3 && ++lost > 0;
  const want = Object.fromEntries(MODULES.map(({ name }) => [name, r.pedal.isOn(name)]));
  for (let i = 0; i < 200; i++) {
    const { name } = MODULES[(i * 7 + (i >> 3)) % 10];
    r.press(name);
    want[name] = !want[name];
    await r.clock.run([10, 90, 250, 700, 1300][i % 5]);
  }
  await r.clock.run(10000);
  agrees(r);
  for (const { name } of MODULES) assert.equal(r.pedal.isOn(name), want[name], name);
  const s = settled(r);
  assert.equal(s.presses, 200);
  assert.equal(s.failed, 0);
  assert.ok(lost > 15 && s.missed > 0, `${lost} lost, ${s.missed} noticed`);
});

test("changes on the pedal are followed, and win over an unchecked press", async () => {
  const r = await rig();
  r.pedal.switchModule("RVB");
  await r.clock.run(50);
  assert.equal(r.shows("RVB").on, false);
  r.press("EQ"); // on
  await r.clock.run(100);
  r.pedal.switchModule("EQ"); // off again, by foot
  await r.clock.run(3000);
  assert.equal(r.pedal.isOn("EQ"), false);
  agrees(r);
  assert.equal(settled(r).notChecked, 1);
});

test("N->S on: AMP and CAB are shown blocked, keep their own settings, and can still be changed", async () => {
  const r = await rig();
  const blocked = () => MODULES.map((m) => m.name).filter((name) => r.shows(name).blocked);
  assert.equal(r.shows("N->S").on, false);
  assert.deepEqual([blocked(), r.shows("AMP").on, r.shows("CAB").on], [[], true, true]);

  r.press("N->S");
  assert.deepEqual(blocked(), ["AMP", "CAB"]); // at once, like the press itself
  await r.clock.run(1500);
  assert.deepEqual([blocked(), r.shows("AMP").on, r.shows("CAB").on], [["AMP", "CAB"], true, true]);
  agrees(r);

  r.press("AMP"); // behind the sign
  await r.clock.run(1500);
  assert.deepEqual([r.pedal.isOn("AMP"), blocked()], [false, ["AMP", "CAB"]]);

  r.pedal.switchModule("N->S"); // off, on the pedal
  await r.clock.run(50);
  assert.deepEqual([blocked(), r.shows("AMP").on, r.shows("CAB").on], [[], false, true]);
  agrees(r);
});

test("an N->S press that never gets through takes the blocked signs away again", async () => {
  const r = await rig();
  r.pedal.loseCommand = (p) => p[0] === 0x11;
  r.press("N->S");
  assert.equal(r.shows("CAB").blocked, true);
  await r.clock.run(8000);
  assert.equal(r.pedal.isOn("N->S"), false);
  assert.equal(r.shows("CAB").blocked, false);
  assert.match(r.live.note, /N->S didn't turn on/);
});

test("a change on the pedal while the patch is being read back isn't overlooked", async () => {
  for (let i = 0; i < 30; i++) {
    const ms = 400 + 50 * (i >> 1);
    const r = await rig({ interleaves: i % 2 === 1 });
    r.press("EQ");
    await r.clock.run(ms);
    r.pedal.switchModule("RVB");
    await r.clock.run(2500);
    agrees(r);
    assert.equal(settled(r).unannounced, 0, `at ${ms} ms`);
  }
});

test("a new patch on the pedal: its modules are shown, and a press for the old one isn't sent to it", async () => {
  for (const announces of [true, false]) {
    const r = await rig({ announces });
    r.pedal.loseCommand = (p) => p[0] === 0x11;
    r.press("DLY");
    await r.clock.run(100);
    r.pedal.choosePatch(1);
    assert.equal(r.pedal.isOn("DLY"), true); // so the lost press can't look done
    r.pedal.loseCommand = () => false;
    const before = r.pedal.received.length;
    await r.clock.run(5000);
    assert.equal(r.live.slot, 1);
    agrees(r);
    assert.ok(r.pedal.received.slice(before).every(([kind]) => kind === 0x12), `announces: ${announces}`);
    const s = settled(r);
    assert.equal(s.notChecked, 1);
    assert.equal(s.unannounced, announces ? 0 : 1);
  }
});

test("buttons wait while a new patch is read", async () => {
  const r = await rig();
  r.pedal.choosePatch(9);
  await r.clock.run(50);
  assert.equal(r.shows("DLY"), null);
  r.press("DLY");
  assert.equal(r.live.results().presses, 0);
  await r.clock.run(2000);
  agrees(r);
});

test("a pedal that never announces its changes: found by looking, and counted", async () => {
  const r = await rig({ announces: false });
  r.pedal.switchModule("RVB");
  await r.clock.run(25000);
  agrees(r);
  assert.equal(r.live.results().unannounced, 1);
});

test("a lost piece of a reply is asked for again, with nothing wrong shown", async () => {
  const r = await rig();
  let lose = 1;
  r.pedal.losePacket = (_, i) => i === 4 && lose-- > 0;
  r.press("MOD");
  await r.clock.run(5000);
  agrees(r);
  const s = settled(r);
  assert.deepEqual([s.confirmed, s.missed, s.rereads], [1, 0, 1]);
});

test("a dropped connection comes back by itself, and presses under way are given up, not sent late", async () => {
  const r = await rig();
  r.press("MOD");
  r.pedal.loseCommand = (p) => p[0] === 0x11;
  await r.clock.run(5);
  r.pedal.reachable = false;
  r.pedal.drop();
  assert.equal(r.link.state, "reconnecting");
  assert.equal(r.shows("MOD"), null);
  r.press("MOD"); // does nothing
  await r.clock.run(20000);
  assert.equal(r.link.state, "reconnecting");
  r.pedal.loseCommand = () => false;
  r.pedal.reachable = true;
  const before = r.pedal.received.length;
  await r.clock.run(7000);
  assert.equal(r.link.state, "connected");
  agrees(r);
  assert.ok(r.pedal.received.slice(before).every(([kind]) => kind === 0x12));
  const s = settled(r);
  assert.deepEqual([s.presses, s.notChecked, s.drops.length], [1, 1, 1]);
  assert.ok(s.drops[0].backAfterMs >= 20000 && s.drops[0].backAfterMs <= 27000, `${s.drops[0].backAfterMs}`);
  assert.ok(s.connectedMs < 12000);
  r.press("MOD");
  await r.clock.run(2000);
  assert.equal(settled(r).confirmed, 1);
});

test("a drop at any moment leaves nothing hanging", async () => {
  let tried = 0;
  for (let ms = 0; ms <= 1500; ms += 50) {
    const r = await rig();
    r.press("MOD");
    await r.clock.run(ms);
    r.pedal.drop();
    await r.clock.run(5000);
    assert.equal(r.link.state, "connected", `drop at ${ms} ms`);
    agrees(r);
    assert.equal(settled(r).drops.length, 1);
    tried++;
  }
  assert.equal(tried, 31);
});

test("connected but silent: the connection is made again", async () => {
  const r = await rig();
  r.pedal.silent = true;
  await r.clock.run(12000);
  assert.ok(r.live.results().drops.length >= 1);
  assert.ok(r.pedal.closed >= 1); // the dead connection was let go of first
  r.pedal.silent = false;
  await r.clock.run(10000);
  assert.equal(r.link.state, "connected");
  agrees(r);
});

test("connecting: each way it can fail says what to do, and it can be tried again", async () => {
  const r = await rig({ connect: false });
  r.pedal.choosing = Object.assign(new Error("User cancelled"), { name: "NotFoundError" });
  await assert.rejects(r.link.connect(), /pairing mode/);
  assert.equal(r.link.state, "off");
  r.pedal.choosing = null;

  r.pedal.name = "GP-500 BLE";
  await assert.rejects(r.link.connect(), /isn't a GP-50/);
  assert.equal(r.pedal.connects, 0);
  r.pedal.name = "GP-50 BLE";

  r.pedal.reachable = false;
  const failing = assert.rejects(r.link.connect(), /Put it in pairing mode/);
  await r.clock.run(5000);
  await failing;
  assert.equal(r.pedal.connects, 3);
  assert.equal(r.link.state, "off");

  r.pedal.reachable = true;
  const connecting = r.link.connect();
  await r.clock.run(8000);
  await connecting;
  agrees(r);
});

test("Disconnect stays disconnected, isn't a drop, and the counts can start over", async () => {
  const r = await rig();
  r.press("MOD");
  await r.clock.run(2000);
  r.link.disconnect();
  await r.clock.run(30000);
  assert.equal(r.link.state, "off");
  assert.equal(r.pedal.connected, false);
  const s = settled(r);
  assert.deepEqual([s.drops.length, s.confirmed, s.connectedMs], [0, 1, 9680]);
  r.live.startOver();
  assert.equal(r.live.results().presses, 0);
});

test("half an hour: the connection is looked at all along, and stays quiet otherwise", async () => {
  const r = await rig();
  for (let i = 0; i < 180; i++) {
    r.press(MODULES[i % 10].name);
    await r.clock.run(10000);
  }
  agrees(r);
  const s = settled(r);
  assert.deepEqual([s.presses, s.confirmed, s.missed, s.drops.length, s.unannounced, s.rereads], [180, 180, 0, 0, 0, 0]);
  assert.equal(s.connectedMs, 1807680);
});

test("the patch's name: read once, there at once on every patch, and never in a press's way", async () => {
  const r = await rig();
  assert.equal(r.live.name, "Pretend 0");
  for (const slot of [5, 6, 99]) {
    r.pedal.choosePatch(slot);
    await r.clock.run(300);
    assert.equal(r.live.name, `Pretend ${slot}`);
    await r.clock.run(1000);
  }
  assert.equal(r.pedal.received.filter(([, fn]) => fn === 0x40).length, 1);
});

test("pieces of the long name list lost on every try: put together from the tries", async () => {
  const r = await rig({ connect: false });
  let names = 0, list = 0;
  r.pedal.losePacket = (p, i) => { if (i === 0) names += (list = p[1]) === 0x40; return list === 0x40 && i === names + 8 && names < 3; };
  const connecting = r.link.connect();
  await r.clock.run(10000);
  await connecting;
  assert.equal(names, 2);
  assert.equal(r.live.name, "Pretend 0");
  assert.equal(r.live.results().rereads, 1);
  agrees(r);
});

test("no names at all: the buttons work without", async () => {
  const r = await rig({ connect: false });
  r.pedal.loseCommand = (p) => p[1] === 0x40;
  const connecting = r.link.connect();
  await r.clock.run(10000);
  await connecting;
  assert.equal(r.live.name, "");
  agrees(r);
  r.press("MOD");
  await r.clock.run(2000);
  assert.equal(settled(r).confirmed, 1);
});

test("a dead connection that Chrome keeps handing out: one drop, never shown as connected, and it says so", async () => {
  const r = await rig();
  r.pedal.zombie = true; // as in the log of 2026-12-29
  await r.clock.run(3500);
  assert.equal(r.link.state, "reconnecting");
  const states = new Set();
  const before = r.pedal.connects;
  const heard = r.link.onState;
  r.link.onState = (s) => { states.add(s); heard(s); };
  await r.clock.run(60000);
  assert.equal(r.link.stuck, true);
  assert.equal(states.has("connected"), false);
  assert.equal(settled(r).drops.length, 1);
  assert.ok(r.pedal.connects - before <= 16, `${r.pedal.connects - before} tries in a minute`);
  r.pedal.zombie = false; // if it ever comes right by itself
  r.pedal.connected = false;
  await r.clock.run(10000);
  assert.equal(r.link.state, "connected");
  assert.equal(r.link.stuck, false);
  agrees(r);
});

test("Connect with Chrome still holding the dead connection: refused, and says why", async () => {
  const r = await rig();
  r.pedal.zombie = true;
  await r.clock.run(5000);
  r.link.disconnect();
  const failing = assert.rejects(r.link.connect(), /old, dead connection/);
  await r.clock.run(10000);
  await failing;
  assert.deepEqual([r.link.state, r.link.stuck], ["off", true]);
});

test("a drop is noticed within 3.4 s of the last answer, even when the browser says nothing", async () => {
  const r = await rig();
  const t0 = r.clock.now();
  r.pedal.zombie = true;
  while (r.link.state === "connected") await r.clock.run(50);
  assert.ok(r.clock.now() - t0 <= 3400, `${r.clock.now() - t0} ms`);
});

test("one refused send is tried again, and isn't a drop", async () => {
  const r = await rig();
  r.pedal.zombie = true;
  r.press("MOD");
  await r.clock.run(50);
  r.pedal.zombie = false;
  await r.clock.run(3000);
  agrees(r);
  const s = settled(r);
  assert.deepEqual([s.confirmed, s.missed, s.drops.length], [1, 0, 0]);
});

test("a press doesn't wait long behind a read that lost a piece", async () => {
  for (let lost = 0; lost < 6; lost++) {
    const r = await rig();
    let once = 1;
    r.pedal.losePacket = (p, i) => i === lost && (p[1] === 0x41 || i > 0) && once-- > 0;
    r.press("MOD");
    await r.clock.run(500); // the check is under way
    r.press("DLY");
    await r.clock.run(5000);
    agrees(r);
    const s = settled(r);
    assert.equal(s.confirmed, 2);
    assert.ok(Math.max(...s.delays) <= (lost < 5 ? 650 : 1000), `piece ${lost}: ${Math.max(...s.delays)} ms`);
  }
});

test("loading the page again keeps the counts, and the drop goes on until the pedal is back", async () => {
  const a = await rig();
  a.press("MOD");
  await a.clock.run(3000);
  a.pedal.zombie = true;
  await a.clock.run(20000);
  const carried = JSON.parse(JSON.stringify(a.live.carry()));

  const b = await rig({ connect: false });
  b.live.takeUp(carried);
  const connecting = b.link.connect();
  await b.clock.run(4000);
  await connecting;
  const s = settled(b);
  assert.deepEqual([s.presses, s.confirmed, s.drops.length], [1, 1, 1]);
  assert.ok(s.drops[0].backAfterMs > 15000 && s.drops[0].backAfterMs < 21000, `${s.drops[0].backAfterMs}`);
  assert.ok(s.connectedMs > a.live.results().connectedMs);
});

test("a press on a dead connection shows it at once", async () => {
  const r = await rig();
  r.pedal.zombie = true;
  r.press("MOD");
  await r.clock.run(150);
  assert.equal(r.link.state, "reconnecting");
  assert.equal(r.shows("MOD"), null);
  assert.equal(settled(r).notChecked, 1);
});

test("the dead connection after opening the page again, when listening fails already: says what holds it", async () => {
  const r = await rig({ connect: false });
  r.pedal.zombie = "new page";
  const failing = assert.rejects(r.link.connect(), /old, dead connection/);
  await r.clock.run(10000);
  await failing;
  assert.deepEqual([r.link.state, r.link.stuck], ["off", true]);
  r.pedal.zombie = false; // Chrome was stopped
  const connecting = r.link.connect();
  await r.clock.run(5000);
  await connecting;
  assert.deepEqual([r.link.state, r.link.stuck], ["connected", false]);
  agrees(r);
});

test("a real connection that fails at listening isn't called dead, and names the step", async () => {
  const r = await rig({ connect: false });
  const open = r.pedal._connect.bind(r.pedal);
  r.pedal._connect = async () => { const server = await open(); r.pedal.zombie = "new page"; setImmediate(() => { r.pedal.zombie = false; }); return server; };
  const failing = assert.rejects(r.link.connect(), /listening: GATT operation failed.*pairing mode/);
  await r.clock.run(10000);
  await failing;
  assert.equal(r.link.stuck, false);
});

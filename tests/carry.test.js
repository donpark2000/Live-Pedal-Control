// What is kept of the counts and the log when the app is closed.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Carry, trimLines } from "../src/ui/carry.js";
import { agreesOnCounts, rig } from "./helpers.js";

/** The browser's storage, with room for so many characters. */
class Store {
  constructor(room = Infinity) { this.room = room; this.map = new Map(); }
  getItem(k) { return this.map.get(k) ?? null; }
  removeItem(k) { this.map.delete(k); }
  setItem(k, v) {
    if (v.length > this.room) throw new Error("The quota has been exceeded.");
    this.map.set(k, v);
  }
}

/** The app open on a pretend pedal, as a page that shares `store` with the next one. */
async function page(store, time, options) {
  const r = await rig(options);
  return { ...r, carry: new Carry({ storage: () => store, live: r.live, log: r.log, now: () => time.now }) };
}

test("closed and opened again: the counts go on, the log has both, and the last error is known", async () => {
  const store = new Store(), time = { now: 1e12 };
  const first = await page(store, time);
  first.press("MOD");
  await first.clock.run(3000);
  first.live.goToPatch(4);
  await first.clock.run(3000);
  first.pedal.drop();
  await first.clock.run(15000);
  first.log.error("It broke");
  const before = first.live.results();
  assert.deepEqual([before.presses, before.patches, before.drops.length], [1, 1, 1]);
  assert.ok(first.carry.keep());

  time.now += 20000;
  const second = await page(store, time, { connect: false });
  assert.ok(second.carry.takeUp());
  agreesOnCounts(second.live.results(), before);
  assert.equal(second.log.lastError, "It broke");
  const text = second.log.text();
  for (const line of first.log.lines) assert.ok(text.includes(line), line);
  assert.match(second.log.lines.at(-1), /Opened again 2001-09-09T01:47:00.000Z, 20 s after/);
  const connecting = second.link.connect();
  await second.clock.run(8000);
  await connecting;
  second.press("MOD");
  await second.clock.run(3000);
  const after = second.live.results();
  assert.deepEqual([after.presses, after.confirmed, after.drops.length], [2, 2, 1]);
  assert.ok(after.connectedMs > before.connectedMs);

  second.carry.keep(); // and once more
  const third = await page(store, time, { connect: false });
  third.carry.takeUp();
  assert.equal(third.live.results().presses, 2);
  assert.equal(third.log.text().match(/Opened again/g).length, 2);
});

test("after an hour it's another session, and what was kept is gone", async () => {
  for (const [ms, taken] of [[60 * 60 * 1000 - 1, true], [60 * 60 * 1000, false]]) {
    const store = new Store(), time = { now: 1e12 };
    const first = await page(store, time);
    first.press("MOD");
    first.carry.keep();
    time.now += ms;
    const second = await page(store, time, { connect: false });
    assert.equal(second.carry.takeUp(), taken);
    assert.equal(second.live.results().presses, taken ? 1 : 0);
    assert.equal(store.map.size, taken ? 1 : 0);
  }
});

test("opened and closed again at once: nothing is lost", async () => {
  const store = new Store(), time = { now: 1e12 };
  const first = await page(store, time);
  first.press("MOD");
  first.carry.keep();
  for (let i = 0; i < 2; i++) { // neither gets to keep anything itself
    const next = await page(store, time, { connect: false });
    assert.ok(next.carry.takeUp());
    assert.equal(next.live.results().presses, 1);
  }
});

test("no room: less of the log, but always the counts; no storage at all, or nonsense in it: one warning, and it goes on", async () => {
  const time = { now: 1e12 };
  const first = await page(new Store(5000), time);
  first.press("MOD");
  await first.clock.run(3000);
  assert.ok(first.log.lines.join("").length > 5000);
  assert.ok(first.carry.keep());
  const second = await page(first.carry.storage(), time, { connect: false });
  assert.ok(second.carry.takeUp());
  assert.equal(second.live.results().confirmed, 1);
  assert.match(second.log.lines.join("\n"), /\d+ older lines left out/);

  const none = await page(null, time);
  none.carry.storage = () => { throw new Error("Access denied"); };
  assert.deepEqual([none.carry.keep(), none.carry.keep(), none.carry.takeUp()], [false, false, false]);
  assert.equal(none.log.lines.filter((l) => l.includes("can't be kept")).length, 1);

  const odd = new Store();
  odd.setItem(none.carry.key, "{nonsense");
  const r = await page(odd, time);
  assert.equal(r.carry.takeUp(), false);
  assert.match(r.log.lines.at(-1), /Nothing kept from before/);
});

test("the pretend pedal's counts never mix with the real one's", async () => {
  const store = new Store(), r = await rig();
  new Carry({ storage: () => store, live: r.live, log: r.log, pretend: true }).keep();
  assert.equal(new Carry({ storage: () => store, live: r.live, log: r.log }).takeUp(), false);
  assert.equal(store.map.size, 1);
});

test("a log too long: the oldest raw messages go first, then the oldest of the rest", () => {
  const lines = ["[+1s] INFO  a", "[+2s] DEBUG b", "[+3s] WARN  c", "[+4s] DEBUG d"]; // 13 characters each
  assert.deepEqual(trimLines(lines, 52), lines);
  assert.deepEqual(trimLines(lines, 51), [lines[0], lines[2], lines[3]]);
  assert.deepEqual(trimLines(lines, 26), [lines[0], lines[2]]);
  assert.deepEqual(trimLines(lines, 13), [lines[2]]);
  assert.deepEqual(trimLines(lines, 0), []);
});

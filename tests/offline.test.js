// The installed app: its manifest and icons, the site tools/make-site.js puts
// together, and sw.js as published, run against a pretend browser and network.
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, posix } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { inflateSync } from "node:zlib";
import { copyText, noOfflineCopy, pageText } from "../src/ui/offline.js";
import { drawIcon, encodePng, ICONS } from "../tools/make-icons.js";
import { makeSite } from "../tools/make-site.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (...path) => readFileSync(join(...path), "utf8");

/** The picture in a PNG from make-icons.js, unpacked: another zlib may pack it differently. */
function pixels(png) {
  const data = [];
  for (let at = 8; at < png.length; at += 12 + png.readUInt32BE(at)) if (png.toString("latin1", at + 4, at + 8) === "IDAT") data.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)));
  return inflateSync(Buffer.concat(data));
}

test("the icons are what tools/make-icons.js draws now", () => {
  for (const icon of ICONS) {
    const file = readFileSync(join(root, icon.file));
    assert.equal(file.readUInt32BE(16), icon.size);
    assert.ok(pixels(file).equals(pixels(encodePng(icon.size, drawIcon(icon)))), `${icon.file} is out of date: node tools/make-icons.js`);
  }
});

test("the manifest: installable, and no id, which would make this and other apps on the host one app", () => {
  const m = JSON.parse(read(root, "manifest.webmanifest"));
  assert.ok(!("id" in m));
  assert.deepEqual([m.name, m.start_url, m.scope, m.display], ["Live Pedal Control", "./", "./", "fullscreen"]);
  assert.deepEqual(m.icons.map((i) => [i.src, i.sizes, i.purpose === "maskable"]), ICONS.map((i) => [i.file, `${i.size}x${i.size}`, i.maskable]));
});

function madeSite(t, stamp = "abc1234") {
  const out = mkdtempSync(join(tmpdir(), "live-pedal-"));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  const stored = makeSite(out, stamp);
  return { out, stored, worker: read(out, "sw.js") };
}

test("the published site: all code in the version's folder, every file asked for there, and all in the offline copy", (t) => {
  const { out, stored, worker } = madeSite(t);
  const all = readdirSync(out, { recursive: true, withFileTypes: true }).filter((d) => d.isFile()).length;
  assert.equal(stored.length, all - 2); // not sw.js and LICENSE
  assert.deepEqual(JSON.parse(/^const FILES = (.*);$/m.exec(worker)[1]), stored);
  const files = [...read(out, "index.html").matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(files, ["manifest.webmanifest", "icons/icon-192.png", "v-abc1234/src/ui/style.css", APP]);
  let imports = 0;
  const follow = (file) => {
    assert.ok(stored.includes(file), file);
    for (const [, next] of read(out, file).matchAll(/(?:from|import\()\s*"(\.[^"]+)"/g)) {
      imports++;
      follow(posix.join(posix.dirname(file), next));
    }
  };
  follow(APP);
  assert.ok(imports >= 10, `${imports} imports followed`);
  assert.ok(stored.includes("tests/fixtures/real.json"));
  assert.match(read(out, "v-abc1234/src/ui/version.js"), /RELEASE = "\d+\.\d+\.\d+";\n.*BUILD = "abc1234"/);
  assert.throws(() => makeSite(out, "again"), /isn't empty/);
  assert.throws(() => makeSite(join(out, "x"), "../up"), /Not usable/);
  assert.throws(() => makeSite(join(out, "x")), /Not usable/);
});

// ---------------------------------------------------------------- the worker

const BASE = "https://example.test/app/";
const settle = async () => { for (let i = 0; i < 50; i++) await Promise.resolve(); };

/** Runs a worker's text. `caches` can be shared, as by two versions of the worker. */
function run(text, { caches = new Map(), page = null } = {}) {
  const on = {};
  const net = { fetched: [], up: true, waiting: null };
  const timers = [];
  const urlOf = (r) => new URL(r.url ?? r, BASE).href;
  const answer = (url) => ({ from: "network", url, text: async () => page ?? `<script src="v-${/live-pedal-control-([\w-]+)"/.exec(text)[1]}/src/ui/page.js">` });
  const fetch = async (r, init) => {
    net.fetched.push([urlOf(r), init?.cache ?? r.cache]);
    if (net.waiting) await net.waiting;
    if (!net.up) throw new TypeError("Failed to fetch");
    return answer(urlOf(r));
  };
  const open = async (name) => {
    if (!caches.has(name)) caches.set(name, new Map());
    const c = caches.get(name);
    return {
      addAll: async (list) => { for (const r of list) c.set(urlOf(r), { ...(await fetch(r)), from: name }); },
      match: async (r) => c.get(urlOf(r)), keys: async () => [...c.keys()],
    };
  };
  const self = { location: new URL("sw.js", BASE), addEventListener: (type, f) => { on[type] = f; }, clients: { claim: async () => { self.claimed = true; } } };
  vm.runInNewContext(text, {
    self, fetch, URL, Response: { error: () => "error" }, performance: { now: () => 0 },
    Request: class { constructor(url, init) { Object.assign(this, init, { url }); } },
    setTimeout: (f, ms) => timers.push({ f, ms }), clearTimeout: (n) => { timers[n - 1] = null; },
    caches: { open, keys: async () => [...caches.keys()], delete: async (k) => caches.delete(k), match: async (r) => [...caches.values()].map((c) => c.get(urlOf(r))).find(Boolean) },
  });
  const fire = (type, event = {}) => {
    let result;
    on[type]({ ...event, waitUntil: (p) => { result = p; }, respondWith: (p) => { result = p; } });
    return result;
  };
  const get = (path, mode = "cors") => fire("fetch", { request: { url: urlOf(path), method: "GET", mode } });
  return { fire, get, net, caches, timers, self };
}
const APP = "v-abc1234/src/ui/page.js";

test("in the repo the worker stores and answers nothing, and removes only this app's copies", async () => {
  const w = run(read(root, "sw.js"), { caches: new Map([["live-pedal-control-old", new Map()], ["gp-pm-1", new Map()]]) });
  assert.equal(w.fire("install"), undefined);
  assert.equal(w.get("index.html", "navigate"), undefined);
  await w.fire("activate");
  assert.deepEqual([...w.caches.keys()], ["gp-pm-1"]);
});

test("offline, the page and every file come from the copy, also for a page opened before it was made", async (t) => {
  const { worker, stored } = madeSite(t);
  const w = run(worker, { caches: new Map([["live-pedal-control-old", new Map()], ["gp-pm-1", new Map()]]) });
  await w.fire("install");
  assert.deepEqual(w.net.fetched.map(([, cache]) => cache), stored.map(() => "reload"));
  await w.fire("activate");
  assert.deepEqual([...w.caches.keys()], ["gp-pm-1", "live-pedal-control-abc1234"]);
  assert.ok(w.self.claimed);
  w.net.up = false;
  assert.equal((await w.get("./?fake", "navigate")).url, `${BASE}index.html`);
  for (const f of stored) assert.equal((await w.get(f)).from, "live-pedal-control-abc1234", f);
  assert.equal(await w.get("icons/none.png"), "error");
  let info;
  await w.fire("message", { data: { type: "info" }, source: { postMessage: (m) => { info = m; } } });
  assert.deepEqual([info.cache, info.files, info.stored, info.page.how], ["live-pedal-control-abc1234", stored.length, stored.length, "failed"]);
});

test("online, the page, manifest and icons are the newest; the version's own files don't use the network", async (t) => {
  const w = run(madeSite(t).worker);
  await w.fire("install");
  w.net.fetched.length = 0;
  for (const [f, mode] of [["./", "navigate"], ["manifest.webmanifest"], ["icons/icon-192.png"]]) assert.equal((await w.get(f, mode)).from, "network", f);
  assert.equal(w.net.fetched.length, 3);
  assert.equal(w.net.fetched[0][1], "no-cache"); // not the browser's own copy, which may be the version before
  await w.get(APP);
  assert.equal(w.net.fetched.length, 3);
  assert.equal(w.fire("fetch", { request: { url: "https://elsewhere.test/", method: "GET" } }), undefined);
  assert.equal(w.fire("fetch", { request: { url: `${BASE}index.html`, method: "POST", mode: "cors" } }), undefined);
});

test("a slow network: the stored page after 1.5 s; with nothing stored it's waited for", async (t) => {
  const { worker } = madeSite(t);
  for (const has of [true, false]) {
    const w = run(worker);
    if (has) await w.fire("install");
    let arrive;
    w.net.waiting = new Promise((r) => { arrive = r; });
    const page = w.get("./", "navigate");
    await settle();
    assert.deepEqual(w.timers.map((x) => x?.ms), has ? [1500] : []);
    let got = null; // not awaited: a page that never comes must fail the test, not hang it
    page.then((r) => { got = r; });
    if (has) w.timers[0].f(); else arrive();
    await settle();
    assert.equal(got?.from, has ? "live-pedal-control-abc1234" : "network");
    arrive();
  }
});

test("a mixed or partial set is never kept: an old page, or a file that didn't arrive", async (t) => {
  const { worker } = madeSite(t);
  const old = run(worker, { page: '<script src="v-older/src/ui/page.js">' });
  await assert.rejects(old.fire("install"), /another version/);
  assert.equal(old.caches.size, 0);
  const cut = run(worker);
  cut.net.up = false;
  await assert.rejects(cut.fire("install"), /Failed to fetch/);
  assert.equal(cut.caches.size, 0);
});

test("a new version waits, and meanwhile each page gets its own version's files with no network", async (t) => {
  const first = madeSite(t).worker;
  const one = run(first);
  await one.fire("install");
  await one.fire("activate");
  const two = run(madeSite(t, "def5678").worker, { caches: one.caches });
  await two.fire("install");
  assert.doesNotMatch(first, /skipWaiting\(/);
  one.net.up = false; // the first is still in charge: its own page, and one opened since from the network
  assert.equal((await one.get(APP)).from, "live-pedal-control-abc1234");
  assert.equal((await one.get("v-def5678/src/ui/page.js")).from, "live-pedal-control-def5678");
  await two.fire("activate");
  assert.deepEqual([...one.caches.keys()], ["live-pedal-control-def5678"]);
});

test("the log says why there's no offline copy, what's stored, and where the page came from", () => {
  const ok = { build: "abc1234", hasWorker: true, secure: true };
  assert.equal(noOfflineCopy(ok), null);
  assert.match(noOfflineCopy({ ...ok, build: /BUILD = "(.*)"/.exec(read(root, "src/ui/version.js"))[1] }), /development copy/);
  for (const no of [{ hasWorker: false }, { secure: false }]) assert.ok(noOfflineCopy({ ...ok, ...no }));
  assert.equal(copyText({ cache: "c", files: 3, stored: 3 }), "c, 3 of 3 files");
  assert.match(copyText({ cache: "c", files: 3, stored: 1 }), /incomplete/);
  assert.match(pageText({ how: "slow", ms: 1500 }), /offline copy.*slow \(1500 ms\)/);
  assert.equal(pageText(null), null);
});

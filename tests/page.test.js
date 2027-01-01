import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { slideTo } from "../src/ui/slider.js";
import { noBluetooth } from "../src/ui/advice.js";
import { issueUrl } from "../src/ui/report.js";
import { clockText, median, moreRows, resultRows } from "../src/ui/results.js";

const root = new URL("../", import.meta.url);
const base = { presses: 0, confirmed: 0, missed: 0, failed: 0, notChecked: 0, noAnswer: 0, delays: [], drops: [], rereads: 0, unannounced: 0, connectedMs: 0, patches: 0, patchesMissed: 0, patchesFailed: 0, settings: 0, settingsMissed: 0, settingsFailed: 0 };

test("the counts in words", () => {
  const rows = (s) => Object.fromEntries([...resultRows({ ...base, ...s }), ...moreRows({ ...base, ...s })]);
  assert.equal(rows({})["Usual delay"], "–");
  assert.equal(rows({})["Connection drops"], "0");
  const r = rows({ connectedMs: 1861000, delays: [300, 20, 40], drops: [{ at: 1, backAfterMs: 1234 }, { at: 2, backAfterMs: null }], rereads: 1 });
  assert.equal(r["Time connected"], "31:01");
  assert.equal(r["Usual delay"], "40 ms");
  assert.equal(r["Longest delay"], "300 ms");
  assert.equal(r["Connection drops"], "2 (back after 1.2 s, 1 not back)");
  assert.equal(r["Read again after a failed read"], "1 time");
  assert.deepEqual([rows({ patches: 3 })["Patch changes"], rows({ patches: 9, patchesMissed: 2 })["Patch changes"], rows({ settings: 9, settingsMissed: 2, settingsFailed: 1 })["Setting, effect and volume messages"]],
    ["3", "9 (2 sent again)", "9 (2 sent again, 1 failed)"]);
  assert.equal(median([1, 3]), 2);
  assert.equal(clockText(59999), "0:59");
});

test("no Bluetooth: says what was tested to work, and on Linux which setting may help", () => {
  const linux = "Mozilla/5.0 (X11; Linux x86_64) Chrome/146.0.0.0", others = ["Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)", "Mozilla/5.0 (Linux; Android 10; K) Chrome/146.0.0.0", "Mozilla/5.0 (Windows NT 10.0) Firefox/140.0"];
  for (const userAgent of [linux, ...others]) assert.match(noBluetooth({ userAgent }), /Chrome on Android, Edge on a Windows PC, and the Bluefy browser on an iPhone\. Others may work too\./);
  assert.match(noBluetooth({ userAgent: linux }), /hasn't been tested.*chrome:\/\/flags/);
  for (const userAgent of others) assert.doesNotMatch(noBluetooth({ userAgent }), /flags/, userAgent);
});

test("the link to GitHub's form: filled in, and short enough whatever went wrong", () => {
  const url = (lastError) => new URL(issueUrl({ version: "0.9.0 (abc)", browser: "A browser & more", lastError }));
  const { origin, pathname, searchParams } = url("It broke\nat line 3");
  assert.equal(origin + pathname, "https://github.com/donpark2000/Live-Pedal-Control/issues/new");
  assert.match(searchParams.get("body"), /public[^]*Version: 0\.9\.0 \(abc\)\n- Browser: A browser & more\n- Last error: It broke\n/);
  assert.match(url(null).searchParams.get("body"), /Last error: none/);
  assert.ok(url("ü&".repeat(9000)).href.length < 8000);
});

test("the slider moves by how far the finger does, over its whole width from end to end", () => {
  assert.equal(slideTo(40, 0, 600, 0, 100), 40);
  assert.equal(slideTo(40, 60, 600, 0, 100), 50);
  assert.equal(slideTo(0, -300, 600, -50, 50), -50);
  assert.equal(slideTo(5, 10, 0, 0, 100), 1005); // no width yet: kept in range by the setting
});

test("every source file parses, and every id the page's code uses is in the page", () => {
  const files = readdirSync(new URL("src/", root), { recursive: true }).filter((f) => f.endsWith(".js"));
  assert.ok(files.length >= 9, `${files.length} files`);
  for (const f of files) {
    const r = spawnSync(process.execPath, ["--check", fileURLToPath(new URL(`src/${f.replaceAll("\\", "/")}`, root))], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
  }
  const html = readFileSync(new URL("index.html", root), "utf8");
  const ids = [...readFileSync(new URL("src/ui/page.js", root), "utf8").matchAll(/\$\("([a-z]+)"\)/g)].map((m) => m[1]);
  assert.ok(new Set(ids).size >= 8);
  for (const id of ids) assert.ok(html.includes(`id="${id}"`), id);
});

test("what the page keeps in the shared address's storage starts with the app's own name", () => {
  const files = readdirSync(new URL("src/", root), { recursive: true }).filter((f) => f.endsWith(".js"));
  const uses = files.filter((f) => /(?:local|session)Storage|\.setItem/.test(readFileSync(new URL(`src/${f.replaceAll("\\", "/")}`, root), "utf8"))).map((f) => f.replaceAll("\\", "/"));
  assert.deepEqual(uses.sort(), ["ui/carry.js", "ui/page.js"]);
  assert.match(readFileSync(new URL("src/ui/carry.js", root), "utf8"), /KEY = "live-pedal-control:/);
  assert.equal(readFileSync(new URL("src/ui/page.js", root), "utf8").match(/localStorage|sessionStorage/g).length, 1, "only handed to Carry");
});

test("the page loads nothing from other sites", () => {
  const texts = ["index.html", "src/ui/style.css", "src/ui/page.js"].map((f) => readFileSync(new URL(f, root), "utf8"));
  for (const t of texts) assert.doesNotMatch(t, /https?:\/\//);
});

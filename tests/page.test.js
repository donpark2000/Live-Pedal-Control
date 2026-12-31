import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { slideTo } from "../src/ui/slider.js";
import { noBluetooth } from "../src/ui/advice.js";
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

test("no Bluetooth: advice that can work where you are", () => {
  const on = (userAgent, maxTouchPoints = 0) => noBluetooth({ userAgent, maxTouchPoints });
  const chrome = "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36";
  for (const apple of [on("Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)"), on("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5)]) {
    assert.match(apple, /Bluefy/);
    assert.doesNotMatch(apple, /Chrome/);
  }
  assert.match(on(`Mozilla/5.0 (X11; Linux x86_64) ${chrome}`), /chrome:\/\/flags.*hasn't been tested/);
  for (const other of ["Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0", `Mozilla/5.0 (Linux; Android 10; K) ${chrome}`, "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Firefox/140.0"]) {
    assert.match(on(other), /Use Chrome or Edge/, other);
  }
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
  const code = readFileSync(new URL("src/ui/page.js", root), "utf8");
  assert.match(code, /CARRY = "live-pedal-control:/);
  const uses = [...code.matchAll(/(?:session|local)Storage\.\w+\((\w+)/g)].map((m) => m[1]);
  assert.deepEqual(uses, ["CARRY", "CARRY", "CARRY"]);
});

test("the page loads nothing from other sites", () => {
  const texts = ["index.html", "src/ui/style.css", "src/ui/page.js"].map((f) => readFileSync(new URL(f, root), "utf8"));
  for (const t of texts) assert.doesNotMatch(t, /https?:\/\//);
});

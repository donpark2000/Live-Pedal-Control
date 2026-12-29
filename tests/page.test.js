import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { slideTo } from "../src/ui/slider.js";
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
  assert.deepEqual([rows({ patches: 3 })["Patch changes"], rows({ patches: 9, patchesMissed: 2 })["Patch changes"], rows({ settings: 9, settingsMissed: 2, settingsFailed: 1 })["Setting and volume messages"]],
    ["3", "9 (2 sent again)", "9 (2 sent again, 1 failed)"]);
  assert.equal(median([1, 3]), 2);
  assert.equal(clockText(59999), "0:59");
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

test("the published site: every file the page asks for is there, in the version's own folder", () => {
  const to = mkdtempSync(join(tmpdir(), "live-pedal-"));
  try {
    const make = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL("tools/make-site.js", root)), ...args], { encoding: "utf8" });
    assert.equal(make(to).status, 1); // no version
    assert.equal(make(to, "abc1234").status, 0);
    const html = readFileSync(join(to, "index.html"), "utf8");
    const files = [...html.matchAll(/(?:src|href)="(?!data:)([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(files, ["v-abc1234/src/ui/style.css", "v-abc1234/src/ui/page.js"]);
    let imports = 0;
    const follow = (file) => {
      for (const [, next] of readFileSync(file, "utf8").matchAll(/(?:from|import\()\s*"(\.[^"]+)"/g)) {
        imports++;
        follow(join(dirname(file), next));
      }
    };
    follow(join(to, files[1]));
    assert.ok(imports >= 10, `${imports} imports followed`);
    assert.match(readFileSync(join(to, "v-abc1234/src/ui/version.js"), "utf8"), /"abc1234"/);
    assert.ok(existsSync(join(to, "tests/fixtures/real.json")));
  } finally {
    rmSync(to, { recursive: true });
  }
});

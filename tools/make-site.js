// Makes the folder that is published: node tools/make-site.js <new folder> <version>.
// To try it: node serve.js 8021 <new folder>.
// The code goes in a folder named after its version, so a browser can't mix two versions,
// and sw.js gets the list of files to keep for use without internet.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const AT_ROOT = ["index.html", "manifest.webmanifest", "sw.js", "icons", "LICENSE", "tests/fixtures/real.json"]; // the last for ?pretend

const filesIn = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((d) => d.isFile())
  .map((d) => relative(dir, join(d.parentPath ?? d.path, d.name)).split(sep).join("/")).sort();

/** Changes a file's text; `from` must be there exactly `times`, or the site isn't what this tool thinks. */
function edit(path, from, to, times = 1) {
  const parts = readFileSync(path, "utf8").split(from);
  if (parts.length !== times + 1) throw new Error(`${path}: expected ${times} times: ${from}`);
  writeFileSync(path, parts.join(to));
}

/** @returns {string[]} the files of the offline copy. Throws if anything the page needs is missing. */
export function makeSite(to, version) {
  if (!/^[\w-]+$/.test(version ?? "")) throw new Error(`Not usable as a version: ${version}`);
  if (existsSync(to) && readdirSync(to).length) throw new Error(`${to} isn't empty.`);
  const code = `v-${version}`;
  mkdirSync(to, { recursive: true });
  for (const f of AT_ROOT) cpSync(join(ROOT, f), join(to, f), { recursive: true });
  cpSync(join(ROOT, "src"), join(to, code, "src"), { recursive: true });
  writeFileSync(join(to, code, "src/ui/version.js"), `export const VERSION = ${JSON.stringify(version)};\n`);
  edit(join(to, "index.html"), '"src/ui/', `"${code}/src/ui/`, 2);

  const named = [...readFileSync(join(to, "index.html"), "utf8").matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  const icons = JSON.parse(readFileSync(join(to, "manifest.webmanifest"), "utf8")).icons.map((i) => i.src);
  for (const f of [...named, ...icons]) if (!existsSync(join(to, f))) throw new Error(`Missing: ${f}`);

  const stored = filesIn(to).filter((f) => !["sw.js", "LICENSE"].includes(f));
  edit(join(to, "sw.js"), "live-pedal-control-unstamped", `live-pedal-control-${version}`);
  edit(join(to, "sw.js"), "FILES = []", `FILES = ${JSON.stringify(stored)}`);
  return stored;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [to, version] = process.argv.slice(2);
  if (!to || !version) {
    console.error("Usage: node tools/make-site.js <new folder> <version>");
    process.exitCode = 1;
  } else console.log(`Made ${to}, version ${version}: ${makeSite(resolve(to), version).length} files in the offline copy.`);
}

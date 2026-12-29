// Makes the folder that is published: node tools/make-site.js <folder> <version>.
// The code goes in a folder named after its version, so a browser can't mix two versions.

import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const [to, version] = process.argv.slice(2);
if (!to || !/^[\w.-]+$/.test(version ?? "")) {
  console.error("Usage: node tools/make-site.js <folder> <version>");
  process.exit(1);
}
const code = `v-${version}`;
mkdirSync(join(to, "tests/fixtures"), { recursive: true });
cpSync(join(root, "src"), join(to, code, "src"), { recursive: true });
cpSync(join(root, "tests/fixtures/real.json"), join(to, "tests/fixtures/real.json")); // for ?pretend
cpSync(join(root, "LICENSE"), join(to, "LICENSE"));
writeFileSync(join(to, code, "src/ui/version.js"), `export const VERSION = ${JSON.stringify(version)};\n`);
const html = readFileSync(join(root, "index.html"), "utf8");
const paths = html.match(/"src\/ui\//g) ?? [];
if (paths.length !== 2) throw new Error(`index.html has ${paths.length} links into src/ui, expected 2`);
writeFileSync(join(to, "index.html"), html.replaceAll('"src/ui/', `"${code}/src/ui/`));
console.log(`Made ${to}, version ${version}`);

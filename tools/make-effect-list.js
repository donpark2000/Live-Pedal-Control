// Makes src/core/effect-list.js, the GP-50's effects and their settings, from the Patch
// Manager's effect map: node tools/make-effect-list.js [path to effect-map.json]
// Only facts are kept: codes, names, places, ranges. The map took them from Valeton Suite's files.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

export const MAP = fileURLToPath(new URL("../../GP-200-GP-50-Patch-Manager/src/core/gp50/effect-map.json", import.meta.url));
export const LIST = fileURLToPath(new URL("../src/core/effect-list.js", import.meta.url));

export function listText(mapText) {
  const { gp50, modules } = JSON.parse(mapText);
  const lines = Object.entries(gp50).map(([code, e]) => {
    const controls = e.controls.map((c) => [c.pos, c.name, c.min, c.max, c.step, c.def, ...(c.menu || c.syncPos !== undefined ? [c.menu ?? null] : []), ...(c.syncPos !== undefined ? [c.syncPos] : [])]);
    return `  ${code}: ${JSON.stringify([e.module === "NAM" ? e.title : e.name, modules.gp50.indexOf(e.module), (e.basedOn ?? "").replace(/^Original\s*[:：]?\s*/, ""), ...controls])},`;
  });
  return `// Made by tools/make-effect-list.js from the Patch Manager's effect map. Don't edit by hand.
// code: [name, module, what it is based on, ...settings], a setting being
// [place, name, min, max, step, default, choices, place of the switch that syncs it]
export const EFFECT_LIST = {
${lines.join("\n")}
};
`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const from = process.argv[2] ?? MAP;
  if (!existsSync(from)) {
    console.error(`Not found: ${from}`);
    process.exit(1);
  }
  const text = listText(readFileSync(from, "utf8"));
  writeFileSync(LIST, text);
  console.log(`Made ${LIST}: ${text.match(/^ {2}0x/gm).length} effects`);
}

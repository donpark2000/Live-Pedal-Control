// What each effect is called and which settings it has.

import { EFFECT_LIST } from "./effect-list.js";

const SNAPTONES = 0x0f000000, SNAPTONE_COUNT = 80;
const USER_IRS = 0x0a100000, IR_COUNT = 20;

/** The effect's place in the pedal's own list of names, for a SnapTone or a user IR. */
export function placeOf(code) {
  if (code >= SNAPTONES && code < SNAPTONES + SNAPTONE_COUNT) return { list: "snapTones", index: code - SNAPTONES };
  if (code >= USER_IRS && code < USER_IRS + IR_COUNT) return { list: "irs", index: code - USER_IRS };
  return null;
}

const made = new Map();

/** @returns {{name: string, settings: {pos, name, min, max, step, choices, syncedBy, isSync}[]}} no settings for an effect we don't know */
export function effectOf(code) {
  if (!made.has(code)) {
    const [name, ...rows] = EFFECT_LIST[code] ?? ["Unknown effect"];
    const syncs = rows.map((r) => r[6]).filter((p) => p !== undefined);
    made.set(code, Object.freeze({
      name,
      settings: Object.freeze(rows.map(([pos, name, min, max, step, choices, syncedBy]) =>
        Object.freeze({ pos, name, min, max, step, choices: choices ?? null, syncedBy: syncedBy ?? null, isSync: syncs.includes(pos) }))),
    }));
  }
  return made.get(code);
}

/**
 * Tempo sync is left to the pedal: with it on, a time or rate holds a note length instead, and
 * what the pedal does with the number when sync is switched by a message isn't known.
 */
export const isLocked = (setting, values) => setting.isSync || (setting.syncedBy !== null && values[setting.syncedBy] >= 0.5);

/** The nearest value the setting can have. */
export function fit(setting, value) {
  const steps = Math.round((value - setting.min) / setting.step);
  const v = Math.min(setting.max, Math.max(setting.min, setting.min + steps * setting.step));
  return setting.step < 1 ? Math.round(v * 10) / 10 : Math.round(v);
}

/** As the screen shows it. */
export function valueText(setting, value) {
  if (setting.choices) return setting.choices[Math.round(value)] ?? "?";
  return setting.step < 1 ? value.toFixed(1) : String(Math.round(value));
}

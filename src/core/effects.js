// What each effect is called, which settings it has, and which effects a module can have.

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

/** @returns {{name: string, basedOn: string, settings: {pos, name, min, max, step, def, choices, syncedBy, isSync}[]}} no settings for an effect we don't know */
export function effectOf(code) {
  if (!made.has(code)) {
    const [name, , basedOn = "", ...rows] = EFFECT_LIST[code] ?? ["Unknown effect"];
    const syncs = rows.map((r) => r[7]).filter((p) => p !== undefined);
    made.set(code, Object.freeze({
      name, basedOn,
      settings: Object.freeze(rows.map(([pos, name, min, max, step, def, choices, syncedBy]) =>
        Object.freeze({ pos, name, min, max, step, def, choices: choices ?? null, syncedBy: syncedBy ?? null, isSync: syncs.includes(pos) }))),
    }));
  }
  return made.get(code);
}

const byModule = new Map();
/** The codes of every effect a module can have, in the pedal's order. */
export function effectsFor(bit) {
  if (!byModule.has(bit)) byModule.set(bit, Object.freeze(Object.keys(EFFECT_LIST).map(Number).filter((code) => EFFECT_LIST[code][1] === bit)));
  return byModule.get(bit);
}

/** The 8 numbers a module has just after this effect was chosen. */
export function defaultsOf(code) {
  const values = Array(8).fill(0);
  for (const s of effectOf(code).settings) values[s.pos] = s.def;
  return values;
}

const FACTORY_SNAPTONES = 50; // the other 30 places are the user's
/**
 * The effects to choose from: Valeton's, and the user's own SnapTones and IRs. Empty places are
 * left out, except the one in use.
 * @param {{snapTones: {name, loaded}[], irs: {name, loaded}[]}} lists as read from the pedal; empty if that failed
 * @returns {{code, name, basedOn, own: boolean}[]}
 */
export function choicesFor(bit, lists, now) {
  return effectsFor(bit).flatMap((code) => {
    const place = placeOf(code);
    const { name, basedOn } = effectOf(code);
    if (!place) return [{ code, name, basedOn, own: false }];
    const there = lists[place.list]?.[place.index];
    const factory = place.list === "snapTones" && place.index < FACTORY_SNAPTONES;
    if (!factory && !there?.loaded && code !== now) return [];
    return [{ code, name: there?.name || name, basedOn, own: !factory }];
  });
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

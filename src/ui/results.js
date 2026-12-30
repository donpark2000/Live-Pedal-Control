// The counts, in words for the page and the saved log.

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const seconds = (ms) => `${(ms / 1000).toFixed(ms < 9950 ? 1 : 0)} s`;

export function clockText(ms) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function median(list) {
  const sorted = [...list].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const sent = (n, missed, failed) => `${n}${missed ? ` (${missed} sent again${failed ? `, ${failed} failed` : ""})` : ""}`;

/** @returns {[string, string][]} what is counted, and how it stands */
export function resultRows(s) {
  const back = s.drops.filter((d) => d.backAfterMs !== null).map((d) => d.backAfterMs);
  const away = s.drops.length - back.length;
  const drops = !s.drops.length ? "0" : `${s.drops.length} (${[
    back.length ? `back after ${back.length > 1 ? "up to " : ""}${seconds(Math.max(...back))}` : "",
    away ? `${away} not back` : "",
  ].filter(Boolean).join(", ")})`;
  return [
    ["Time connected", clockText(s.connectedMs)],
    ["Connection drops", drops],
    ["Module presses", String(s.presses)],
    ["Missed, then sent again", String(s.missed)],
    ["Never got through", String(s.failed)],
    ["Couldn't be checked", String(s.notChecked)],
    ["Usual delay", s.delays.length ? `${Math.round(median(s.delays))} ms` : "–"],
    ["Longest delay", s.delays.length ? `${Math.round(Math.max(...s.delays))} ms` : "–"],
    ["Patch changes", sent(s.patches, s.patchesMissed, s.patchesFailed)],
    ["Setting, effect and volume messages", sent(s.settings, s.settingsMissed, s.settingsFailed)],
  ];
}

/** For the saved log only. */
export const moreRows = (s) => [
  ["Confirmed by reading back", String(s.confirmed)],
  ["No short answer to a press", String(s.noAnswer)],
  ["Read again after a failed read", count(s.rereads, "time")],
  ["Changed on the pedal without a word", count(s.unannounced, "time")],
  ["Drops, ms until back", s.drops.map((d) => (d.backAfterMs === null ? "not back" : Math.round(d.backAfterMs))).join(", ") || "none"],
];

// The counts and the log, over closing the app or loading it again: whoever has a problem opens the
// app again first, and then saves the log. Kept on the device only, for an hour after the last time
// the app was open. The site's address, and so its storage, is shared with the developer's other
// apps: hence the long key, and a limit on the size.

const KEY = "live-pedal-control:carry";
const KEEP_MS = 60 * 60 * 1000; // after that it's another session
const MOST = 1_000_000; // characters of log; half an hour with all messages was 740 000 (2026-12-29)

/** The log made to fit: first the oldest raw messages go (DEBUG), then the oldest of the rest. */
export function trimLines(lines, most) {
  let over = lines.reduce((n, line) => n + line.length, 0) - most;
  if (over <= 0) return lines;
  const drop = new Set();
  for (const goes of [(line) => line.includes("] DEBUG "), () => true]) {
    for (let i = 0; i < lines.length && over > 0; i++) {
      if (drop.has(i) || !goes(lines[i])) continue;
      drop.add(i);
      over -= lines[i].length;
    }
  }
  return lines.filter((_, i) => !drop.has(i));
}

export class Carry {
  /** @param storage gives the browser's storage; asking for it may already fail */
  constructor({ storage, live, log, pretend = false, now = Date.now }) {
    Object.assign(this, { storage, live, log, now });
    this.key = pretend ? `${KEY}-pretend` : KEY; // trying it out never mixes with playing
    this.warned = false;
  }

  /** Keeps everything as it is now; less of the log if there's no room. */
  keep() {
    let why;
    for (const most of [MOST, MOST / 5, 0]) {
      try {
        const lines = trimLines(this.log.lines, most);
        this.storage().setItem(this.key, JSON.stringify({ at: this.now(), live: this.live.carry(), lines, left: this.log.lines.length - lines.length, lastError: this.log.lastError }));
        return true;
      } catch (e) {
        why = e;
      }
    }
    if (!this.warned) this.log.warn(`Counts and log can't be kept: ${why.message}`);
    this.warned = true;
    return false;
  }

  /** At the start: goes on from what was kept, if that isn't too old. */
  takeUp() {
    try {
      const kept = JSON.parse(this.storage().getItem(this.key) ?? "null");
      if (!kept) return false;
      const ms = this.now() - kept.at;
      if (ms >= KEEP_MS) { // it stays until then, in case this page too is closed at once
        this.storage().removeItem(this.key);
        return false;
      }
      this.live.takeUp(kept.live);
      if (kept.left) this.log.lines.push(`---- ${kept.left} older lines left out to save room ----`);
      this.log.lines.push(...kept.lines);
      this.log.lastError ??= kept.lastError ?? null;
      this.log.info(`---- Opened again ${new Date(this.now()).toISOString()}, ${Math.round(ms / 1000)} s after the lines above were kept; the clock starts from zero ----`);
      return true;
    } catch (e) {
      this.log.warn(`Nothing kept from before: ${e.message}`);
      return false;
    }
  }
}

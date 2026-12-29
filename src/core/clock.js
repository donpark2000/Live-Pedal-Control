// The app's only source of time, so the tests can use one that moves by fixed amounts.
export const realClock = Object.freeze({
  now: () => performance.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (t) => clearTimeout(t),
});
export const sleep = (clock, ms) => new Promise((r) => clock.setTimeout(r, ms));

/** `job`, or an error after `ms`. The job itself can't be stopped, only left. */
export function within(clock, ms, job) {
  let timer;
  const late = new Promise((_, reject) => { timer = clock.setTimeout(() => reject(new Error(`no answer within ${ms / 1000} s`)), ms); });
  return Promise.race([job, late]).finally(() => clock.clearTimeout(timer));
}

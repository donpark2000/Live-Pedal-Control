import { BleLink } from "../core/ble-link.js";
import { realClock as clock } from "../core/clock.js";
import { blockerOf, MODULES, nameOf } from "../core/gp50.js";
import { Live } from "../core/live.js";
import { Logger } from "../core/log.js";
import { moreRows, resultRows } from "./results.js";
import { VERSION } from "./version.js";

const $ = (id) => document.getElementById(id);
const log = new Logger();
log.debugEnabled = true; // it's a test page: keep everything

// ?pretend: no pedal needed. ?pretend=bad: 1 press in 10 is lost, and the link drops every minute.
const pretend = new URLSearchParams(location.search).get("pretend");
let bluetooth = navigator.bluetooth;
if (pretend !== null) {
  const { PretendPedal } = await import("../dev/pretend-pedal.js");
  const { patchBody } = await (await fetch("tests/fixtures/real.json")).json();
  const pedal = new PretendPedal({ body: patchBody.split(" ").map((h) => parseInt(h, 16)) });
  if (pretend === "bad") {
    pedal.loseCommand = (p) => p[0] === 0x11 && Math.random() < 0.1;
    setInterval(() => pedal.drop(), 60000);
  }
  bluetooth = pedal;
  window.pretendPedal = pedal;
}

const link = new BleLink({ bluetooth, log, clock });
const live = new Live({ link, log, clock });
let problem = ""; // from connecting

/** The pedal's own sign for a module that another one silences. */
function blockedSign(by) {
  const sign = $("blocked-sign").content.firstElementChild.cloneNode(true);
  sign.setAttribute("aria-label", `blocked by ${by}`);
  return sign;
}

const buttons = MODULES.map(({ name, bit }) => {
  const button = document.createElement("button");
  button.className = "module";
  button.append(name, document.createElement("span"));
  // On touching, not on letting go: that's a tenth of a second sooner.
  button.addEventListener("pointerdown", (e) => { if (e.button === 0) live.press(bit); });
  button.addEventListener("click", (e) => { if (e.detail === 0) live.press(bit); }); // from a keyboard
  $("modules").append(button);
  const label = button.lastChild;
  if (blockerOf(bit) !== null) button.append(blockedSign(nameOf(blockerOf(bit))));
  return { bit, button, label };
});

const STATES = { off: "Not connected", connecting: "Connecting…", reconnecting: "Connection lost. Reconnecting…" };

const STUCK = "Chrome is still holding an old, dead connection. To clear it: open the device's Settings, Apps, Chrome, Force stop. Then open this page again, put the pedal in pairing mode, and Connect. Your counts and log are kept.";
const ZOOMED = "The page is zoomed in, so its sides are cut off. Zoom out with two fingers.";
const zoomed = () => (window.visualViewport?.scale ?? 1) > 1.01;

function draw() {
  document.body.dataset.link = link.stuck ? "off" : link.state;
  const connected = link.state === "connected";
  const state = link.stuck ? "Not connected" : !connected ? STATES[link.state] : live.ready ? "Connected" : live.names ? "Reading the patch…" : "Reading names…";
  $("state").textContent = state + (pretend === null ? "" : " (pretend pedal)");
  $("patch").textContent = connected && live.slot !== null ? `${String(live.slot).padStart(2, "0")} ${live.name}`.trim() : "";
  $("connect").textContent = link.state === "off" ? "Connect" : connected ? "Disconnect" : "Stop";
  $("connect").classList.toggle("main", link.state === "off");
  $("note").textContent = link.stuck ? STUCK : (link.state === "off" ? problem : live.note) || (zoomed() ? ZOOMED : "");
  document.body.classList.toggle("zoomed", zoomed());
  for (const { bit, button, label } of buttons) {
    const m = live.module(bit);
    button.disabled = !m;
    button.classList.toggle("waiting", Boolean(m?.waiting));
    button.classList.toggle("blocked", Boolean(m?.blocked));
    button.setAttribute("aria-pressed", String(Boolean(m?.on)));
    label.textContent = m ? (m.on ? "On" : "Off") : "–";
  }
  drawCounts();
}

function drawCounts() {
  $("counts").replaceChildren(...resultRows(live.results()).map(([name, value]) => {
    const row = document.createElement("div");
    row.append(Object.assign(document.createElement("dt"), { textContent: name }), Object.assign(document.createElement("dd"), { textContent: value }));
    return row;
  }));
}

live.onChange = draw;
const screenText = () => `Screen: ${innerWidth} x ${innerHeight}, page ${document.documentElement.clientWidth} wide, zoom ${window.visualViewport?.scale.toFixed(2)}, density ${devicePixelRatio.toFixed(2)}`;
let wasZoomed = zoomed();
window.visualViewport?.addEventListener("resize", () => {
  if (zoomed() === wasZoomed) return;
  wasZoomed = zoomed();
  log.info(screenText());
  draw();
});
setInterval(() => { if (link.state === "connected") drawCounts(); }, 1000);

// Counts and log, over stopping Chrome. This site's address, and its storage, are shared with the
// developer's other apps: hence the long key, and only the end of the log.
const CARRY = "live-pedal-control:carry";
const CARRY_LINES = 5000;
const CARRY_MS = 60 * 60 * 1000; // after that it's another session
function keepForLater() {
  try {
    localStorage.setItem(CARRY, JSON.stringify({ at: Date.now(), live: live.carry(), lines: log.lines.slice(-CARRY_LINES) }));
  } catch (e) {
    log.warn(`Counts and log can't be kept: ${e.message}`);
  }
}
try {
  const carried = JSON.parse(localStorage.getItem(CARRY) ?? "null");
  localStorage.removeItem(CARRY);
  if (carried && Date.now() - carried.at < CARRY_MS) {
    live.takeUp(carried.live);
    log.lines.push(...carried.lines);
    log.info("---- The page was opened again; its clock starts from zero ----");
  }
} catch (e) {
  log.warn(`Nothing kept from before: ${e.message}`);
}

$("connect").onclick = async () => {
  if (link.state !== "off") {
    link.disconnect();
    return;
  }
  problem = "";
  try {
    await link.connect();
  } catch (e) {
    problem = e.message;
  }
  draw();
};

$("over").onclick = () => live.startOver();

$("save").onclick = () => {
  const now = new Date();
  const text = log.text([
    "Live Pedal Control, Bluetooth test", `Version: ${VERSION}${pretend === null ? "" : ", pretend pedal"}`, `Saved: ${now.toISOString()}`,
    `Browser: ${navigator.userAgent}`, screenText(), "",
    ...[...resultRows(live.results()), ...moreRows(live.results())].map(([name, value]) => `${name}: ${value}`),
  ]);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  a.download = `live-pedal-log_${now.toISOString().slice(0, 19).replace("T", "_").replaceAll(":", "")}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
};

// The screen stays on while the pedal is connected. The browser lets go of it whenever the page is hidden.
let awake = null;
async function keepAwake() {
  const want = link.state !== "off" && document.visibilityState === "visible";
  try {
    if (want && !awake) {
      awake = "asking";
      awake = await navigator.wakeLock.request("screen");
      awake.addEventListener("release", () => { awake = null; });
    } else if (!want && awake?.release) await awake.release();
  } catch (e) {
    awake = null;
    log.warn(`The screen may go to sleep: ${e.message}`);
  }
}
document.addEventListener("visibilitychange", () => {
  log.info(`The page is ${document.visibilityState}`);
  keepAwake();
});
const linkState = link.onState;
link.onState = (state) => {
  linkState(state);
  keepAwake();
  if (link.stuck) keepForLater();
};

addEventListener("error", (e) => log.error(`${e.message} (${e.filename}:${e.lineno})`));
addEventListener("unhandledrejection", (e) => log.error(`Unhandled: ${e.reason?.message ?? e.reason}`));

$("version").textContent = `Version: ${VERSION}.`;
log.info(`Started: ${VERSION}`);
log.info(screenText());
if (!bluetooth) problem = "This browser can't use Bluetooth. Use Chrome or Edge, on Android or a computer.";
$("connect").disabled = !bluetooth;
draw();
window.appStarted = true;

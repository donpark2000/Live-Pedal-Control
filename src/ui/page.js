import { BleLink } from "../core/ble-link.js";
import { realClock as clock } from "../core/clock.js";
import { MODULES } from "../core/gp50.js";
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

const buttons = MODULES.map(({ name, bit }) => {
  const button = document.createElement("button");
  button.className = "module";
  button.append(name, document.createElement("span"));
  // On touching, not on letting go: that's a tenth of a second sooner.
  button.addEventListener("pointerdown", (e) => { if (e.button === 0) live.press(bit); });
  button.addEventListener("click", (e) => { if (e.detail === 0) live.press(bit); }); // from a keyboard
  $("modules").append(button);
  return { bit, button, label: button.lastChild };
});

const STATES = { off: "Not connected", connecting: "Connecting…", reconnecting: "Connection lost. Reconnecting…" };

function draw() {
  document.body.dataset.link = link.state;
  const connected = link.state === "connected";
  $("state").textContent = (connected ? (live.ready ? `Connected · patch ${String(live.slot).padStart(2, "0")}` : "Reading the patch…") : STATES[link.state]) + (pretend === null ? "" : " (pretend pedal)");
  $("connect").textContent = link.state === "off" ? "Connect" : connected ? "Disconnect" : "Stop";
  $("connect").classList.toggle("main", link.state === "off");
  $("note").textContent = link.state === "off" ? problem : live.note;
  for (const { bit, button, label } of buttons) {
    const m = live.module(bit);
    button.disabled = !m;
    button.classList.toggle("waiting", Boolean(m?.waiting));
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
setInterval(() => { if (link.state === "connected") drawCounts(); }, 1000);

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
    `Browser: ${navigator.userAgent}`, `Screen: ${innerWidth} x ${innerHeight}`, "",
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
link.onState = (state) => { linkState(state); keepAwake(); };

addEventListener("error", (e) => log.error(`${e.message} (${e.filename}:${e.lineno})`));
addEventListener("unhandledrejection", (e) => log.error(`Unhandled: ${e.reason?.message ?? e.reason}`));

$("version").textContent = `Version: ${VERSION}.`;
log.info(`Started: ${VERSION}`);
if (!bluetooth) problem = "This browser can't use Bluetooth. Use Chrome or Edge, on Android or a computer.";
$("connect").disabled = !bluetooth;
draw();
window.appStarted = true;

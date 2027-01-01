import { BleLink } from "../core/ble-link.js";
import { realClock as clock } from "../core/clock.js";
import { blockerOf, MODULES, nameOf, VOLUME_MAX } from "../core/gp50.js";
import { Live } from "../core/live.js";
import { Logger } from "../core/log.js";
import { noBluetooth } from "./advice.js";
import { Chooser } from "./chooser.js";
import { saveText } from "./save.js";
import { startOffline } from "./offline.js";
import { Panel } from "./panel.js";
import { issueUrl, PROJECT } from "./report.js";
import { moreRows, resultRows } from "./results.js";
import { Selection } from "./selection.js";
import { Slider } from "./slider.js";
import { nameSize, Tens, twoDigits } from "./tens.js";
import { el, onTouch } from "./touch.js";
import { BUILD, RELEASE, VERSION } from "./version.js";

const $ = (id) => document.getElementById(id);
const log = new Logger();
log.debugEnabled = true; // still being tried out: keep everything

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

/** The modules' on/off buttons: large ones with the effect's name for editing, small ones under the ten patches. */
function moduleButton({ name, bit }, place, className) {
  const effect = className === "module" ? el("span") : null;
  const button = onTouch(el("button", { className }, el("b", { textContent: name }), ...(effect ? [effect] : [])), () => live.press(bit));
  if (blockerOf(bit) !== null) button.append(blockedSign(nameOf(blockerOf(bit))));
  place.append(button);
  return { bit, button, effect };
}
const buttons = [...MODULES.map((m) => moduleButton(m, $("modules"), "module")), ...MODULES.map((m) => moduleButton(m, $("quick"), "quick"))];

const tens = new Tens();
const patches = Array.from({ length: 10 }, (_, i) => {
  const number = el("small"), name = el("b");
  const button = onTouch(el("button", { className: "pat" }, number, name), () => live.goToPatch(tens.slots[i]));
  $("ten").append(button);
  return { button, number, name };
});
for (const [id, by] of [["earlier", -1], ["later", 1]]) onTouch($(id), () => { tens.turn(by); draw(); });
$("go").onclick = () => {
  if (fingers.has("setting")) return; // the slider would go from under it
  tens.toggle();
  draw();
};

// A finger on either slider: nothing long is read, and the settings shown don't change.
const fingers = new Set();
function hold(what, held) {
  if (held) fingers.add(what);
  else fingers.delete(what);
  selection.held = fingers.has("setting");
  live.hold(fingers.size > 0);
  draw();
}

const selection = new Selection();
const panel = new Panel({
  at: { panel: $("panel"), which: $("which"), effect: $("effect"), settings: $("settings"), before: $("before"), after: $("after") },
  live, selection, hold, redraw: () => draw(),
});
const chooser = new Chooser({
  at: { name: $("name"), shade: $("shade"), title: $("title"), said: $("said"), own: $("own"), done: $("done"), list: $("list") },
  live, selection, redraw: () => draw(),
});
const volume = new Slider({ name: "Volume", min: 0, max: VOLUME_MAX, step: 1, text: String, change: (v) => live.changeVolume(v), hold: (held) => hold("volume", held) });
$("volume").append(volume.element);
onTouch($("down"), () => live.stepPatch(-1));
onTouch($("up"), () => live.stepPatch(1));

const STATES = { off: "Not connected", connecting: "Connecting…", reconnecting: "Connection lost. Reconnecting…" };

const STUCK = "Chrome is still holding an old, dead connection. To clear it: open the device's Settings, Apps, Chrome, Force stop. Then open this page again, put the pedal in pairing mode, and Connect. Your counts and log are kept.";
const ZOOMED = "Zoomed in: zoom out with two fingers.";
const zoomed = () => (window.visualViewport?.scale ?? 1) > 1.01;

function stateText() {
  if (link.stuck) return "Not connected";
  if (link.state !== "connected") return STATES[link.state];
  if (live.ready) return "Connected";
  return live.wantSlot ? "Changing the patch…" : live.names ? "Reading the patch…" : "Reading names…";
}

/** The two lines at the top: where you are, and how it goes. */
function headline(known) {
  if (!known) return ["Live Pedal Control", stateText()];
  const patch = `${twoDigits(live.shownSlot)} ${live.name}`.trim();
  const { slots } = tens;
  return [tens.isOpen ? `Patches ${twoDigits(slots[0])}–${twoDigits(slots[9])}` : patch,
    !live.names || !live.patch ? stateText() : tens.isOpen ? `Playing: ${patch}` : live.ready ? "Editing this patch" : stateText()];
}

function drawPatches(known) {
  $("patches").hidden = !tens.isOpen;
  $("modules").inert = $("panel").inert = tens.isOpen; // behind the ten patches
  $("down").hidden = $("up").hidden = tens.isOpen;
  $("earlier").hidden = $("later").hidden = !tens.isOpen;
  $("earlier").disabled = $("later").disabled = $("go").disabled = !known || !live.patch;
  $("go").textContent = tens.isOpen ? "Edit patch" : "Back to patches";
  patches.forEach(({ button, number, name }, i) => {
    const slot = tens.slots[i];
    button.disabled = !known || !live.names;
    button.setAttribute("aria-pressed", String(known && slot === live.shownSlot));
    number.textContent = twoDigits(slot);
    name.textContent = live.names?.[slot] ?? "";
  });
}

/** The names on the ten buttons as large as the widest of all 100 allows, so every ten looks the same. */
let measured = null; // the names that were measured
function fitNames() {
  const { clientWidth: width, clientHeight: height } = patches[0].button;
  if (!live.names || !width) return; // not read yet, or not in view
  if (live.names !== measured) $("widest").textContent = live.names.map((name) => ` ${name} `).join("\n");
  measured = live.names;
  $("ten").style.setProperty("--name-size", `${nameSize({ width, height }, $("widest").getBoundingClientRect().width * 5)}px`);
}
new ResizeObserver(fitNames).observe($("ten"));

/** Makes the text as large as fits, up to what the style says. */
let fitted = "";
function fitPatch(text) {
  const p = $("patch");
  const key = `${text} ${p.clientWidth}`;
  if (key === fitted) return;
  p.textContent = text;
  p.style.fontSize = "";
  for (let size = 23; size >= 12 && p.scrollWidth > p.clientWidth; size--) p.style.fontSize = `${size}px`;
  fitted = `${text} ${p.clientWidth}`;
}

function draw() {
  const connected = link.state === "connected" && !link.stuck;
  const known = connected && live.shownSlot !== null;
  if (link.state === "off") tens.reset();
  tens.follow(known ? live.shownSlot : null);
  drawPatches(known);
  if (live.names !== measured) fitNames();
  const warning = (connected && live.note) || (zoomed() ? ZOOMED : "");
  const [title, how] = headline(known);
  $("state").textContent = warning || how + (pretend === null ? "" : " (pretend pedal)");
  $("state").classList.toggle("warn", Boolean(warning));
  fitPatch(title);
  document.body.classList.toggle("zoomed", zoomed());
  $("down").disabled = $("up").disabled = !known || !live.names;

  $("card").hidden = connected && live.patch !== null;
  $("connect").textContent = link.state === "off" ? "Connect" : "Stop";
  $("connect").classList.toggle("main", link.state === "off");
  $("how").hidden = link.state !== "off";
  $("hint").hidden = link.state !== "off" || link.stuck || !bluetooth;
  $("note").textContent = link.stuck ? STUCK : link.state === "off" ? problem : stateText();
  $("disconnect").disabled = link.state === "off";

  selection.update(live.shownSlot, live.ready ? MODULES.map(({ bit }) => ({ bit, ...live.module(bit) })) : null);
  for (const { bit, button, effect } of buttons) {
    const m = live.module(bit);
    button.disabled = !m;
    button.classList.toggle("shown", selection.bit === bit);
    if (!m) continue; // greyed as it was, while a patch is read
    button.classList.toggle("waiting", m.waiting);
    button.classList.toggle("blocked", m.blocked);
    button.setAttribute("aria-pressed", String(m.on));
    if (effect) effect.textContent = live.effect(bit).name;
  }
  volume.enable(live.ready);
  if (live.ready) volume.show(live.volume);
  panel.draw();
  chooser.draw();
  if (!$("menu").hidden) drawCounts();
}

function drawCounts() {
  $("counts").replaceChildren(...[["Connection", stateText()], ...resultRows(live.results())].map(([name, value]) => {
    const row = document.createElement("div");
    row.append(Object.assign(document.createElement("dt"), { textContent: name }), Object.assign(document.createElement("dd"), { textContent: value }));
    return row;
  }));
}

live.onChange = draw;
const screenText = () => `Screen: ${innerWidth} x ${innerHeight}, page ${document.documentElement.clientWidth} wide, zoom ${window.visualViewport?.scale.toFixed(2)}, density ${devicePixelRatio.toFixed(2)}`;
let wasZoomed = zoomed();
addEventListener("resize", draw);
window.visualViewport?.addEventListener("resize", () => {
  if (zoomed() === wasZoomed) return;
  wasZoomed = zoomed();
  log.info(screenText());
  draw();
});
setInterval(() => { if (!$("menu").hidden) drawCounts(); }, 1000);
$("more").onclick = () => { $("menu").hidden = false; draw(); };
$("shut").onclick = () => { $("menu").hidden = true; };
$("disconnect").onclick = () => { link.disconnect(); $("menu").hidden = true; draw(); };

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
    problem = bluetooth ? e.message : noBluetooth(navigator);
  }
  draw();
};

$("over").onclick = () => live.startOver();

async function saveLog(said) {
  const now = new Date();
  const text = log.text([
    "Live Pedal Control", `Version: ${VERSION}${pretend === null ? "" : ", pretend pedal"}`, `Saved: ${now.toISOString()}`,
    `Browser: ${navigator.userAgent}`, screenText(), `Opened as: ${offline()}`, "",
    ...[...resultRows(live.results()), ...moreRows(live.results())].map(([name, value]) => `${name}: ${value}`),
  ]);
  said.textContent = "";
  const { note, why } = await saveText(`live-pedal-log_${now.toISOString().slice(0, 19).replace("T", "_").replaceAll(":", "")}.txt`, text, { navigator, download });
  said.textContent = note;
  for (const line of why) log.warn(line);
}
$("save").onclick = () => saveLog($("saved"));
$("keep").onclick = () => saveLog($("kept"));

// Help: from Settings, and from the first screen. Closed, it's back where it was opened.
$("help").onclick = $("how").onclick = () => {
  $("report").href = issueUrl({ version: VERSION, browser: navigator.userAgent, lastError: log.lastError });
  $("helping").hidden = false;
};
$("helped").onclick = () => { $("helping").hidden = true; };
$("project").href = PROJECT;
$("release").textContent = RELEASE;

function download(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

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

$("version").textContent = `Version ${RELEASE}`;
log.info(`Started: ${VERSION}`);
log.info(screenText());
const offline = startOffline(log, BUILD);
if (!bluetooth) problem = noBluetooth(navigator);
$("connect").disabled = !bluetooth;
draw();
window.appStarted = true;

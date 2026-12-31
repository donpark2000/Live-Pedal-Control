// What to do when the browser has no Bluetooth for web pages: it depends on where you are.

import { isApple } from "./save.js";

export function noBluetooth(navigator) {
  const { userAgent = "" } = navigator;
  if (isApple(navigator)) return "This browser can't use Bluetooth: on an iPhone or iPad, none of the usual ones can. Open this page in the Bluefy app instead.";
  if (/Linux/.test(userAgent) && !/Android/.test(userAgent) && /Chrome\//.test(userAgent)) {
    return "On Linux, this browser has Bluetooth for web pages switched off. To try it, turn on “Experimental Web Platform features” in chrome://flags, and restart the browser. This app hasn't been tested on Linux.";
  }
  return "This browser can't use Bluetooth. Use Chrome or Edge, on Android or a Windows computer.";
}

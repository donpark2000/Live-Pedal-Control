// What to say when the browser has no Bluetooth for web pages: what has been tested to work, as
// an example, and not as the only way (developer, 2026-12-31).

const TESTED = "This browser doesn't offer Bluetooth to web pages. Tested to work: Chrome on Android, Edge on a Windows PC, and the Bluefy browser on an iPhone. Others may work too.";
const LINUX = " On Linux, which hasn't been tested, Chrome may need “Experimental Web Platform features” turned on in chrome://flags.";

export function noBluetooth({ userAgent = "" }) {
  return TESTED + (/Linux/.test(userAgent) && !/Android/.test(userAgent) ? LINUX : "");
}

// The link to GitHub's form for a new issue, filled in with what the app knows. The user writes the
// rest, adds the saved log and sends it: the app sends nothing. As in the IR & NAM Manager, made smaller.

export const PROJECT = "https://github.com/donpark2000/Live-Pedal-Control";

export function issueUrl({ version, browser, lastError }) {
  const body = [
    "### What I was doing", "", "", "### What happened", "", "", "### Pedal and firmware", "(for example: GP-50, firmware 1.1.0)", "",
    "### Log", "Add the log file you saved here. It holds the names of your patches, SnapTones and IRs, and this issue is public.", "",
    "### Filled in by the app", `- Version: ${version}`, `- Browser: ${browser}`, `- Last error: ${lastError?.split("\n")[0].trim().slice(0, 500) || "none"}`, "",
  ].join("\n");
  return `${PROJECT}/issues/new?title=${encodeURIComponent("Problem: ")}&body=${encodeURIComponent(body)}`;
}

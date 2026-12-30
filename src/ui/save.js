// Gets a text out of the page: as a download, or on an iPhone or iPad with the share sheet, as the
// browser apps there with Bluetooth can ignore a download without a word. Copies it if that fails too.

/** An iPad says it's a Mac, but no Mac has a touch screen. */
export const isApple = ({ userAgent = "", maxTouchPoints = 0 }) => /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);

/**
 * @param download (name, text) => starts an ordinary download
 * @returns {Promise<{note: string, why: string[]}>} what to tell the user, and for the log what didn't work
 */
export async function saveText(name, text, { navigator, download }) {
  const why = [];
  if (!isApple(navigator)) {
    download(name, text);
    return { note: "", why };
  }
  const file = new File([text], name, { type: "text/plain" });
  for (const data of [{ files: [file] }, { title: name, text }]) {
    try {
      if (!navigator.share || (data.files && !navigator.canShare?.(data))) throw new Error("not offered by this browser");
      await navigator.share(data);
      return { note: "", why };
    } catch (e) {
      if (e.name === "AbortError") return { note: "", why }; // closed by the user
      why.push(`Sharing the log as ${data.files ? "a file" : "text"}: ${e.message}`);
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return { note: "The log is copied. Paste it into a note, or a message to yourself.", why };
  } catch (e) {
    why.push(`Copying the log: ${e.message}`);
    return { note: "This browser can't save, share or copy the log.", why };
  }
}

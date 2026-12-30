import assert from "node:assert/strict";
import { test } from "node:test";
import { isApple, saveText } from "../src/ui/save.js";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15";
/** A browser that notes what was done with the text. */
function browser({ userAgent = IPHONE, maxTouchPoints = 5, files = "yes", texts = "yes", copy = "yes" } = {}) {
  const did = [];
  const act = (how, answer, value) => {
    if (answer !== "yes") throw Object.assign(new Error(answer), { name: answer });
    did.push([how, value]);
  };
  const navigator = {
    userAgent, maxTouchPoints,
    canShare: (d) => !d.files || files !== "no",
    share: async (d) => (d.files ? act("file", files, `${d.files[0].name}: ${await d.files[0].text()}`) : act("text", texts, d.text)),
    clipboard: { writeText: async (t) => act("copy", copy, t) },
  };
  return { did, navigator, download: (name, text) => did.push(["download", `${name}: ${text}`]) };
}
const save = async (b) => ({ ...(await saveText("log.txt", "the log", b)), did: b.did });

test("the log is a download, except on an iPhone or iPad, where it's shared", async () => {
  for (const userAgent of ["Mozilla/5.0 (Linux; Android 15) Chrome/160.0", "Mozilla/5.0 (Windows NT 10.0) Edg/160.0"]) {
    assert.deepEqual(await save(browser({ userAgent })), { note: "", why: [], did: [["download", "log.txt: the log"]] });
  }
  assert.deepEqual(await save(browser()), { note: "", why: [], did: [["file", "log.txt: the log"]] });
  assert.ok(isApple({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X)", maxTouchPoints: 5 }), "an iPad");
  assert.ok(!isApple({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X)", maxTouchPoints: 0 }), "a Mac");
});

test("no share sheet for files: as text, then copied, and the user is told; closing it is no failure", async () => {
  assert.deepEqual((await save(browser({ files: "no" }))).did, [["text", "the log"]]);
  assert.deepEqual((await save(browser({ files: "NotAllowedError" }))).did, [["text", "the log"]]);
  assert.deepEqual(await save(browser({ files: "AbortError" })), { note: "", why: [], did: [] });
  const copied = await save(browser({ files: "no", texts: "broken" }));
  assert.deepEqual(copied.did, [["copy", "the log"]]);
  assert.match(copied.note, /copied/);
  assert.equal(copied.why.length, 2);
  const bare = browser();
  bare.navigator = { userAgent: IPHONE, maxTouchPoints: 5 }; // nothing at all
  const none = await save(bare);
  assert.match(none.note, /can't/);
  assert.equal(none.why.length, 3);
});

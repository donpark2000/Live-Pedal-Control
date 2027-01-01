# Live Pedal Control: handoff

Written 2026-12-21 from a conversation in the Valeton Pedal Editor
project, so this idea can be picked up later. **Since 2026-12-29 the
live-control screen is built, and it works on the pedal.** To begin, open a session in this folder and ask Claude to read this
file.

**Updated 2026-12-29** with a Bluetooth trial on the GP-50 and an existing app
that may already do most of this: see "Status". The Pedal Editor is now the IR & NAM Manager
(`..\GP-200-GP-50-IR-NAM-Manager`).

## Start here (2027-01-01)

- **Published: version 1.0.0** (d98fc8a), by the developer's OK (2027-01-01). Only the version number and the README's status
  line changed from 0.10.3. The live page was checked to serve it.
- **Both checks of 0.10.3 passed (2027-01-01):** the log and counts survive closing the app in Bluefy, and a 43-minute log
  shows no drop and nothing missed; see "The log of 0.10.3" below.
- **Nothing is waiting on the developer** for 1.0.0.
- **Not decided:** GP-5 support, with jadebeer testing. It's a small change; see "The GP-5" below. Claude's proposals: 1.0.0 first (done); a test
  version behind `?gp5`, mentioned nowhere until it passes; a first step that only reads. The developer asked for a message to jadebeer (2026-12-28 ask still unanswered);
  Claude drafted it 2027-01-01, asking whether they're willing and which phone or tablet they have.
  **The developer sent it (said 2027-01-01). No more GP-5 work unless jadebeer gets back.**
- **Done for now (developer, 2027-01-01):** no more work until they find a bug or want to change a feature. They will post
  the app in the GP-50 user group on Facebook.
- **GitHub release 1.0.0 made, and the repo's About box updated** (description and link to the app), by the developer's OK
  (2027-01-01). Tag `v1.0.0` is on d98fc8a. A release isn't made by publishing the page; it's a separate step.

## Status since 2026-12-29

- **The existing app connects** to the GP-50 by Bluetooth and seemed to follow a few
  changes made on the pedal (developer). The timed test below was not run.
- **Decided (developer, 2026-12-29):** that kind of stress testing is done with our own
  app. The agreed pass criteria below are kept for it.
- **Built (2026-12-29): a bare Bluetooth test page.** It connects, shows the current
  patch's modules, turns them on and off, checks each press, and counts how it goes.
- **First try on the pedal (developer, 2026-12-29, Samsung tablet): it works and is
  fast,** and follows changes made on the pedal. Not good: recovering from a drop, the
  sides cut off in landscape, and no patch name. All three changed the same day.
- **Second try (developer, 2026-12-29, version a2e3365): worse.** The sides were cut off in
  portrait too, and it would not connect. Both changed. See
  "What the second try showed".
- **Third try (developer, 2026-12-29, version 5eb6369): steps 1-5 all passed.** The size is
  right in both orientations, it connects, patch names show, and it reconnected by itself
  both after going out of range and after the pedal was turned off and on (then put in
  pairing mode). No log was taken. Step 6 (tablet Bluetooth off and on) not run.
- **Published by the developer's OK (2026-12-29)** at
  <https://donpark2000.github.io/Live-Pedal-Control/>, because the tablet needs a web
  address. Tablet and phone come first; Bluetooth on the Windows PC isn't pursued.
- **N->S blocks AMP and CAB (developer, 2026-12-29).** While N->S is on, the pedal puts a red
  circle with a cross over AMP and CAB. They still show on or off and can be switched, but
  it only affects the sound once N->S is off. The page now does the same, and says "N->S"
  as the pedal does (it said "NS"). Published 2026-12-29 (893d4ce), and the signs match the
  pedal, switched from either side (developer, 2026-12-29).
- **The half hour (step 7): passed all three criteria** (developer, 2026-12-29, version
  893d4ce, Samsung tablet). See "What the half hour showed".
- **The live-control screen is built (2026-12-29),** as agreed ("The live-control screen",
  below), and tried on the pretend pedal only. Settings, volume and patch changes had
  never been sent to our pedal by then: published messages only, each to be tried by itself first.
- **Published by the developer's OK (2026-12-29),** version ac8fd05.
- **Installable (asked for by the developer, 2026-12-29):** published by the developer's OK,
  version 7881c2f. See "The installed app".
- **The live-control screen's first test on the pedal (developer, 2026-12-29): everything tried
  worked well,** and it "seems quite intuitive and usable". So settings, volume and patch
  changes now work on our GP-50. The 15 minutes of playing isn't done, and there's no
  log yet, so how fast a slider sends, and whether anything was missed, isn't known.
- **On an iPhone it works in the Bluefy app: "works great" (developer, 2026-12-30),** but
  Bluefy shows no way to install it. Not in the usual browsers: Safari and Edge there have no
  Bluetooth for web pages. All the usual iPhone browsers use Apple's engine, which leaves it out
  ([WebKit bug 101034](https://bugs.webkit.org/show_bug.cgi?id=101034), "won't fix"). [Bluefy](https://apps.apple.com/app/id1492822055)
  is a browser app that adds it; [WebBLE](https://apps.apple.com/de/app/ioswebble/id6761301368), a Safari
  extension (iOS 26 or later), says it does too, not tried. With Wi-Fi off it works
  fine there (developer, 2026-12-30; whether mobile data was off too wasn't said), so it's a good
  backup. The connection held and the screen didn't lock in the first
  25 minutes (developer, 2026-12-30). **Save log did nothing there** (developer, 2026-12-30): the
  page offered a download, which such apps can ignore. It now opens the share sheet on an iPhone or iPad,
  or copies the log if that fails (`src/ui/save.js`). Not tried in Bluefy yet.
- **It connects from Edge on the Windows PC too,** on the first try in 1.4 s (log of 2026-12-30).
- **Linux: not tested, and we don't claim it** (developer, 2026-12-31). In Chrome in a VMware machine the page
  got no Bluetooth from the browser at all, which fits Chrome's own setting being off (Google's docs:
  "Experimental Web Platform features"); it says nothing about the VM's adapter or a real computer. More
  testing is too much hassle. The message then told a Chrome user to use Chrome, and would tell
  an iPhone user the same; it now depends on where you are (`src/ui/advice.js`).
  Published by the developer's OK (2026-12-31), version 8f6a152, and seen in Safari on the iPhone.
  Then made less prescriptive (developer, 2026-12-31): it names what was tested to work (Chrome on
  Android, Edge on Windows, Bluefy on an iPhone, as our logs and notes show) and says others may
  work too. Published by the developer's OK (2026-12-31), version 98d5677.
- **Choosing an effect is built (2026-12-30; developer: "Build it"),** as a popup, and tried on the
  pretend pedal only. Published by the
  developer's OK (2026-12-30), version d2acfaf, with the Save log fix for the iPhone.
  **Its message (`11 47`) works on our pedal:** "Changing the DST effect worked" (developer,
  2026-12-30). The rest of the test isn't done. The list as a floating window: published by the
  developer's OK (2026-12-31), version c2259d9.
  See "Later versions".
- **"It works" (developer, 2026-12-31),** of the test in `REVIEW.md` (since deleted; in git history); which steps wasn't said, and no log
  has come yet. The pedal's values change while sliding, "that is good"; they like − and + at the ends
  of the settings' slider. Two changes came from it, tried on the pretend pedal at 320 to 1180 px wide and
  published by the developer's OK (2026-12-31), version cf445e8: the way back
  is called "Restore patch's original effect" (their words; it was "Back to the patch's own"), and its
  button grows with its words. **"It all works and looks good", upright and sideways (developer, 2026-12-31).** Before, on their phone, held upright, the effect's name was
  half out of the button: probably the small line took two lines there (on the PC it just fits on one).
  Still open: the log of a longer time playing, for the counts.
- **The three lines are now a gear, and ✕ while its panel is open (2026-12-31):** three lines usually mean a
  menu, and ours isn't one (developer). A gear was their idea, over Claude's "Info", as it covers
  Disconnect too. The Close button is gone: ✕ is in the gear's place. Tried on the pretend pedal.
  Published by the developer's OK (2026-12-31), version eb4809f.
  Then the patch arrows and Volume still showed above it: no use there, and confusing (developer,
  2026-12-31). So the gear now opens a page of its own, headed "Settings", with ✕ at the right; its first
  line says whether the pedal is connected, as the header that said so is covered. Published in 0.9.0.
- **Version 0.9.0 is published by the developer's OK (2026-12-31, c6f24b9): Help, version numbers and the Settings
  page,** after the developer had reviewed the Help text. Help is one short page, from Settings and from the first screen: connecting, playing, visual indicators,
  reporting a problem, about. Reviewed by the developer (2026-12-31): likes it; asked for the pedal's own save, the
  title "Visual indicators", a clearer line about the orange message, and no dashed edges (never noticed).
  **Saving on the pedal keeps the app's changes** (tried by the developer, 2026-12-31). Reporting is two buttons, Save log and Open GitHub's form (filled in by
  `src/ui/report.js`): not one as in the Managers, as on an iPhone the share sheet comes in between.
  Not tried: GitHub's form from Bluefy or the installed app.
  The version (`src/ui/version.js`) is raised by hand with each publish, as in the Managers: Settings and Help
  show "0.9.0", the log also the commit. Claude's proposal: 1.0.0 once the log of the playing test is read.
- **The pedal's pairing mode** (GP-50 manual): hold EXIT/BT; the sign on its screen blinks while searching,
  and stays on when connected.
- **The ten-patch screen is built (developer: "build it", 2026-12-31), version 0.10.0.**
  Published 2026-12-31 (d8de36f); tested on the pedal 2027-01-01, see below.
  The app should be less about tweaking and more about choosing the right patch while playing, and stay simple. On a
  microphone stand it makes the GP-50 "a viable gigging tool vs a home recording tool" (developer). Mockup, tried and
  liked first: `mockups/patches.html` (the
  app's own code with the pretend pedal, and the new screen over it, with a list of things to try).
  - The developer's: ten patches at a time, each a button with its name; back and forth by ten; the list stays
    open after choosing; the patch volume in reach. A patch always starts as saved, volume too. No ranges of
    their own making: fixed tens. On the GP-200 they keep patches together by theme, and use the two CTRL
    switches for a passing change, such as MOD or DST on or off.
  - Claude's proposals, seen in the mockup: two screens, the ten patches and today's screen for one patch, with one
    button in one place between them: white, "Edit patch" and "Back to patches" (first "Sound" and "Patches",
    which the developer found unclear, 2026-12-31: they couldn't find the way back; now "much better"); small module switches under the ten; « » for tens, as ◀ ▶ change the patch;
    touching the present patch again to start it afresh (our pedal doesn't reload it then, see below, so
    Help doesn't mention it; the screen still shows what the pedal has); names
    for the tens later, after playing with it, kept on the device; no "last patch" button.
  - In the code: `src/ui/tens.js` (which ten, which screen), `goToPatch` in `live.js`, the rest in `page.js`. For the present
    patch again, only the pedal's answer shows that the message arrived, so without one it's sent up to 3 times.
  - **AMP and CAB under N->S (developer, 2026-12-31):** the sign goes on top and the on/off colour stays as it
    always is, the same on both screens.
  - **Found while checking sizes:** on a small phone held sideways (667 x 375) the editing screen's module buttons had no height at
    all, also in 0.9.0. Such a phone now gets the wide layout. Checked from 320 x 568 to 1280 x 800.
- **"Build it" includes publishing (developer, 2026-12-31):** a build they can't open on their Bluetooth devices is of no use to
  them. So once it's built and its tests pass, Claude publishes it without asking again. Other changes still need their OK.
- **The test of 0.10.0 on the pedal (developer, 2027-01-01): all passed but two steps.** The ten patches work (choosing,
  looking at other tens, starting as saved after another patch, following the pedal, reading and touching on the
  stand), and so do choosing an effect, its loss at a patch change, the long lists, following an
  effect chosen on the pedal, the 15 minutes of playing, and Save log on their phone. The log hasn't come yet.
  - **Touching the blue patch again doesn't start it afresh:** the changed volume stays (modules weren't mentioned).
    So our pedal seems to ignore the number of the patch it's on. The pretend pedal still reloads by default
    (`reloads`), unlike ours. No other way is needed, see the next point.
  - **"Restore patch's original effect" is there on their phone,** in the window with the list of effects; they had looked for it
    on the editing page first. **It stays in that window only (developer, 2027-01-01).** On the editing page it would
    seem to restore all modules. Nor does that page need a button for the whole patch: on the pedal you go to another patch and
    back, as long as you don't save, and the app works the same way. (Built there, commit 85f37a5,
    and taken out the same day; never published.)
- **Help explains both (the developer's idea, 2027-01-01), version 0.10.1:** "Choosing another effect", with what Restore does,
  and "Undoing or keeping your changes": to another patch and back undoes everything, the pedal's SAVE keeps
  it. Only Help changed. Published by the developer's OK (2027-01-01, 9fe58ff).
- **Larger patch names and brighter edges on the ten patches, version 0.10.2 (the developer's wish after using their phone,
  2027-01-01).** The buttons' size and spacing are good; the names could fill the width, and the edges of the patches not playing
  were too dull. Names are at most 10 characters (theirs; all 100 in the log of 2026-12-29 agree). Now the widest of the
  100 names fills its button, with a space at each end, and all have that same size (`nameSize` in `tens.js`, `fitNames` in
  `page.js`): 27.5 px on a phone 390 wide (was 19), always on one line. The widest names of their pedal fit from
  320 x 568 to 1280 x 800 (pretend pedal). Published by the developer's OK (2027-01-01, b560112).
- **"It all works" (developer, 2027-01-01, version 0.10.2 on their iPhone):** the restore button, and the larger names and edges. The app
  has been open and used for much longer than 15 minutes, by their account, and they reported no problem.
  - **The log they saved doesn't show that session** (`Downloads\live-pedal-log_2027-01-01_203305.txt`): it starts when the app was opened
    afresh, and ends 11 s later. Each opening started a new log and new counts; they were kept only when
    Chrome held a dead connection. So missed messages, drops, and the slider's
    speed in real playing are still not measured for settings, effects and patch changes.
  - **What it does show:** on the iPhone, in Bluefy, connected on the first try in 0.4 s; names, SnapTones and IRs read in 4.0 s,
    the patch in 0.6 s; nothing lost or read again.
- **The log and the counts outlive closing the app, version 0.10.3 (developer: "Build and publish it", 2027-01-01).** They're kept in the
  browser's storage for an hour after the app was last open: when it's hidden or closed, and once a minute while connected, as a
  phone may end a page without a word (`src/ui/carry.js`). If the log is too long, the oldest raw messages go first;
  the counts are always whole. The pretend pedal's are kept apart. Tried with real reloads in Claude's browser, and since in Bluefy (next point). Published 2027-01-01 (a7e1af9).
- **The log of 0.10.3 (2027-01-01, `Downloads\live-pedal-log_2027-01-01_214445.txt`; iPhone, Bluefy).** 42:53 connected over three
  openings of the app, most in the last one (29 minutes). The developer's check 1 passed: counts kept across closing.
  - **Drops 0.** 18 module presses, none missed or sent again; 17 confirmed by reading back, 1 not checked (the page
    didn't get to read it). 55 patch changes and 8 effect and volume messages: all 81 messages that change something were answered.
  - **Delays:** a press answered in 136 ms as a rule, 796 ms at most (a quick run of presses). A patch change's name is known
    416 ms after sending (682 at most, 27 timed in the log); the patch is then read in about 600 ms (807 at most) before its
    modules can be touched. Six N->S effect choices: 62 to 120 ms.
  - **Reading failed 3 times, each while the page was hidden** (one for over two minutes); it read again once visible.
  - **The pedal doesn't repeat our changes back.** It sends only `12 45 01` at a first change and `12 45 00` before
    leaving that patch; probably its "patch changed" mark (inferred from when it comes, not tested).
  - **Not measured:** how fast a settings slider sends; none was used. Only two volume steps, 120 ms apart. The developer
    saw the pedal's values follow a slider on 2026-12-31.
- **1.0.0 published (2027-01-01, d98fc8a).**
- **In use (developer, 2027-01-01):** "much easier to use than just using pedal controls alone", also on the phone's smaller
  screen. The pedal's screen is small and crowded, and the patch-name buttons on the phone are bigger than the names on the
  pedal, which shows one at a time.
- **Claude's choices while building, all accepted (developer, 2027-01-01; was `REVIEW.md`).** Alternatives in brackets,
  if one comes up again:
  1. Tempo Sync can't be changed from the page: how a note length is converted isn't known. (Record what Valeton Suite sends.)
  2. A slider sends its newest position, about 5 a second, waiting for each answer. (Don't wait.)
  3. Settings are checked after letting go; 3 tries, then the pedal's number and an orange line.
  4. Changing patch doesn't ask about unsaved changes. (Mark a changed patch.)
  5. Quick presses of ▶ add up, patches go round 99 to 00, modules are grey until the patch is read. (Stop at the ends.)
  6. The settings shown don't change under a finger, nor on letting go. (Switch then.)
  7. Volume is a slider only, moving by how far the finger moves. (Add − and +.)
  8. Counts, Save log and Disconnect are behind ⚙, on the Settings page.
  9. When the connection drops, a message covers the module buttons and unsent changes are dropped. (Grey buttons.)
  10. Effects have the Patch Manager's names; own SnapTones and IRs the pedal's, read once per Connect. (Read again button.)
  11. Choosing an effect resets that module's settings; "Restore patch's original effect" undoes it. (Remember every tried one.)
  12. An effect that had Sync on comes back without it, with an orange note. (Goes with 1.)
  13. While the effect list is open, nothing else can be touched; ✕ closes it. (Touching outside closes it.)
  14. Notes appear over the bottom of the list, so it doesn't move. (In the title row.)

**The Bluetooth test (done). Checks: whether Bluetooth, with our own code, is dependable
enough to play with.** Pass criteria (developer, 2026-12-29): in 30 minutes, no dropped connection, at
most 1 missed press in 50, and no delay that bothers you.
1. **Checks: does it connect?** Force stop Valeton Suite, put the GP-50 in pairing mode,
   open the page in Chrome, press **Connect**, choose **GP-50 BLE**.
2. **Checks: does a press work?** Press a module: does the sound change, and does the
   button's dashed edge turn solid within about 2 seconds?
3. **Checks: does it follow the pedal?** Switch a module, then a patch, on the pedal.
4. **Checks: a drop from distance.** Leave the pedal alone and carry the tablet away until
   "Connection lost" shows, then come back. Does it reconnect by itself?
5. **Checks: a drop from the pedal.** Turn the pedal off and on, then put it in pairing
   mode. Does it reconnect by itself?
6. **Checks: getting out of a dead connection.** Only if the rest is fine: turn the tablet's
   Bluetooth off and on. The page should say within about 15 s that Chrome holds a dead
   connection. Force stop Chrome, open the page again, use pairing mode, Connect.
7. Press **Save log** and send the log. If 1-5 are fine: **Start counts over**, and play
   for 30 minutes.

**What the half hour showed** (log of 2026-12-29 20:45 UTC, 31:56 connected; the developer's
`OneDrive\Test` folder):
- **Drops: 0. Missed presses: 0 of 115**, all confirmed by reading back. Usual delay 186 ms,
  longest 557 ms (9 in 10 under 0.4 s); none bothered the developer.
- **What it covers:** the presses were in the first 17 minutes, many of them fast (63 less than
  0.5 s apart), with changes on the pedal in between. After that only the connection was
  watched, and it held. One tablet, one room; not a stage.
- **Left connected afterwards:** 85 minutes after the start, over an hour of it untouched, the
  pedal and tablet still updated each other (developer, 2026-12-29). The page's own
  count still said 0 drops, so it was one unbroken connection.
- **Live changes are gone after a patch change.** Patch 3 was left with N->S and DLY switched
  on, and came back 2 s later without them. So the pedal saved nothing.
- **Lost pieces:** 3 in 159 patch reads, each put right by reading again.
- **One patch change came without its announcement;** the page noticed it 0.1 s after the
  pedal's `12 45 00`, by its regular look at the patch number.
- **The pedal also announces** a knob turned on it (`12 48`: module, knob, then the value as a
  32-bit float) and a changed module order (`12 44`). The page now follows the knob; it
  ignores the order, and keeps its buttons in the standard one.
- **`12 45 00` comes with a patch change, `12 45 01` a few seconds later** or when a
  module is switched on the pedal. Most likely whether the patch has unsaved changes: our
  older notes call it the "edited flag", and it fits this log; not proven. The page
  uses `00` only as a hint to look at the patch number.

**What the first log showed** (8 minutes, 35 presses; Chrome 159 on Android):
- **Presses:** all 35 answered with `14 08 00`, and all 35 confirmed by reading back. Usual
  delay 171 ms, waiting included. Five took 0.5-1.5 s: the three longest waited
  behind a patch read that had lost a piece. Changed: presses now go ahead of a repeated
  read, and a lost piece is noticed sooner.
- **Lost pieces:** 4 of about 290 (6 to a patch), so a read must always be checked.
- **Reading:** a patch 0.55-0.88 s, the patch number about 0.2 s.
- **The pedal announces** a module (`12 49`) and a patch (`12 43`) changed on it. It also
  sent `12 45 01` and `12 45 00` now and then (see "What the half hour showed").
- **The drop** was made by turning the tablet's Bluetooth off and on (Claude's test step).
  Chrome never reported the loss, and gave back the dead connection in 15 ms, even after
  Disconnect and choosing the pedal again; only sending failed. Our page believed it, 236
  times. In Chromium's source, a device stays "connected" until Android reports the
  loss, and turning Bluetooth off doesn't reset that. A page can't clear it. Changed:
  "Connected" now needs an answer from the pedal. Ordinary drops (distance, pedal
  off) recovered by themselves in the third try.
- **Landscape:** see the next part.

**What the second try showed** (no log; the developer's description):
- **Connecting** failed with "GATT operation failed for unknown reason", though Chrome's list
  showed the pedal. Most likely the dead connection of the first try had outlived loading the
  page again: in Chromium's source, a new page has to switch listening on afresh, which
  fails on a dead connection, while the first page's was still on. The page only looked for
  dead connections at the first message, so it gave the wrong advice. Changed: a connection
  that opens within 100 ms (a real one took 1157 ms, dead ones about 14) and then fails counts as
  dead, and the page says to force stop Chrome. It connected in the third try; the message itself
  hasn't been seen on the tablet.
- **Cut-off sides:** most likely the page was zoomed by two fingers, which Chrome's zoom
  setting (100%) doesn't show. Tried on the PC in Edge as a mobile at 961 x 529: zoomed 1.5
  times, 641 of 961 px show, and the zoom stays when the page is loaded again, new version or
  not. Version a2e3365 also blocked sideways scrolling and zooming out. Changed: the page
  can't be zoomed, and opens at normal size even if it was. If a device zooms it anyway, the
  page says so and leaves the fingers free. The size was right in the third try.

**How it works.** `npm test` runs everything; `npm run serve`, then
<http://localhost:8020/?pretend> tries it without a pedal (`?pretend=bad` loses presses
and drops the link). Publishing: `gh workflow run Site`, after the developer's OK.
- `src/core/gp50.js`: the messages. Only five reads and the five live changes (module,
  setting, effect, patch volume, patch) can be sent, and only an effect that belongs to the module; there is no save message in the code.
- `src/core/effects.js`: effects' names, settings and ranges, from `effect-list.js`, which
  `node tools/make-effect-list.js` makes from the Patch Manager's `effect-map.json`. A test
  fails when it's out of date.
- `src/core/ble-link.js`: the Bluetooth connection, which mends itself.
- `src/core/live.js`: changes, checking, repeating, counting. Of a slider only the newest value
  is sent, one message at a time. It's checked by reading the patch 1.2 s after the last
  change, and not while a finger is on a slider; up to 3 tries, then the page goes back to what
  the pedal has. A change made on the pedal wins. Nothing unsent outlives a patch change or a drop.
- **AMP and CAB under N->S:** worked out by the page (`blockerOf` in `gp50.js`) from the
  modules' on/off bits, as the pedal keeps AMP's and CAB's own.
- `src/dev/pretend-pedal.js`: the pretend pedal. `src/ui/`: the page; `selection.js` has which
  module's settings show, `panel.js` the settings section, `slider.js` the slider, `chooser.js` the
  popup with the effects.
- **Patch, SnapTone and IR names** are read once per Connect (4.0 s on the iPhone, log of 2027-01-01, before the buttons
  work), so one changed on the pedal shows after Disconnect and Connect.
- **Tempo sync** can't be changed from the page, nor a time or rate while it's synced: the
  number is then a note length, and how the pedal converts it isn't known.
- **A limit:** if the pedal changes patch without saying so, right after a lost press, and
  the module is already as wanted in the new patch, the press is counted as done.

**The installed app** (2026-12-29; after the IR & NAM Manager's):
- **In Chrome:** the ⋮ menu, "Add to Home screen" or "Install app". It then opens full screen,
  without the address bar or the tablet's status bar (`display: fullscreen`, Claude's choice).
- **It opens without internet** (`sw.js`): the published site keeps a copy of itself in the browser.
- **Updates:** opening it asks the site for the newest page, and uses the stored one if there's no
  answer in 1.5 s. A page that is open never changes.
- **Icons:** `node tools/make-icons.js` draws them; a test fails when they're out of date.
- **Checked in Edge on the PC** (no window, a new profile, two trial versions): Edge finds nothing
  that prevents installing; it opened with the server gone, and showed the new version after an
  update. Not yet installed on the tablet.
- **Found by that check:** the browser kept its own copy of the page for 10 minutes, as GitHub Pages
  allows, so the old page would show after an update, with its files perhaps gone. The
  worker now asks for the page with `no-cache`. The IR & NAM Manager and the Patch Manager have the
  code this came from, so probably the same fault; not checked there.
- **Claude's Browser pane can't register a service worker** ("unknown error"), so this needs a
  real browser to check.

**How robust is the existing app's Bluetooth code?** (read, not tested) Reasonable for an
editor, not enough for playing live:

| | Existing app | Our `ble-midi.js` and reader |
|---|---|---|
| One message at a time | yes | yes |
| Notices a lost connection | yes, then the user reconnects | yes, then the read stops |
| Tries again if connecting fails | no | yes, 3 tries |
| Reads | current patch: length checked, one retry; names: no check | a lost piece is noticed and read again |
| Live change (module, knob) | no check, no retry; any reply counts, and so does none | read back, up to 3 tries (`live.js`) |
| Failed send | only in the browser's console | stops, with a message |
| Patch change | checks the pedal's patch number; no retry | checks the patch number, up to 3 tries |
| Save | read back and compared | never sent |

- **It can miss changes made on the pedal** while it's waiting for a reply, because it
  takes them for the reply. Any change made on the pedal within 0.6 s of a command
  is also ignored. It never re-reads the patch on a schedule to catch up.

## Earlier plan: try an existing app on the tablet

**Why first:** the developer much prefers Bluetooth to a cable for this
(2026-12-28). This shows whether it's dependable enough before anything is
built, and whether a screen of our own is needed.

**The app:** [Editor_GP-5_GP-50](https://github.com/davidfalcaoneto/Editor_GP-5_GP-50),
free, MIT licence, updated 2026-12-24. We have read its code (2026-12-29, below), not run it.
- It runs in Chrome or Edge, on a computer or Android, by USB or Bluetooth.
- Its stage screen, "Ao vivo" (live), is made for a tablet: a button per
  module, CTL 1/2, tap tempo, patch changes, and two banks of four patch buttons.
- It says changes stay in the pedal's working memory until saved, and that
  changes made on the pedal show up in the app.
- Its author tested the live commands on a GP-50 by USB. By Bluetooth it
  reports only one test, of writing a patch.

**What its code does** (read 2026-12-29, commit `74dba0c`; the published page was
the same code that day). Not yet seen on a pedal:
- **Connecting only reads:** patch names, SnapTone and IR names, the current patch.
- **The live screen has no save button.** Saving needs "Salvar na pedaleira" in the
  Editor or Biblioteca screens, then a confirmation.
- **It doesn't check that a press arrived.** It waits up to 0.3 s for a reply, then
  carries on, so after a lost press the screen and the pedal disagree.
- **Module buttons are ignored while a patch loads,** probably about 2 s after each
  patch change made in the app. That is the app, not Bluetooth.
- **It never reconnects by itself.** After a drop, press Bluetooth and choose the pedal
  again.
- **It remembers unsaved changes** and sends them again when you return to that patch,
  so it can't show whether the pedal itself drops them (question 2 below).
- **Patch names could be wrong** if a piece of the list goes missing: it doesn't check
  the list's length. The patch buttons go by number, so they aren't affected.

**The test. Checks: whether Bluetooth is dependable enough to play with.**
Pass criteria (developer, 2026-12-29): in 30 minutes, no dropped
connection, at most 1 missed press in 50, and no delay that bothers you.
1. Close Valeton Suite on the tablet (Force stop, in Android's app settings), phone
   and PC. Put the GP-50 in pairing mode. Valeton Suite on the tablet does connect to
   the pedal (developer, 2026-12-29), and the pedal isn't in the tablet's Bluetooth
   settings, so there is no old pairing to remove there.
2. In Chrome on the tablet, open <https://davidfalcaoneto.github.io/Editor_GP-5_GP-50/>,
   open **Ao vivo** (live), press **Bluetooth** there and choose **GP-50 BLE**.
   Connecting from this screen keeps you away from the save button.
3. Stay on one patch. Press module buttons 50 times, about one a second. Count the
   times the pedal doesn't match the screen.
4. Play for 30 minutes, using the modules and changing patches. After a patch change,
   wait for the buttons to come back. Note delays, missed presses and drops.
5. Switch a module on the pedal itself. Does the screen follow?
6. Right after the 30 minutes, without touching the pedal, turn the tablet's Bluetooth
   off and on to imitate a dropped connection. Press **Bluetooth** in the app: is the
   pedal listed, and does it connect? (Replaces turning the pedal off and on: Valeton
   Suite already needs pairing mode every time.)

**What the result means:**
- **Works well:** use it as it is, or build a simpler screen of our own.
- **Unreliable:** the cause could be that app or Bluetooth itself, so run a small
  test of our own before deciding.
- **Pairing mode needed every time:** already so with Valeton Suite on the tablet and phone
  (developer, 2026-12-29), so probably the pedal's own limit, which an app of ours
  couldn't change. Possible while setting up.
- **Step 6 fails:** a drop while playing means going back to the pedal for pairing mode,
  so drops matter more.

Either way, keep the footswitches or a cable as a backup on stage.

## The idea (developer, 2026-12-21)

A simple touch-screen controller for changing the sound while playing,
like having more footswitches. It would run on a Samsung tablet or a
laptop, wirelessly where possible.

- **Why:** the GP-50 has only two footswitches, usable as patch up/down
  or CTRL 1/2. Valeton's own app can change everything over Bluetooth, but
  it's made for creating patches and needs too much interaction to use
  while playing.
- **Start with:** turning modules on and off. "That alone would be a good
  start."
- **Then:** a few sliders, such as patch volume and possibly one per
  module.
- **Left out on purpose:** naming, saving, anything that belongs to patch
  creation. Every control is a single touch.
- **MIDI codes or SysEx:** whichever works better.
- **GP-200 too,** if an economical wireless adapter exists. Loose USB
  cables are fine at home but not for live work.

## Decided (developer, 2026-12-21)

- It's a **separate project** from the Pedal Editor, and it starts later.
- **Traffic is recorded only when needed:** when Valeton's software has a
  control we don't know how to read or set.

## The live-control screen

**First version, agreed and built (developer, 2026-12-29: "Build it"):**
1. The 10 module buttons, larger. Each keeps its module name (AMP) and shows the current
   effect's name in place of the words On/Off, as the colour already shows that.
2. Patch down and patch up.
3. A patch volume slider.
4. The counts and Save log out of the way, but kept.

**On/off and selected are two things (developer, 2026-12-29).** On/off is used most while
playing, so it must be easy, fast and foolproof. Changing settings is rarer. Phones and
tablets can't show the settings of 10 modules at once, so one section of the screen shows
those of the selected module. Mockups come before building.

**Selecting: by turning a module on (the developer's idea, 2026-12-29).** Settings are changed
while listening, so only of a module that is on, and mostly just after turning it on. So
turning one on shows its settings, and the whole button is for on/off. Arrows in the settings
section go to the other modules that are on. Built this way, after the mockup had it beside
the strip on each button that they liked before.
- **Larger on/off buttons than with the strip:** 178 x 101 px against 178 x 57 (tablet wide), 106 x 213
  against 106 x 178 (tall), 164 x 54 against 112 x 57 (phone).
- **Claude's choices in the mockup:** the arrows are beside the module's name, not at the very
  bottom, which saves a row, and look unlike the patch arrows; they go round in the
  buttons' order. Turning off the module shown brings back the one before it; turning off
  another changes nothing. AMP and CAB are skipped while N->S silences them. After a patch
  change the same module stays if it's on, otherwise the first that is on. With all off, the
  section keeps its place and says so.
- **The cost:** turning a module on while adjusting another moves the slider to the new
  one; going back takes the arrows. Settings of a module that is off can't be reached.
- **A module turned on at the pedal** also takes over the section (developer, 2026-12-29), but
  not while a finger is on the slider.
- **Passed over:** a separate row of tabs (too low on a phone) and a Play / Tweak switch (in the
  wrong mode a touch does the wrong thing). Both are in commit 1a7d2b5.

**The settings: one big slider (the developer's idea; preferred after trying it, 2026-12-29).** Every setting shows its
number all the time. Touching one gives it the slider, which starts at that number, so the
sound doesn't jump.
- **It suits nearly all of them:** of the GP-50's 856 settings, 805 are numbers (755 from 0 to 100,
  26 from -50 to 50, the rest rates, times and pitches), 49 have two positions, 2 are short menus.
- **Longer, so more exact** (measured with the strips): 655 px against 194 for a slider each on the tablet held wide, 423
  against 279 held tall, 206 against 158 on a phone.
- **Claude's additions in the mockup:** two-position settings flip at a touch and leave the
  slider alone; - and + move one step; the slider moves by how far the finger moves, so touching it
  changes nothing; each module remembers its setting in focus until the patch changes.
- **The cost:** one more touch to go to another setting, and only one moves at a time.
- **The 2 short menus** (AC Sim Mode, Classic Bass MidFreq): a touch goes to the next choice.

**The mockup:** `mockups/select-module.html` (made 2026-12-29; open it in a browser; it talks to
no pedal). It compares the two ways of selecting; a slider for each setting is in commit
1d8f8ae. Green means on, a blue outline
means selected, in the same blue as the settings section. The section has room for 8
settings, the most any effect has, so the buttons don't move from one module to the next.

**Later versions, proposed by Claude, not decided.** The developer asked (2026-12-29) whether
effects and their settings can be reached too. They can; see "Effects and their settings".
- **Choosing another effect: built 2026-12-30,** tried on the pedal with one DST effect (the rest of the test passed later; see "Status").
  - The developer missed it when using the app (2026-12-30). They said: scrolling is fine; the buttons
    must be big enough not to press the wrong one, or two at once; the settings should stay in view;
    and suggested a popup with a normal close in the top right corner. Then: "Build it".
  - As built (after `mockups/choose-effect.html`): the effect's name in the settings section opens the
    list. Buttons are 66 px high, 10 px apart, 4, 3 or 2 to a row. It
    chooses on letting go, so scrolling chooses nothing, and stays open for comparing. Each effect
    shows what it's based on, where known (AMP, DST, most of PRE and MOD; hardly any others).
    Empty SnapTone and IR places are hidden.
  - The first version filled everything but the settings, and the developer found it "a new window", not a
    popup: they expected "a dialog that pops up in a window over top", like a file chooser. So it's
    now a smaller window with a title bar; the live screen shows through, dimmed, around it and can't be
    touched. The settings stay free, as they had preferred.
  - "Restore patch's original effect" brings back the effect the patch had when it was read, and all its
    settings as they were when it was left (so with changes made before choosing another, not as
    saved). It's still known after a drop. An effect that had tempo sync comes back without it,
    and the page says so.
  - If the message is lost, the effect is sent again, then the settings changed after it.
  - To choose from: AMP 32, PRE 12, MOD 11, DST, DLY and RVB 10 each, EQ 5, NR 1, CAB 21 and 20 user
    IRs, N->S up to 80. It's the nearest to patch creation, which was left out on purpose (2026-12-21),
    and it puts that module's settings back to their defaults.

**Effects and their settings (checked 2026-12-29):**
- **Reading: we already have it.** The patch the page reads holds all 10 effects and their
  settings. In its 511 bytes, after a 4-byte tag and length each: effect codes at 133
  (10 x u32), settings at 177 (10 modules x 8 floats), by the pedal's own module numbers.
  The real patch in `tests/fixtures/real.json` decoded fully: AMP Dark Twin, Gain 50, ...
- **Names and ranges: we have them,** in the Patch Manager's `src/core/gp50/effect-map.json`
  (GPL-3.0, ours; facts from Valeton Suite's files): 212 effects (80 of them SnapTones), at
  most 8 settings each. A user's own SnapTone or IR has its name on the pedal, which takes two
  more reads (`12 24`, `12 20`).
- **Changing: published; the first, third and fourth worked on our pedal on 2026-12-29** (Editor_GP-5_GP-50's README; its author
  tested them on a GP-50 by USB). All change the working memory only:

| Message | Does |
|---|---|
| `11 48`, module u32, setting u32, value float32 | change a setting |
| `11 47`, module u32, module u32, effect u32 | choose an effect; its settings go to their defaults |
| `11 43`, patch | change patch |
| `11 42 01 20 00 00`, volume u32 | patch volume |

- **Our pedal announces a turned knob in the same form,** with `12` for `11` (log of
  2026-12-29: NR's and PRE's first knobs, whole numbers), so sliders could follow the pedal.
- **To check:** whether changed settings are lost on a patch change, as modules are; how
  fast a slider may send; whether choosing an effect interrupts the sound.

**Tuner and drums (asked by the developer, 2026-12-30; looked up, nothing built or tried):**
- **By cable, documented:** CC58 and CC92-96 (table below). Bluetooth takes no such codes (published
  by two projects, not tried by us).
- **By Bluetooth, no message is published,** neither to switch them nor to show the tuner's reading.
  Searched: rvalladares.com, Editor_GP-5_GP-50, and the editors of drewmerc302, jctux and lucanenni.
- **Not to be used:** `11 15 00 04`, "Tuner" on rvalladares.com. It's one of five footswitch modes
  (0-99, 0-9, A-Z, CTL, Tuner), so it changes a setting of the pedal and doesn't open the tuner.
- **The drums can be reached somehow:** the manual (firmware 1.0.5) says the Valeton Suite mobile app has a
  drum machine, with more patterns than the pedal's 10, over the wireless link. Whether it sends
  messages or plays the drums as Bluetooth sound isn't said.
- **On the pedal:** the tuner is A and B together, any button closes it; it mutes by default. DRUM
  starts and stops; held, it opens pattern, tempo, volume and sync.
- **The pedal says nothing about them by itself (developer's log, 2026-12-30, version 7881c2f, in Edge on the
  Windows PC, 65 s connected).** The tuner, drums and looper were used on the pedal. All 102 packets
  received were our own reads' answers, or patch changes (55 and back to 54, twice, probably from
  A and B not landing at quite the same moment). So the page can't mirror the tuner by listening. Not
  excluded: that the pedal answers a question we don't know. The page sent nothing but its reads.
- **What's left for the drums:** find out what Valeton Suite's mobile app sends for them, for example
  with Android's own Bluetooth log on the tablet. Sending a form learned that way isn't
  "published", so it needs the developer's OK. Not decided.

**The GP-5, only an idea; no work on it yet (developer, 2026-12-29).** It has Bluetooth too, and jadebeer, a
GP-5 owner, may be willing to test it. The page refuses a GP-5 now, by its name and by its
patch, which is 45 bytes shorter: no expression pedal and no CTRL states (the Patch Manager's
`GP5_FORMAT`). It also lacks a few effects and tempo Sync. The developer's
condition there: no published support for a pedal that can't be tested. Its CTRL message differs too, but we send none.
- **Looked into again at the developer's question (2027-01-01); nothing built or decided.** Read, not tested:
  - **The same:** the messages and the 100 patches; 209 of the GP-50's 212 effects, with the same codes (Patch Manager's `DEV_JOURNAL.md`,
    2026-12-26). Editor_GP-5_GP-50's README: the live messages work on a GP-5 by USB, and two other projects use
    them by Bluetooth; its own author hasn't confirmed Bluetooth on a GP-5.
  - **Different:** the patch is 466 bytes, not 511, with other places and a 4-byte volume; no C-Wah, AC Sim or AC cab; 21
    effects show no Sync, but that README says the GP-5 still stores it, so a Time may be a note length there too.
  - **Not known:** its Bluetooth name (ours filters on "GP-50"), and whether N->S silences AMP and CAB there.
  - **jadebeer** has a Mac with Vivaldi and little time (Patch Manager's journal, 2026-12-28); which phone or tablet isn't
    known, nor whether Web Bluetooth works in Vivaldi on a Mac.

**Form:** a web page in Chrome on the tablet, which can use Bluetooth
directly.

**The rule for live changes (developer, 2026-12-29):** they need no confirmation, so that
one touch works; they are like turning knobs on the pedal, and are lost when the patch
changes. The app never saves to a patch. This relaxes the Pedal Editor's rule that the
app writes to a pedal only after the user confirms.

## What we know

"Published" means someone else's documentation or code; none of it is
tested on our pedals unless it says so.

### GP-50 (the developer's is on firmware 1.1.0)

**MIDI control codes** (official manual, firmware 1.0.5, pp. 52-53). On/off
codes: 0-63 is off, 64-127 is on.

| Code | Does |
|---|---|
| CC0 | select patch 0-99 |
| CC1, CC7 | master volume, patch volume (0-100) |
| CC11, CC13 | expression value, expression on/off |
| CC24, CC25 | patch down, patch up |
| CC28 | patch mode / stomp mode |
| CC48-57 | modules on/off, in order: NR, PRE, DST, N->S, AMP, CAB, EQ, MOD, DLY, RVB |
| CC58 | tuner: 0-63 off, 64-127 on |
| CC59, 60, 62, 65-67 | looper |
| CC69, CC70 | CTRL 1, CTRL 2 |
| CC73-75 | tempo and tap |
| CC92-96 | drum machine: play/stop, pattern (0-9), volume (0-100), sync on/off; one opens its menu (the PDF's text doesn't line up, so check the page for which is which) |

- There are no codes for effect knobs.
- The manual names only the MIDI jack and USB as MIDI sources.

**Bluetooth takes SysEx, not these codes** (published, rvalladares.com
GP-50 guide). SysEx is therefore the way to go for wireless:
- **Modules on/off, patch select, patch volume:** codes listed at
  <https://rvalladares.com/gp5/sysex.php>. None for the looper or drums. Its "Tuner" is a
  footswitch mode, see "Tuner and drums".
- **Effect settings:** `gp5-wc` has a change-parameter message. It's for
  the GP-5. Editor_GP-5_GP-50 says the live commands work the same on a GP-50
  (its author's test, by USB); its README lists them.
- **CTRL 1/2 settings differ between the GP-5 and GP-50:** per the same README,
  sending the GP-5 form to a GP-50 spoils the patch's CTRL settings.
- **Keeping the screen in step:** in `gp5-wc` the pedal announces a patch
  change, and the app then reads which modules are on. Editor_GP-5_GP-50 says
  the pedal also reports modules and knobs changed on the pedal itself.

**Already written:** the Patch Manager reads the GP-50's current patch over
USB (`..\GP-200-GP-50-Patch-Manager`, `gp50/` and `src/core/gp50/`).
Notes there from 2026-11-22 say the messages are the same over Bluetooth, but
in packets of up to 100 bytes instead of 19; our trial confirmed it.

**Our Bluetooth trial, 2026-12-28** (Windows PC, Edge, only reading names; the
IR & NAM Manager's `DEV_JOURNAL.md`, entries of that date):
- **It works from a web page** (Web Bluetooth). The browser's MIDI feature,
  Web MIDI, didn't reach the pedal over Bluetooth on the PC or the tablet.
- **The pedal was heard only with pairing mode on.** Connecting doesn't end that
  mode. How long it lasts isn't known.
- **An old pairing in Windows seemed to block it.** Reading worked after the
  pairing was removed.
- **Connecting again right after disconnecting often failed.** Trying again
  fixed it, so keep one connection open and reconnect automatically.
- **One piece went missing in 3 of 5 tries** at the longest list in the last run
  (14 pieces), and none in the short ones. A button press is one short message,
  so this doesn't predict live control.
- **Not measured:** messages lost on the way to the pedal, the delay of a button
  press, steadiness over an hour, anything on the tablet.
- **Code to reuse** (GPL-3.0, ours): `src/core/ble-midi.js`, with a pretend
  Bluetooth pedal in `src/dev/` and tests in `tests/ble-midi.test.js`.

### GP-200

- No Bluetooth is mentioned on Valeton's product page or FAQ.
- **MIDI control codes:** the table below. The 1.9.3 list has the same words and numbers as
  the 1.8.0 manual's.
- **SysEx for live changes** is described in
  `..\GP-200-Patch-Manager\PROTOCOL.md`, "Live parameter edits": module
  on/off, effect change, parameter change. **Take care:** that note says
  this path can persist to the pedal's memory (it ends with a save
  message), and that some settings encode wrongly.

**MIDI control codes** (Valeton's MIDI List for firmware 1.9.3, read from the pages). On/off
codes: 0-63 is off, 64-127 is on. There are no codes for effect knobs, except through the
quick-access knobs.

| Code | Does |
|---|---|
| CC0 + Program Change | select patch: CC0=1 for 01-A to 32-D, CC0=0 for 33-A to 64-D |
| CC7 | patch volume (0-100) |
| CC11, CC13 | expression 1 value (0-100), expression 1 A/B |
| CC16, 18, 20 | quick-access knobs 1-3 (0-100); CC17, 19, 21 move them one step down/up |
| CC22, 23 | bank down, up (initial mode) |
| CC24, 25 | patch down, up |
| CC26, 27, 28 | bank down, bank up, bank (wait mode) |
| CC48-57 | modules on/off, in order: PRE, DST, AMP, NR, CAB, EQ, MOD, DLY, RVB, WAH (not the GP-50's order) |
| CC58 | tuner on/off |
| CC59-68 | looper: on/off, record, auto record, play/stop, half/normal speed, reverse/normal, delete, recording volume, playback volume, rear/front |
| CC69-72, CC76-79 | CTRL 1-4, CTRL 5-8 |
| CC73, 74, 75 | tempo (CC73=0: CC74 is 40-127 BPM; CC73=1: CC74 0-122 is 128-250 BPM), tap |
| CC92-95 | drums: menu on/off, play/stop, type (0-99), volume (0-100) |

**Firmware 1.9.3: what its manuals change (reviewed 2026-12-31; not installed, the developer's GP-200
is on 1.8.0).** The four PDFs are in the developer's `OneDrive\Documents\Manuals\GP-200-1.9`. Their text was compared
word by word with the 1.8.0 manual in the folder above; pictures only on the two update pages.
- **The same:** the MIDI codes, the drum list, and every effect and its description.
- **New: NAM Slot 1-10, in AMP only,** for "NAM A2 Lite" files, loaded without conversion. They have the
  same five knobs as SnapTone, and SnapTones 1-5 in AMP and in DST stay.
- **New: Global TAP** (on/off and a BPM, in Global Settings): one tempo in place of the patches' own.
- **New: AI Preset,** in Valeton's PC editor 1.9.0: makes a patch from typed words.
- **Not in the manuals:** what changed from 1.9.0 to 1.9.3, any fixes, the slots' effect codes, whether the
  patch format changed, and whether updating keeps patches, IRs and SnapTones. A web search found no
  release notes and no user reports.
- **For the Patch Manager** (from its code, nothing run): it doesn't know the slots' codes. Copying such a
  patch to the GP-50 either leaves the amp out or uses the default amp switched off, and the
  report says so. The codes can be read without a pedal: `tools/make-effect-map.js` takes them from the
  PC editor's `algorithm.xml`, once editor 1.9 is installed.
- **For the IR & NAM Manager** (from its code, nothing run): it reads and loads 10 SnapTones and 20 IRs, so
  the new slots don't show, and an A2 file is still converted to a SnapTone. How the slots are loaded isn't
  published, as far as found.
- **For this project:** nothing changes. The page is for the GP-50 only.

## Wireless for the GP-200

No report was found of either adapter used with a GP-200. Ask the maker or
buy from somewhere with easy returns.

| | CME WIDI Uhost | CME WIDI Master |
|---|---|---|
| Plugs into | the USB port | the 5-pin MIDI jacks |
| Price | US$69.99 at CME; up to $113 seen elsewhere | not found |
| Power | its own 5 V USB supply or power bank | from the pedal's MIDI OUT jack |
| Carries | control codes and SysEx | control codes and SysEx |
| Allows | probably everything, including reading the patch so buttons show their real state | on/off and volume codes; whether the GP-200 takes SysEx on these jacks isn't known |
| Main doubt | the GP-200 is also a USB audio device, and CME doesn't say if that works | whether the GP-200's MIDI OUT supplies the power it needs |

- **Best fit for the full idea:** the Uhost. It leaves two short cables at
  the pedal and none to the tablet. Its cable packs are for USB-B and
  micro-B, and the GP-200 has USB-C, so ask CME which cable to use.
- **Neatest if on/off is enough:** the Master, with no extra power supply.
- **Check the jacks on the pedal:** Valeton's product page and manual say
  5-pin MIDI, but its FAQ says 3.5 mm. If they're 3.5 mm, look at CME's
  WIDI Jack instead (not researched).
- Setup needs CME's app on a phone or tablet to update the adapter.

## Existing apps

A general MIDI control surface isn't worth building, because these exist.
When this was written, none was found that shows a GP-50 patch's own effects
and whether they're on. The first one below now says it does.

| App | Notes |
|---|---|
| [Editor_GP-5_GP-50](https://github.com/davidfalcaoneto/Editor_GP-5_GP-50) | Added 2026-12-29. The closest to this idea; see "Earlier plan". |
| [TouchOSC](https://hexler.net/touchosc) | Own button layouts; Windows, Android and others; free desktop trial. A cheap way to try playing with a touch screen, over USB. |
| [BLE MIDI Engineer Lite](https://play.google.com/store/apps/details?id=com.gyokovsolutions.blemidiengineerlite) | Android on/off buttons that can send SysEx over Bluetooth. |
| [MIDI Patch](https://apps.apple.com/app/id6499078241) | Supports the GP-5 and GP-50; iPhone and iPad only; $9.99. |
| [gp5-wc](https://github.com/helvecioneto/gp5-wc) | A web page with Bluetooth. Names only the GP-5. Its licence is unclear (README says MIT, the repository Apache-2.0), so settle that before copying code. |
| [TonexOneController](https://github.com/Builty/TonexOneController) | A small hardware controller that lists the GP-5. Seen in search results only, not read. |

An M-Vave Chocolate Plus is a Bluetooth footswitch with a
[GP-50 guide](https://rvalladares.com/gp5/gp50-bt-chocolateplus). One GP-50
owner reported it connected but sent no commands.

## Good and bad points

- **For:** buttons that match the current patch; gets past the two-switch
  limit; small enough to be useful by itself.
- **Against:** hands are busy while playing, and a touch screen is hard to
  use by foot. A Bluetooth dropout or a screen going to sleep matters on
  stage.

## To check first, on the GP-50

1. Do the published SysEx codes work over Bluetooth on firmware 1.1.0? Module on/off: yes
   (2026-12-29).
2. Are live changes dropped when the patch changes, so nothing is saved? Yes, for modules
   (2026-12-29).
3. Does the pedal report a module switched on the pedal itself? Yes (2026-12-29).
4. Is Bluetooth quick and steady enough while playing? Yes, at home (2026-12-29).
5. Does the tablet need the pedal in pairing mode every time? With Valeton Suite, yes, phone too
   (developer, 2026-12-29). Still open: after a drop, with the pedal left on.

The tablet test in "Earlier plan" covers 4 and 5, and gives a first idea of 1 and 3.
It can't answer 2, because the app sends its unsaved changes again.

## Safety

- **Don't try undocumented codes on a pedal.** On the GP-50 a read and a
  write differ by one byte, so a guess can become a write. This is an
  agreed rule in the Pedal Editor; this project's rules are still to be
  set.
- **Recording Valeton's app is safe**, since the recorder sends nothing.
  Do one action at a time, three times, then change only the value.
  - USB: Wireshark with USBPcap (free, Windows).
  - Bluetooth: Android's "Bluetooth HCI snoop log", opened in Wireshark.
    It logs every Bluetooth device, so disconnect the others and turn it
    off afterwards.
- Never record a firmware update to replay it.

## Sources

- GP-50 manual, firmware 1.0.5:
  <https://res.valeton.net/Uploads/wp/download/1765332901545.GP-50_Online%C2%A0Manual_EN_Firmware%20V1.0.5_251128.pdf>
- GP-200 manual, firmware 1.5.0:
  <https://images.equipboard.com/uploads/item/manual/108443/valeton-gp-200-multi-effects-processor-manual.pdf>
- GP-200 [product page](https://www.valeton.net/product/gp-200/) and
  [FAQ](https://www.valeton.net/gp-200-faq/)
- [WIDI Uhost](https://www.cme-pro.com/widi-uhost/), its
  [start guide](https://www.cme-pro.com/widi-uhost-start-guide-bluetooth-midi-usb-host/),
  and [WIDI Master](https://www.cme-pro.com/widi-master/)
- [Forum report on the Chocolate Plus](https://thegearforum.com/threads/valeton-gp-50-gp-150-and-gp-180.10093/post-444785)

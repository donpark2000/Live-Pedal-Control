# Review: the live-control screen (2026-12-29, effects added 2026-12-30)

Part 1 is the test on the pedal. Part 2 is what I decided while building; each item stands
by itself. Answer only the ones you'd change. What you agreed before is in
[`HANDOFF.md`](HANDOFF.md), "The live-control screen".

Settings, volume and patch changes work on your GP-50 (your test of 2026-12-29). **Choosing an
effect worked too, tried once with DST (2026-12-30).** The page can't save to a patch: it refuses to send anything but the reads and the five live
changes, and only effects that belong to the module.

## Part 1: the test on the pedal

**Goal:** choosing an effect does on the pedal what the screen says, and the whole is good to
play with.

**Pass criteria (proposed; the last two are the ones you set for the half hour):**
- The pedal gets the effect that was chosen, with the settings the screen shows, and nothing else changes.
- After changing patch and coming back, the patch is as it was saved.
- At most 1 missed message in 50, and no dropped connection.
- No delay that bothers you.

Start on a patch you wouldn't mind losing. **If a step does something odd, stop there,** press ✕,
then ⚙ and **Save log**.

1. **Checks: do you have the new version?** Close the app and open it again with internet. ⚙ should show
   version 0.10.0.

   *The ten patches (new; steps 1a to 1f). Goal: you can play from this screen. Pass: every patch touched is the
   one that plays, each starts as saved, and you never touch the wrong thing or lose your way.*

   - **1a. Checks: choosing.** Connect. You should see ten patches with your own names, the playing one blue. Touch
     a few. Does the pedal go there each time, and how long is the gap in the sound?
   - **1b. Checks: looking without changing.** Press **»** twice. The sound shouldn't change. Touch a patch there.
   - **1c. Checks: a patch starts as saved.** Change **Volume** and switch a module, go to another patch and back.
     Volume and modules should be as saved.
   - **1d. Checks: does touching the blue patch again start it afresh?** Change **Volume** and a module, then touch the
     blue patch. Are both back, on the pedal too? I don't know whether your pedal does this. If not, the
     screen keeps showing your changes: tell me, and I'll find another way.
   - **1e. Checks: does the screen follow the pedal?** Step through patches on the pedal, also from a 9 to the next 0.
   - **1f. Checks: reading and touching on a stand,** at playing distance with the guitar on. Are the names
     large enough? Do you ever hit a round module button by mistake?
2. **Checks: choosing one effect.** Press **Edit patch**. Turn DST on. Touch its effect's name in the settings section, and
   choose another. Does the pedal show the same effect, and the same numbers? Is there a gap in the sound?
3. **Checks: the way back.** Move one of its settings, then press **Restore patch's original effect**
   (called "Back to the patch's own" in version c2259d9). Are the first effect and its numbers back, on
   the pedal too?
4. **Checks: is it gone after a patch change?** Choose another effect, press ✕, then **▶** and **◀**.
   The patch should have its own effect again.
5. **Checks: the long lists.** Do the same with AMP, then CAB, then N->S. Are your own SnapTones and
   IRs there, by the right names, and no empty places? Does scrolling ever choose something?
6. **Checks: does the screen follow the pedal?** Choose another effect on the pedal, once with the
   list open and once with it closed.
7. **Checks: is it good to play with?** Press ⚙, **Start counts over**, and play for 15
   minutes using everything. Then ⚙, **Save log**, and send me the log.

8. **Checks: does Save log work on your phone?** In Bluefy press ⚙, then **Save log**. You should get the
   iPhone's share sheet (choose **Save to Files** or **Mail**), or a line saying the log is copied.

For me, nothing for you to do: read from the log how fast a slider sends, what was missed, how
long an effect takes, and whether your pedal repeats our own changes back to us.

## Part 2: what I decided

**1. Tempo sync can't be changed from the page.**
You'll see: the **Sync** tile is faded. With Sync on, Time or Rate says "synced".
Why: with Sync on, the pedal uses the same number as a note length, and I don't know how it
converts between the two. A wrong number could give a sudden, very different delay.
Alternative: record what Valeton Suite sends for it, then add it.

**2. A slider sends its newest position, not every position on the way.**
You'll see: the number follows your finger at once. The pedal gets about 5 steps a second.
Why: the pedal answers each message in about 0.2 s. Sending faster would build up a queue, and the
sound would lag behind your finger.
Alternative: don't wait for the answers. Smoother, if Bluetooth keeps up.
**Tried (developer, 2026-12-31):** the pedal's values change while sliding, "that is good".

**3. Settings are checked after you let go, not while you slide.**
You'll see: nothing, normally. If a change doesn't arrive in 3 tries, the number goes back to the
pedal's, and an orange line under the patch name says so.
Why: checking reads the whole patch, which would hold up the slider for almost a second.
Alternative: none that I'd suggest.

**4. Changing patch doesn't ask about your changes.**
You'll see: ◀ and ▶ act at once, and what you changed in that patch is gone.
Why: you decided live changes work like the pedal's knobs, and need no confirmation.
Alternative: mark a patch that has been changed, for example with a dot by its name.

**5. Several quick presses of ▶ add up, and patches go round from 99 to 00.**
You'll see: the name changes at once. The module buttons are grey for about a second, until the
new patch has been read.
Why: until then the page doesn't know what is on, so a press could do the opposite.
Alternative: stop at 00 and 99.

**6. The settings shown don't change under your finger.**
You'll see: if a module is turned on at the pedal while you're sliding, your slider stays. Once you
let go it stays too, until the next module is turned on.
Why: otherwise your finger would suddenly be moving something else.
Alternative: switch to the new module as soon as you let go.

**7. Volume is a slider only, without − and +.**
You'll see: a bar at the top that moves by how far your finger moves. Touching it changes nothing.
Only the volume: the settings' slider has − and +, and keeps them (you like them, 2026-12-31).
Why: it leaves room for the patch name and a longer bar.
Alternative: add − and +, and shorten the bar.

**8. The counts, Save log and Disconnect are behind ⚙, on a page called Settings.**
You'll see: the page covers everything, the patch arrows and volume too (your wish, 2026-12-31). ✕ closes it.
Why: you asked for them out of the way but kept.
Alternative: none now; it was a panel under the patch arrows before.

**9. When the connection drops, a message covers the module buttons.**
You'll see: "Connection lost. Reconnecting…" until it's back. Changes that weren't sent are dropped.
Why: a button that does nothing is worse than none, and a late change could surprise you.
Alternative: leave the buttons in view, greyed.

**10. Effects are called what the Patch Manager calls them; your own SnapTones and IRs what your
pedal calls them.**
You'll see: for example "Dark Twin" under AMP. The pedal's names are read once per Connect, so one
renamed on the pedal shows after the next Connect.
Why: reading them each time would slow down patch changes.
Alternative: a "read names again" button in ⚙.

**11. Choosing an effect resets that module's settings, and "Restore patch's original effect" undoes it.**
You'll see: the new effect with its standard numbers. Going back gives the patch's effect with its
numbers as you last had them.
Why: the pedal itself resets them. Without a way back, one wrong touch would cost your settings.
Alternative: remember the numbers of every effect you tried, not only the patch's own.

**12. An effect that had tempo Sync on comes back without it.**
You'll see: an orange note that says so. Leaving the patch and coming back restores it fully.
Why: the page doesn't change Sync (item 1), and choosing an effect turns it off.
Alternative: goes with item 1.

**13. Patch changes, modules, volume and ⚙ can't be touched while the list is open.**
You'll see: a window over the live screen, which is dimmed around it. Touching the dimmed part does nothing;
✕ closes the window. A patch changed on the pedal, or a lost
connection, closes it.
Why: you can't leave the patch by accident while comparing.
Alternative: touching the dimmed part closes the window.

**14. Notes appear over the bottom of the list.**
You'll see: for example "AMP effect didn't change. Try it again." The list doesn't move.
Why: if the list moved down for the note, your finger could land on another effect.
Alternative: a note in the title row, but there's little room on the phone.

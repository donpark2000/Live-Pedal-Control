# Review: the live-control screen (2026-12-29)

Part 1 is the test on the pedal. Part 2 is what I decided while building; each item stands
by itself. Answer only the ones you'd change. What you agreed before is in
[`HANDOFF.md`](HANDOFF.md), "The live-control screen".

Tried so far on a pretend pedal only. **Settings, volume and patch changes have never been
sent to your GP-50.** The messages are published ones, tested by others on a GP-50 by USB. The
page can't save to a patch: it refuses to send anything but the reads and the four live changes.

## Part 1: the test on the pedal

**Goal:** the pedal does what the screen says, for each new kind of change.

**Pass criteria (proposed; the last two are the ones you set for the half hour):**
- Each change alters what the screen says it does, and nothing else.
- After changing patch and coming back, the patch is as it was saved.
- At most 1 missed message in 50, and no dropped connection.
- No delay that bothers you.

Start on a patch you wouldn't mind losing. Do steps 2-4 in this order, touching nothing
else: each tries one new message by itself. **If a step does something odd, stop there,** press
☰ and **Save log**.

1. **Checks: does it connect and show the right things?** Force stop Valeton Suite, use pairing
   mode, open the page, **Connect**. It takes about 2 seconds longer than before. Compare the
   effect names, the volume and one module's numbers with the pedal.
2. **Checks: one setting.** Turn AMP on, so that its settings show. Press **+** once, then **−**
   once. Does the number on the pedal follow? Then slide it, and listen.
3. **Checks: patch volume.** Slide **Volume** a little down, then back.
4. **Checks: patch change.** Press **▶** once, then **◀** once. Does the pedal follow, and are the
   changes from steps 2 and 3 gone?
5. **Checks: settings with two positions.** Find a tile with a dashed edge (Trail, on many delays
   and reverbs) and touch it. Does it switch on the pedal?
6. **Checks: does the screen follow the pedal?** Turn a knob on the pedal, turn a module on, choose
   another effect, change patch. Each should show within about 2 seconds.
7. **Checks: which settings show.** Turn modules on and off while playing. Is the module
   shown the one you want, and do the arrows ‹ › reach the others?
8. **Checks: is it good to play with?** Press ☰, **Start counts over**, and play for 15
   minutes using everything. Then ☰, **Save log**, and send me the log.

For me, nothing for you to do: read from the log how fast a slider sends, what was missed, and
whether your pedal repeats our own changes back to us.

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
Alternative: don't wait for the answers. Smoother, if Bluetooth keeps up. Step 2 tells.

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
Why: it leaves room for the patch name and a longer bar.
Alternative: add − and +, and shorten the bar.

**8. The counts, Save log and Disconnect are behind ☰, and cover the buttons while open.**
You'll see: Close, or ☰ again, brings the buttons back. The patch arrows and volume stay.
Why: you asked for them out of the way but kept.
Alternative: a separate page, which would take longer to reach.

**9. When the connection drops, a message covers the module buttons.**
You'll see: "Connection lost. Reconnecting…" until it's back. Changes that weren't sent are dropped.
Why: a button that does nothing is worse than none, and a late change could surprise you.
Alternative: leave the buttons in view, greyed.

**10. Effects are called what the Patch Manager calls them; your own SnapTones and IRs what your
pedal calls them.**
You'll see: for example "Dark Twin" under AMP. The pedal's names are read once per Connect, so one
renamed on the pedal shows after the next Connect.
Why: reading them each time would slow down patch changes.
Alternative: a "read names again" button in ☰.

# Live Pedal Control

An idea for a simple touch-screen controller for the Valeton GP-50, and
possibly the GP-200: large buttons to turn modules on and off while playing,
over Bluetooth where possible.

**Status: only a Bluetooth test page so far**; it passed a half-hour test on a real GP-50 on
2026-12-29:
<https://donpark2000.github.io/Live-Pedal-Control/> (Chrome or Edge, on Android or a
computer). It turns a GP-50's modules on and off, checks that each press worked, and
counts missed presses, delays and dropped connections. It changes the current sound
only and can't save to a patch. Use it at your own risk.

To see it without a pedal:
<https://donpark2000.github.io/Live-Pedal-Control/?pretend>.

[`HANDOFF.md`](HANDOFF.md) has the idea, the plan, and what is known so far about
controlling these pedals. `npm test` runs the tests (Node 20.12 or later).

## Credits

The module on/off message, and what the pedal announces by itself, are facts published
by [Editor_GP-5_GP-50](https://github.com/davidfalcaoneto/Editor_GP-5_GP-50) (MIT). The
patch used in the tests was captured by
[valeton-gp50](https://github.com/drewmerc302/valeton-gp50) (MIT, © 2026 Andrew Mercurio).

## Licence

[GPL-3.0](LICENSE). This is an independent project, not made, endorsed or
supported by Valeton. "Valeton", "GP-200" and "GP-50" are used only to say
which pedals it is about.

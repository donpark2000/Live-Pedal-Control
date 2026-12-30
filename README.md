# Live Pedal Control

A simple touch-screen controller for the Valeton GP-50, and possibly later the GP-200, for
changing the sound while playing, over Bluetooth: large buttons to turn modules on and
off, patch up and down, patch volume, one big slider for a module's settings, and a list to choose
another effect from.

**Status: early.** Turning modules on and off passed a half-hour test on a real GP-50 on
2026-12-29. Settings, volume and patch changes worked on it in a first short try. Choosing an effect is new, and
tried only without a pedal.
<https://donpark2000.github.io/Live-Pedal-Control/> (Chrome or Edge, on Android or a
computer; on an iPhone, only in an app such as [Bluefy](https://apps.apple.com/app/id1492822055),
as the usual browsers there have no Bluetooth for web pages). It checks that each change arrived, and counts missed messages, delays and
dropped connections. It changes the current sound only and can't save to a patch. Use it
at your own risk.

It can be installed from Chrome's or Edge's menu, and then opens full screen, also without internet.

To see it without a pedal:
<https://donpark2000.github.io/Live-Pedal-Control/?pretend>.

[`HANDOFF.md`](HANDOFF.md) has the idea, the plan, and what is known so far about
controlling these pedals. `npm test` runs the tests (Node 20.12 or later).

## Credits

The messages that change modules and settings, and what the pedal announces by itself, are
facts published by [Editor_GP-5_GP-50](https://github.com/davidfalcaoneto/Editor_GP-5_GP-50)
(MIT); those for the patch and its volume also at
[rvalladares.com](https://rvalladares.com/gp5/sysex.php). The patch used in the tests was captured by
[valeton-gp50](https://github.com/drewmerc302/valeton-gp50) (MIT, © 2026 Andrew Mercurio).

## Licence

[GPL-3.0](LICENSE). This is an independent project, not made, endorsed or
supported by Valeton. "Valeton", "GP-200" and "GP-50" are used only to say
which pedals it is about.

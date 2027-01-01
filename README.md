# Live Pedal Control

A simple touch-screen controller for the Valeton GP-50, and possibly later the GP-200, for
changing the sound while playing, over Bluetooth: ten patches at a time, each a large button with its
name, with the patch's volume and its modules' on/off buttons in reach. A second screen edits the
patch that's playing: modules, one big slider for a module's settings, and a list to choose another effect from.

**Status: version 1.0.0, working on a real GP-50:** turning modules on and off, settings, volume, patch
changes and choosing an effect. It checks that each change arrived, and counts missed messages, delays and
dropped connections. It changes the current sound only and can't save to a patch. Use it
at your own risk.

**Open it at <https://donpark2000.github.io/Live-Pedal-Control/>**

| On | Use | Tested to work with a GP-50 |
|---|---|---|
| Android tablet or phone | Chrome or Edge | Yes, on a tablet |
| iPhone | The [Bluefy](https://apps.apple.com/app/id1492822055) app | Yes |
| Windows PC | Chrome or Edge | Connecting, in Edge |
| Linux or Mac | | Not tested |

Other browsers may work too, if they offer Bluetooth to web pages. On an iPhone, Safari, Chrome and Edge
don't. Bluefy is a browser app that does, and the one we tested; open the address above in it.

On Android or a computer it can be installed from Chrome's or Edge's menu, and then opens full screen, also
without internet. Bluefy has no way to install it, so open the address there each time.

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

# Controllers for Omarchy

Your game controllers in the Omarchy bar: which ones are on, how much battery they have, and a live button test on a drawing of the controller you are actually holding.

![The Controllers panel](preview.png)

## What it does

- **State and battery** of every connected controller, and a notification when one connects, turns off or is unplugged. The bar icon turns to the theme's urgent color at 15% or less.
- **Live test**: buttons, triggers, sticks and d-pad light up on a drawing with your controller's own shape, button places and labels.
- **Rumble**, to find out which controller is which.
- **Nicknames** and a **player light** that are put back every time a controller connects.
- **Back buttons** of 8BitDo Ultimate C controllers: the panel asks you to press each one and shows what is mapped to it. Controllers don't report mapping changes, so read them again after changing one.
- English and Turkish, following Omarchy's language.

It never grabs a controller, so games keep every press.

## Controllers

Any controller Linux reports as a gamepad is listed and can be tested. These have a drawing of their own:

| Brand | Models |
| --- | --- |
| 8BitDo | Ultimate 3C+ Wireless, Ultimate 2C Wireless, Pro 2 |
| PlayStation | DualSense, DualSense Edge, DualShock 4 |
| Xbox | Series X\|S, One, One S, Elite Series 2 |
| Nintendo | Switch Pro, Switch 2 Pro |

Everything else gets a general drawing, including the Xbox 360 controller, whose USB id many other brands borrow.

**Only the 8BitDo Ultimate 3C+ has been tested on real hardware.** The others were drawn from pictures and follow the button codes in the Linux drivers. If a button lights up in the wrong place, please [open an issue](https://github.com/alessskeno/omarchy-controllers/issues) with your model.

### Battery

Levels come from the Linux driver when it reports one. The 8BitDo Ultimate 3C+ reports none, so the plugin asks its dongle with the same query 8BitDo's own software uses. Two things to know about that controller:

- Its percentage is rough and can move by about ten points.
- On a USB cable it shows **Charging** without a percentage, because the level it reports then is far too high. It can't tell when it is full.

## Install

```bash
omarchy plugin add https://github.com/alessskeno/omarchy-controllers.git --enable
```

Plugins run unsandboxed inside the Omarchy shell, so look through the code before installing this one or any other.

### Dependencies

Nothing beyond what Omarchy already has: Python 3 (standard library only), `udevadm` and `busctl`.

The battery of the 8BitDo Ultimate 3C+ also needs the udev rules in the `steam-devices` package, which comes with Steam. Without them everything else still works.

## Use

| | |
| --- | --- |
| Left click on the bar icon | Open the panel |
| Right click on the bar icon | Turn Omarchy's Stay Awake on or off |
| <kbd>↑</kbd> <kbd>↓</kbd> in the panel | Choose a controller |
| <kbd>Enter</kbd> in the panel | Rumble it |
| Pencil on a controller's row | Rename it |

Move the icon with `omarchy bar move alessskeno.controllers --section right`.

## Remove

```bash
omarchy plugin remove alessskeno.controllers
rm -r ~/.local/state/alessskeno.controllers
```

The second line deletes the last known battery levels and which dongle belongs to which controller.

## What it touches

- Reads controllers from `/sys` and `/dev/input`. Each time it opens one it checks that it is still the controller you chose, and it passes on controller buttons and sticks only, no other keys.
- Sends a controller three things only: rumble, its player light (through logind), and the 8BitDo battery query about once a minute.
- Saves nicknames, lights and back buttons with the widget's own settings in `~/.config/omarchy/shell.json`, and the file above, which only you can read.
- Uses no network and needs no root.

## Development

```bash
python3 -m unittest discover -s tests
node tests/model.test.js
omarchy plugin validate .
```

The QML lives in a folder named after the version. A running shell keeps the QML files it has already loaded, so a new version needs a new folder: rename it and change `version` and `entryPoints` in `manifest.json` to match.

To add a controller, add its drawing to `Layouts.js`, in millimetres, under its USB id. The top of that file explains the format.

## License

[MIT](LICENSE). Work by others is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Not affiliated with 8BitDo, Sony, Microsoft or Nintendo. Their names are used only to say which controllers work.

"""python3 -m unittest discover -s tests"""
import importlib.machinery
import importlib.util
import json
import os
import stat
import struct
import sys
import tempfile
import time
import unittest

sys.dont_write_bytecode = True
path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "bin", "controllers")
loader = importlib.machinery.SourceFileLoader("controllers", path)
helper = importlib.util.module_from_spec(importlib.util.spec_from_loader("controllers", loader))
loader.exec_module(helper)

XPAD_KEYS = "7cdb000000000000 0 0 0 0"   # as the 8BitDo reports them through xpad
ASROCK_KEYS = "c000 0 0 40000001000000 1200000000 c00000000000000 100000800000000 40000010cc00 10168000000000 0"


class FakeSys(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        helper.SYSFS = self.tmp.name
        helper.STATE = os.path.join(self.tmp.name, "state", "known.json")
        self.known = helper.load_known()
        self.levels = helper.Levels()
        self.asked = []
        helper.ask_status = self.ask

    answer = None   # or (level, the pad's own serial)

    def ask(self, usb, node):
        self.asked.append(node)
        return self.answer

    def tearDown(self):
        self.tmp.cleanup()

    def write(self, where, **files):
        for name, text in files.items():
            target = os.path.join(self.tmp.name, where, name.replace("__", "/"))
            os.makedirs(os.path.dirname(target), exist_ok=True)
            with open(target, "w") as handle:
                handle.write(text + "\n")

    def link(self, where, target):
        where = os.path.join(self.tmp.name, where)
        os.makedirs(os.path.dirname(where), exist_ok=True)
        os.symlink(os.path.join(self.tmp.name, target), where)

    def dongle(self, port, product, serial="", model="2069"):
        self.write("devices/usb1/" + port, idVendor="2dc8", idProduct=model, product=product, serial=serial)
        self.link("bus/usb/devices/" + port, "devices/usb1/" + port)

    def pad(self, port, number, event, led, model="2069"):
        base = "devices/usb1/%s/%s:1.0" % (port, port)
        self.write("%s/input/input%d" % (base, number), name="Generic X-Box pad", capabilities__key=XPAD_KEYS,
                   capabilities__abs="3003f", capabilities__ff="107030000 0", id__vendor="2dc8", id__product=model, event0="")
        node = os.path.join(self.tmp.name, base, "input", "input%d" % number)
        os.rename(os.path.join(node, "event0"), os.path.join(node, event))
        self.link("class/input/input%d" % number, "%s/input/input%d" % (base, number))
        self.write("%s/leds/%s" % (base, led), brightness="3")
        self.link("class/leds/" + led, "%s/leds/%s" % (base, led))

    def test_pad_on_then_asleep_keeps_its_identity(self):
        self.dongle("1-9", "8BitDo Ultimate 3C+ Wireless Controller", "D1D1")
        self.pad("1-9", 58, "event12", "xpad0")
        on = helper.snapshot(self.known, self.levels)["pads"]
        self.assertEqual([(p["id"], p["name"], p["state"], p["node"], p["led"], p["light"], p["rumble"]) for p in on],
                         [("usb:D1D1", "8BitDo Ultimate 3C+", "on", "input58/event12", "xpad0", 2, True)])
        self.assertIsNone(on[0]["battery"])
        self.assertEqual(on[0]["model"], "2dc8:2069")
        self.assertEqual(on[0]["connection"], "dongle")   # known by its model, before it was ever idle
        helper.save_known(self.known)

        self.tearDown()
        remembered = self.known
        self.setUp()
        self.known = remembered
        self.dongle("1-9", "IDLE")
        asleep = helper.snapshot(self.known, self.levels)["pads"]
        self.assertEqual([(p["id"], p["name"], p["state"], p["connection"]) for p in asleep],
                         [("usb:D1D1", "8BitDo Ultimate 3C+", "asleep", "dongle")])

    def test_level_is_asked_rarely_and_kept_while_off(self):
        self.answer = (44, "0A0B0C0D0E0F")
        self.dongle("1-9", "8BitDo Ultimate 3C+ Wireless Controller", "D1D1")
        self.pad("1-9", 58, "event12", "xpad0")
        for _ in range(3):
            pad = helper.snapshot(self.known, self.levels)["pads"][0]
            self.assertEqual(pad["battery"], helper.battery_of(44))
        self.assertEqual(self.asked, ["input58/event12"])
        self.known["ports"]["1-8"] = {"id": "usb:D1D1", "name": "8BitDo", "dongle": True}
        self.dongle("1-8", "IDLE")
        asleep = helper.snapshot(self.known, self.levels)["pads"][1]
        self.assertEqual((asleep["state"], asleep["battery"]["percent"]), ("asleep", 44))

    def test_a_pad_on_its_cable_is_the_same_pad_and_charges(self):
        name = "8BitDo Ultimate 3C+ Wireless Controller"
        self.answer = (77, "A1B2C3D4E5F6")
        self.dongle("1-9", name, "D0D0")
        self.pad("1-9", 58, "event12", "xpad0")
        self.assertEqual(helper.snapshot(self.known, self.levels)["pads"][0]["id"], "usb:D0D0")
        helper.save_known(self.known)
        remembered = helper.load_known()
        self.assertEqual(remembered, self.known)

        # Now by cable in a port that had a dongle before, its own dongle idle in another.
        self.tearDown()
        self.setUp()
        self.known = remembered
        self.known["ports"]["1-10"] = {"id": "usb:other", "name": "8BitDo", "dongle": True}
        self.answer = (98, "A1B2C3D4E5F6")
        self.dongle("1-9", "IDLE", model="207d")
        self.dongle("1-10", name, "A1B2C3D4E5F6", model="2066")
        self.pad("1-10", 71, "event22", "xpad1", model="2066")
        pads = helper.snapshot(self.known, self.levels)["pads"]
        self.assertEqual([(p["id"], p["state"], p["connection"], p["model"]) for p in pads], [("usb:D0D0", "on", "usb", "2dc8:2066")])
        self.assertEqual(pads[0]["battery"], {"percent": None, "charging": True, "full": False})
        self.assertEqual(self.asked, [])   # its level would read too high
        self.assertEqual(self.known["ports"]["1-10"]["id"], "usb:other")
        self.assertNotIn("usb:D0D0", self.known["levels"])

    def test_a_cable_pad_whose_dongle_is_unknown(self):
        self.dongle("1-10", "8BitDo Ultimate 3C+ Wireless Controller", "A1B2C3D4E5F6", model="2066")
        self.pad("1-10", 71, "event22", "xpad1", model="2066")
        pad = helper.snapshot(self.known, self.levels)["pads"][0]
        self.assertEqual((pad["id"], pad["battery"]["percent"], pad["battery"]["charging"]), ("usb:A1B2C3D4E5F6", None, True))

    def test_batteries_the_kernel_knows(self):
        for status, charging, full in (("Charging", True, False), ("Full", True, True), ("Discharging", False, False)):
            self.write("supply/" + status, status=status, capacity="60")
            self.assertEqual(helper.supply_reading(os.path.join(self.tmp.name, "supply", status)),
                             {"percent": 60, "charging": charging, "full": full})

    def test_a_silent_pad_is_left_alone(self):
        self.dongle("1-9", "8BitDo Ultimate 3C+ Wireless Controller", "D1D1")
        self.pad("1-9", 58, "event12", "xpad0")
        for _ in range(6):
            self.assertIsNone(helper.snapshot(self.known, self.levels)["pads"][0]["battery"])
        self.assertEqual(len(self.asked), helper.MAX_FAILURES)
        self.assertFalse(self.levels.unanswered())

    def test_motherboard_led_controller_is_not_a_pad(self):
        self.write("devices/usb1/1-11/input/input18", name="ASRock LED Controller", capabilities__key=ASROCK_KEYS,
                   capabilities__abs="100000301ff", event10="")
        self.link("class/input/input18", "devices/usb1/1-11/input/input18")
        self.assertEqual(helper.snapshot(self.known, self.levels)["pads"], [])

    def test_damaged_state_file(self):
        self.write("state", **{"known.json": '{"ports": [1], "levels": {"a": 900, "b": "x", "c": 7}, "pads": {"a": 1, "b": "usb:c"}}'})
        self.assertEqual(helper.load_known(), {"ports": {}, "levels": {"c": 7}, "pads": {"b": "usb:c"}})

    def test_state_is_private_and_bounded(self):
        folder = os.path.dirname(helper.STATE)
        os.makedirs(folder, mode=0o755)
        self.write("state", **{"known.json": '{"levels": {"a": 5}}'})
        os.chmod(helper.STATE, 0o644)
        os.symlink("/dev/null", helper.STATE + ".tmp")   # the old, guessable name is no longer used
        known = helper.load_known()
        self.assertEqual(known["levels"], {"a": 5})
        helper.save_known(known)
        self.assertEqual(stat.S_IMODE(os.stat(folder).st_mode), 0o700)
        self.assertEqual(stat.S_IMODE(os.stat(helper.STATE).st_mode), 0o600)
        self.assertEqual(sorted(os.listdir(folder)), ["known.json", "known.json.tmp"])   # nothing staged is left
        self.assertEqual(helper.load_known(), known)

        empty = {"ports": {}, "levels": {}, "pads": {}}
        for text in ('{"levels": {"a": 5}}' + " " * helper.STATE_LIMIT, "[" * 60000):
            self.write("state", **{"known.json": text})
            self.assertEqual(helper.load_known(), empty)
        os.unlink(helper.STATE)
        os.symlink("/dev/zero", helper.STATE)
        self.assertEqual(helper.load_known(), empty)

    def stand_in(self, number, event, keys):
        """/dev/null plays the event node: its sysfs entry says which device is behind it."""
        base = "devices/pci/input/input%d" % number
        self.write(base, capabilities__key=keys, capabilities__abs="3003f")
        self.write(base + "/" + event, dev="1:3")
        link = os.path.join(self.tmp.name, "dev", "char", "1:3")
        if os.path.lexists(link):
            os.unlink(link)
        self.link("dev/char/1:3", base + "/" + event)
        helper.DEV = os.path.join(self.tmp.name, "nodes")
        if not os.path.lexists(os.path.join(helper.DEV, event)):
            os.makedirs(helper.DEV, exist_ok=True)
            os.symlink("/dev/null", os.path.join(helper.DEV, event))

    def test_a_reused_event_number_is_refused(self):
        self.stand_in(58, "event12", XPAD_KEYS)
        os.close(helper.open_pad("input58/event12", os.O_RDONLY))
        self.stand_in(59, "event12", XPAD_KEYS)      # another pad took the number
        with self.assertRaises(OSError):
            helper.open_pad("input58/event12", os.O_RDONLY)
        os.close(helper.open_pad("input59/event12", os.O_RDONLY))
        self.stand_in(60, "event12", ASROCK_KEYS)    # right name, but not a pad
        for use in (helper.Pad, helper.rumble, lambda node: helper.open_pad(node, os.O_RDONLY)):
            with self.assertRaises(OSError):
                use("input60/event12")

    def test_the_battery_query_only_goes_to_the_pads_own_channel(self):
        self.dongle("1-9", "8BitDo Ultimate 3C+ Wireless Controller", "D1D1")
        usb = os.path.realpath(os.path.join(self.tmp.name, "devices/usb1/1-9"))
        for name, start in (("hidraw3", b"\x06\xa0\xff\x09\x01"), ("hidraw4", b"\x05\x01\x09\x06\xa1")):
            device = os.path.join(usb, "1-9:1.1", "hidraw", name, "device")
            os.makedirs(device)
            with open(os.path.join(device, "report_descriptor"), "wb") as handle:
                handle.write(start)
        self.assertTrue(helper.is_vendor_channel(os.path.join(usb, "1-9:1.1", "hidraw", "hidraw3"), usb))
        self.assertFalse(helper.is_vendor_channel(os.path.join(usb, "1-9:1.1", "hidraw", "hidraw4"), usb))
        self.assertFalse(helper.is_vendor_channel(os.path.join(usb, "1-9:1.1", "hidraw", "hidraw3"), usb + "0"))

    def test_two_watchers_share_one_battery_query(self):
        self.answer = (44, "0A0B0C0D0E0F")
        self.dongle("1-9", "8BitDo Ultimate 3C+ Wireless Controller", "D1D1")
        self.pad("1-9", 58, "event12", "xpad0")
        pad1 = helper.snapshot(self.known, helper.Levels())["pads"][0]
        pad2 = helper.snapshot(helper.load_known(), helper.Levels())["pads"][0]
        self.assertEqual(pad1["battery"], helper.battery_of(44))
        self.assertEqual(pad2["battery"], helper.battery_of(44))
        self.assertEqual(self.asked, ["input58/event12"])
        self.assertEqual(stat.S_IMODE(os.stat(helper._cache_path()).st_mode), 0o600)

    def test_second_watcher_backs_off_after_other_process_failure(self):
        self.dongle("1-9", "8BitDo Ultimate 3C+ Wireless Controller", "D1D1")
        self.pad("1-9", 58, "event12", "xpad0")
        usb = os.path.realpath(os.path.join(self.tmp.name, "devices/usb1/1-9"))
        lock_path = helper._cache_path()
        os.makedirs(os.path.dirname(lock_path), mode=0o700, exist_ok=True)
        with open(lock_path, "w") as handle:
            json.dump({
                usb: {
                    "node": "input58/event12",
                    "level": None,
                    "serial": "",
                    "at": time.monotonic(),
                    "failures": 1,
                    "pid": -1,
                }
            }, handle)
        levels = helper.Levels()
        pad = helper.snapshot(self.known, levels)["pads"][0]
        self.assertIsNone(pad["battery"])
        self.assertEqual(self.asked, [])
        self.assertTrue(levels.unanswered())

    def test_status_lock_refuses_symlink(self):
        self.answer = (44, "0A0B0C0D0E0F")
        self.dongle("1-9", "8BitDo Ultimate 3C+ Wireless Controller", "D1D1")
        self.pad("1-9", 58, "event12", "xpad0")
        lock_path = helper._cache_path()
        os.makedirs(os.path.dirname(lock_path), mode=0o700, exist_ok=True)
        os.symlink("/dev/null", lock_path)
        pad = helper.snapshot(self.known, self.levels)["pads"][0]
        self.assertEqual(pad["battery"], helper.battery_of(44))
        self.assertTrue(os.path.islink(lock_path))
        self.assertEqual(os.readlink(lock_path), "/dev/null")


class Input(unittest.TestCase):
    def pad(self, names, ranges):
        pad = helper.Pad.__new__(helper.Pad)
        pad.names, pad.ranges = names, ranges
        return pad

    def test_axes(self):
        pad = self.pad({0: "lx", 2: "lt", 16: "hx"}, {0: (-32768, 32767), 2: (0, 255), 16: (-1, 1)})
        self.assertEqual(pad.axis(0, 32767), ("lx", 1.0))
        self.assertEqual(pad.axis(2, 0), ("lt", 0.0))
        self.assertEqual(pad.axis(16, -1), ("hx", -1))
        self.assertIsNone(pad.axis(40, 1))

    def test_only_event_nodes_and_xpad_lights(self):
        for node in ("../mem", "event", "js0", "event12", "input1/../event1", "input1/event1/x", "input1/mem"):
            with self.assertRaises(OSError):
                helper.Pad(node)
        self.assertEqual(helper.light("input3::capslock", "1"), 2)
        self.assertEqual(helper.light("xpad0", "9"), 2)

    def test_only_pad_buttons_leave_the_helper(self):
        sent, batches = [], [[(1, 30, 1), (1, 0x130, 1), (1, 272, 1)], [(1, 28, 1), (1, 167, 1), (1, 0x130, 0)]]

        class Fake:
            fd = os.open(os.devnull, os.O_RDONLY)
            keys = axes = staticmethod(dict)

            def read(self):
                if not batches:
                    raise OSError
                return batches.pop(0)

        pad, emit = helper.Pad, helper.emit
        helper.Pad, helper.emit = lambda node: Fake(), lambda value: sent.append(dict(value, k=dict(value.get("k", {}))))
        try:
            helper.events("input58/event12")
        finally:
            helper.Pad, helper.emit = pad, emit
            os.close(Fake.fd)
        self.assertEqual([line["k"] for line in sent if line["k"]], [{"304": 1}, {"167": 1, "304": 0}])
        for code in (1, 28, 30, 57, 113, 194, 272, 0x14A):   # keys, mouse buttons, touch
            self.assertNotIn(code, helper.PAD_BUTTONS)

    def test_status_reply(self):
        reply = bytes.fromhex("02050000c0002e00480b2e0000000000000066" "20002c66").ljust(64, b"\0")  # from a 3C+
        self.assertEqual(helper.status_level(reply), 44)
        self.assertIsNone(helper.status_level(helper.STATUS_QUERY))
        self.assertIsNone(helper.status_level(reply[:20]))
        self.assertIsNone(helper.status_level(reply[:21] + b"\xff" + reply[22:]))
        # The same pad by cable: same layout, with its serial number in it.
        wired = bytes.fromhex("02050000c0002e00a4152e000000000000006620006266000000a1b2c3d4e5f6").ljust(64, b"\0")
        self.assertEqual((helper.status_level(wired), helper.status_serial(wired)), (98, "A1B2C3D4E5F6"))
        self.assertEqual(helper.status_serial(reply), "")

    def test_effect_matches_the_kernel_struct(self):
        self.assertEqual(struct.calcsize("HhHHHHHxxHH28x"), 48)
        self.assertEqual(helper.EVENT.size, 24)


if __name__ == "__main__":
    unittest.main()

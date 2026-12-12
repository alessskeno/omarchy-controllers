// node tests/model.test.js
const assert = require("assert")
const fs = require("fs")
const path = require("path")
const M = require("../" + require("../manifest.json").version + "/Model.js")
const L = require("../" + require("../manifest.json").version + "/Layouts.js")

// Markup, control characters and leading dashes never reach a tooltip or notification.
assert.strictEqual(M.cleanName('<img src="https://example.invalid/t">Pad'), 'img src="https://example.invalid/t" Pad'.slice(0, 40).trim())
assert.ok(!/[<>&]/.test(M.cleanName("<b>a</b>&amp;")))
assert.strictEqual(M.cleanName("--exec rm"), "exec rm")
assert.strictEqual(M.cleanName("a\n‮b"), "a b")
assert.strictEqual(M.cleanName("x".repeat(100)).length, 40)
assert.strictEqual(M.nameOf({ id: "1", name: "<i>" }, {}), "i")
assert.strictEqual(M.nameOf({ id: "1", name: "" }, {}), "?")

// Twins get numbers that don't depend on which one woke first.
const a = { id: "usb:A", name: "8BitDo", state: "on" }
const b = { id: "usb:B", name: "8BitDo", state: "asleep" }
assert.deepStrictEqual(M.labelPads([b, a], {}), { "usb:A": "8BitDo #1", "usb:B": "8BitDo #2" })
assert.deepStrictEqual(M.labelPads([a, b], { "usb:B": "Siyah" }), { "usb:A": "8BitDo", "usb:B": "Siyah" })

const on = (p) => Object.assign({}, p, { state: "on" })
const off = (p) => Object.assign({}, p, { state: "asleep" })
assert.deepStrictEqual(M.changes([a, b], [off(a), on(b)]), [{ id: "usb:A", event: "off" }, { id: "usb:B", event: "on" }])
assert.deepStrictEqual(M.changes([a, b], []), [{ id: "usb:A", event: "gone" }])
assert.deepStrictEqual(M.changes([a, b], [a, b]), [])

// xpad sends the X button as 307 and Y as 308; Sony uses 307 for the top button.
assert.deepStrictEqual(M.pressed({ 307: 1, 304: 0 }, {}, "8bitdo"), ["X"])
assert.deepStrictEqual(M.pressed({ 308: 1 }, {}, "8bitdo"), ["Y"])
assert.deepStrictEqual(M.pressed({ 307: 1 }, {}, "playstation"), ["△"])
assert.strictEqual(M.faces("8bitdo").west[0], 307)
assert.deepStrictEqual(M.pressed({ 305: 1 }, {}, "8bitdo", L.layoutFor("2dc8:6006").faces), ["B"])
assert.deepStrictEqual(M.pressed({ 549: 1 }, {}, "xbox"), ["P1"])
assert.deepStrictEqual(M.pressed({ 706: 1, 316: 1 }, {}, "playstation"), ["PS", "Back L"])
assert.deepStrictEqual(M.pressed({ 310: 1 }, { rt: 0.9, lt: 0.2, hy: -1 }, "8bitdo"), ["LB", "RT", "↑"])

assert.strictEqual(M.batteryGlyph(null), "\u{F0091}")
assert.strictEqual(M.batteryGlyph(50, false), "\u{F007E}")
assert.strictEqual(M.batteryGlyph(100, false), "\u{F0079}")
assert.strictEqual(M.batteryGlyph(50, true), "\u{F0084}")
assert.strictEqual(M.batteryGlyph(null, true), "\u{F0084}")
assert.ok(M.isLow({ percent: 10, charging: false }) && !M.isLow({ percent: 10, charging: true }) && !M.isLow(null))

// Drawings: the right side is the left one flipped, and every label has its button.
assert.strictEqual(L.mirror("M 10 1 C 20 -2.5, 30 3, 40 4 Z", 155), "M 145 1 C 135 -2.5, 125 3, 115 4 Z")
assert.strictEqual(L.layoutFor("2dc8:2069").width, 155)
assert.strictEqual(L.layoutFor("2dc8:2066"), L.layoutFor("2dc8:2069"))   // the same pad on its cable
assert.strictEqual(L.layoutFor("1234:5678"), L.GENERIC)
for (const layout of [L.GENERIC].concat(Object.values(L.LAYOUTS))) {
  assert.deepStrictEqual(layout.pieces.filter((p) => p.axis).map((p) => p.axis), ["lt", "rt"])
  assert.deepStrictEqual(layout.pieces.filter((p) => p.code && p.at && !p.extra).map((p) => p.code), [310, 311])
  for (const code of [314, 315, 316]) assert.strictEqual(layout.round.filter((b) => b.code === code).length, 1)
  for (const b of layout.round) assert.ok(b.r > 0 || (b.w > 0 && b.h > 0))
  // Everything a pad asks to be taught is pointed out in one of its drawings.
  const drawn = layout.pieces.concat(layout.back ? layout.back.pieces : []).map((p) => p.extra)
  for (const extra of layout.extras) assert.ok(drawn.includes(extra), extra)
  const all = [layout].concat(layout.back || [])
  for (const side of all) for (const d of [side.outline].concat(side.lines, side.pieces.map((p) => p.d))) {
    assert.ok(/^M [-MLCZ\d., ]+$/.test(d), d)
    if (!side.lines.includes(d)) assert.ok(d.endsWith(" Z"), d)   // only plain lines may stay open
    assert.ok(!/NaN|Infinity/.test(d), d)
    for (const [, x] of d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)) assert.ok(x >= 0 && x <= layout.width, d)
  }
}

// The helper passes on every button that the panel has a name for.
const source = fs.readFileSync(path.join(__dirname, "..", "bin", "controllers"), "utf8")
const spans = [...source.match(/PAD_BUTTONS = .*/)[0].replace("BTN_JOYSTICK", "0x120").matchAll(/range\((\w+), (\w+)\)/g)]
assert.strictEqual(spans.length, 4)
for (const brand of ["playstation", "xbox", "nintendo", "8bitdo", "other"])
  for (const code of Object.keys(M.labels(brand)).map(Number))
    assert.ok(code === 167 || spans.some(([, from, to]) => code >= Number(from) && code < Number(to)), brand + " " + code)

// Every body is the same on both sides and stays inside its box.
for (const layout of Object.values(L.LAYOUTS)) {
  const ends = layout.outline.slice(2, -2).split(" C ").map((c) => c.split(" ").slice(-2).map(Number))
  const has = (x, y) => ends.some((p) => Math.abs(p[0] - x) < 0.02 && p[1] === y)
  for (const [x, y] of ends) assert.ok(has(layout.width - x, y) && y >= 0 && y <= layout.height, layout.width + ": " + x + " " + y)
  assert.ok(ends.some((p) => p[1] === layout.height))
}

// Every language has every string, with the same placeholders.
const dir = path.join(__dirname, "..", "i18n")
const load = (f) => JSON.parse(fs.readFileSync(path.join(dir, f)))
const marks = (v) => [...new Set((typeof v === "string" ? v : v.other).match(/%\d/g) || [])].sort().join()
const en = load("en.json")
for (const f of fs.readdirSync(dir)) {
  const other = load(f)
  assert.deepStrictEqual(Object.keys(other).sort(), Object.keys(en).sort(), f)
  for (const k in en) assert.strictEqual(marks(other[k]), marks(en[k]), f + " " + k)
}
console.log("model ok")

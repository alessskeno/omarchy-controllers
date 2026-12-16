// Names, button labels and state changes. Plain functions, no QML, so
// `node tests/model.test.js` can check them.

// Names come from devices, from Bluetooth and from the rename field, and end up
// in tooltips and notifications, which may read markup. "-" first would read as
// an option to the notification command.
function cleanName(value) {
  return String(value === undefined || value === null ? "" : value)
    .replace(/[\u0000-\u001f\u007f-\u009f‎‏‪-‮⁦-⁩<>&]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s-]+/, "")
    .trim()
    .slice(0, 40)
}

function nameOf(device, names) {
  return cleanName(names && names[device.id]) || cleanName(device.name) || "?"
}

// Pads of the same model are told apart by a number until they get a nickname.
function labelPads(pads, names) {
  var totals = {}
  var seen = {}
  var sorted = pads.slice().sort(function(a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0 })
  sorted.forEach(function(pad) { var n = nameOf(pad, names); totals[n] = (totals[n] || 0) + 1 })
  var labels = {}
  sorted.forEach(function(pad) {
    var n = nameOf(pad, names)
    seen[n] = (seen[n] || 0) + 1
    labels[pad.id] = totals[n] > 1 ? n + " #" + seen[n] : n
  })
  return labels
}

function byId(list, id) {
  for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]
  return null
}

// What happened to the pads between two snapshots: on, off or unplugged.
function changes(before, after) {
  var out = []
  after.forEach(function(pad) {
    var was = byId(before, pad.id)
    if (pad.state === "on" && (!was || was.state !== "on")) out.push({ id: pad.id, event: "on" })
    if (pad.state !== "on" && was && was.state === "on") out.push({ id: pad.id, event: "off" })
  })
  before.forEach(function(pad) {
    if (pad.state === "on" && !byId(after, pad.id)) out.push({ id: pad.id, event: "gone" })
  })
  return out
}

// ---------------------------------------------------------------- buttons

// Linux reports the Xbox X button as 307 and Y as 308. Sony and Nintendo
// drivers use the same codes by position instead: 307 is the top button.
function faces(brand) {
  if (brand === "playstation") return { south: [304, "✕"], east: [305, "○"], north: [307, "△"], west: [308, "□"] }
  if (brand === "nintendo") return { south: [304, "B"], east: [305, "A"], north: [307, "X"], west: [308, "Y"] }
  return { south: [304, "A"], east: [305, "B"], north: [308, "Y"], west: [307, "X"] }
}

function labels(brand, order) {
  var f = order || faces(brand)
  var out = { 310: "LB", 311: "RB", 312: "LT", 313: "RT", 314: "−", 315: "+", 316: "Home", 317: "LS", 318: "RS",
    544: "↑", 545: "↓", 546: "←", 547: "→",
    167: "Share", 548: "L4", 549: "R4", 550: "L5", 551: "R5" }   // Share and the paddles, by the kernel's names
  if (brand === "playstation") { out[310] = "L1"; out[311] = "R1"; out[312] = "L2"; out[313] = "R2"; out[314] = "Create"; out[315] = "Options"; out[317] = "L3"; out[318] = "R3"; out[316] = "PS"
    out[704] = "Fn L"; out[705] = "Fn R"; out[706] = "Back L"; out[707] = "Back R" }   // DualSense Edge
  if (brand === "nintendo") { out[310] = "L"; out[311] = "R"; out[312] = "ZL"; out[313] = "ZR"; out[309] = "Capture" }
  if (brand === "xbox") { out[314] = "View"; out[315] = "Menu"; out[316] = "Xbox"
    out[549] = "P1"; out[551] = "P2"; out[548] = "P3"; out[550] = "P4" }   // Elite paddles, as Microsoft numbers them
  if (brand === "8bitdo") { out[306] = "L4"; out[309] = "R4" }
  for (var side in f) out[f[side][0]] = f[side][1]
  return out
}

// Labels of everything held right now, in a steady order.
function pressed(keys, axes, brand, order) {
  var names = labels(brand, order)
  var out = []
  function add(name) { if (name && out.indexOf(name) < 0) out.push(name) }
  Object.keys(keys).map(Number).sort(function(a, b) { return a - b }).forEach(function(code) {
    if (keys[code] === 1) add(names[code] || "#" + code)
  })
  if ((axes.lt || 0) > 0.5) add(names[312])
  if ((axes.rt || 0) > 0.5) add(names[313])
  if ((axes.hy || 0) < 0) add(names[544])
  if ((axes.hy || 0) > 0) add(names[545])
  if ((axes.hx || 0) < 0) add(names[546])
  if ((axes.hx || 0) > 0) add(names[547])
  return out
}

// ----------------------------------------------------------------- glyphs

var PAD_GLYPH = "\u{F05BA}"
function batteryGlyph(percent, charging) {
  if (charging) return "\u{F0084}"
  if (percent === null || percent === undefined) return "\u{F0091}"
  if (percent >= 95) return "\u{F0079}"
  if (percent < 5) return "\u{F008E}"
  return String.fromCodePoint(0xF007A + Math.max(0, Math.min(8, Math.round(percent / 10) - 1)))
}

var LOW = 15

function isLow(battery) {
  return !!battery && typeof battery.percent === "number" && !battery.charging && battery.percent <= LOW
}

if (typeof module !== "undefined") {
  module.exports = {
    cleanName: cleanName, nameOf: nameOf, labelPads: labelPads, changes: changes, faces: faces,
    labels: labels, pressed: pressed, batteryGlyph: batteryGlyph, isLow: isLow
  }
}

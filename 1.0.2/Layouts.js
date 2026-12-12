// What each controller looks like, in millimetres, for ControllerMap.qml to
// draw. A pad is found by its USB id; one without a drawing of its own gets
// GENERIC. Adding a controller means adding an entry to LAYOUTS.
//
//   width, height   the body; y = 0 is its top edge
//   above           room over the body for the shoulder buttons, seen from above
//   outline         SVG path of the body
//   lines           SVG paths that are only drawn
//   pieces          buttons with a shape of their own: path d, the label's
//                   centre `at`, and one of
//                     code   Linux button code
//                     axis   "lt" or "rt": fills from `from` up to `to`
//                     extra  one of `extras`, with a code if some modes report it
//                   `beside` says the label sits next to the button, not on it
//   sticks, dpad, face   by centre and size; dpad.split draws four keys
//   faces           which code and letter sits where, if the brand's usual order
//                   (Model.js) is wrong for this pad
//   round           other buttons by centre, with r, or w and h
//   extras          buttons that send only what the pad itself maps to them
//   back            the far side, seen through the pad so left stays left
//
// Paths use absolute M, L, C and Z only, so mirror() can flip them.

function mirror(path, width) {
  return path.replace(/(-?[\d.]+) (-?[\d.]+)/g, function(pair, x, y) {
    return Math.round((width - x) * 100) / 100 + " " + y
  })
}

// Left-hand pieces plus the same ones on the right, under their right-hand names.
function bothSides(pieces, width) {
  var right = { 310: 311, 306: 309, 704: 705, lt: "rt", L4: "R4", PL: "PR" }
  return pieces.concat(pieces.map(function(piece) {
    var other = { d: mirror(piece.d, width) }
    for (var key in piece) if (key !== "d") other[key] = piece[key]
    if (piece.at) other.at = [width - piece.at[0], piece.at[1]]
    if (piece.code) other.code = right[piece.code]
    if (piece.axis) other.axis = right[piece.axis]
    if (piece.extra) other.extra = right[piece.extra]
    return other
  }))
}

function moved(pieces, dx) {
  return pieces.map(function(piece) {
    var copy = {}
    for (var key in piece) copy[key] = piece[key]
    copy.d = mirror(mirror(piece.d, 0), dx)
    if (piece.at) copy.at = [piece.at[0] + dx, piece.at[1]]
    return copy
  })
}

// A trigger over a bumper between x1 and x2, the bumper's outer end following
// the shoulder of the body down by `drop`.
function shoulder(x1, x2, drop) {
  var w = x2 - x1
  function n(value) { return Math.round(value * 100) / 100 }
  function at(points) { return points.map(function(p) { return n(p[0]) + " " + n(p[1]) }).join(" ") }
  var end = -2.5 + drop
  return [
    { axis: "lt", from: -10.7, to: -23.5, at: [n(x1 + w * 0.42), -16.6],
      d: "M " + at([[x1 + 1.5, -10.7]]) + " L " + at([[x2 - w * 0.16 - 1.5, -10.7]])
        + " C " + at([[x2 - w * 0.16 - 0.5, -10.7], [x2 - w * 0.16, -11.2], [x2 - w * 0.16, -12.2]]) + " L " + at([[x2 - w * 0.16, -17]])
        + " C " + at([[x2 - w * 0.16, -21], [x1 + w * 0.62, -23.5], [x1 + w * 0.42, -23.5]])
        + " C " + at([[x1 + w * 0.2, -23.5], [x1, -21], [x1, -17]]) + " L " + at([[x1, -12.2]])
        + " C " + at([[x1, -11.2], [x1 + 0.5, -10.7], [x1 + 1.5, -10.7]]) + " Z" },
    { code: 310, at: [n(x1 + w * 0.42), -6],
      d: "M " + at([[x2 - 1.2, -2.5]]) + " L " + at([[x1 + w * 0.75, -2.5]])
        + " C " + at([[x1 + w * 0.5, -2.5], [x1 + w * 0.25, end - drop * 0.75], [x1 + 2.6, end]])
        + " C " + at([[x1 + 1.4, end + 0.9], [x1, end + 0.4], [x1, end - 1.2]]) + " L " + at([[x1, -6.7]])
        + " C " + at([[x1, -8.6], [x1 + 1, -9.5], [x1 + 2.8, -9.5]]) + " L " + at([[x2 - 1.5, -9.5]])
        + " C " + at([[x2 - 0.5, -9.5], [x2, -9], [x2, -8]]) + " L " + at([[x2, -3.9]])
        + " C " + at([[x2, -3], [x2 - 0.4, -2.5], [x2 - 1.2, -2.5]]) + " Z" }
  ]
}

// ---------------------------------------------------------------- outlines
//
// The right half of each body, clockwise from the middle of its top edge to the
// middle of its underside: [millimetres from the middle, y], with a 1 where the
// line has a corner. Measured on the makers' front views, as were the button
// positions, to about a millimetre. The raised ends of the top
// edge are the shoulder buttons that show from the front.

var HALVES = {
  ultimate3c: [[0, 1.6], [26.8, 1.7, 1], [29, 0.2], [33, 0], [41, 0.6], [48, 2.1], [53.4, 4], [56.4, 6], [57.8, 8.8, 1],
    [61, 12.7], [65.7, 20], [68.9, 30], [71.2, 40], [74.8, 60], [77.1, 74], [77.4, 82], [76.2, 91], [72.2, 99.5], [67, 103.7], [61.5, 105.7, 1],
    [55, 99.8], [45, 86.9], [38, 78], [33, 74.3], [27, 72.9], [20, 72.8], [0, 72.8]],
  ultimate2c: [[0, 1.9], [28, 2.2, 1], [30.2, 0.5], [35, 0], [43, 0.7], [50, 2.4], [55, 5], [57.8, 7.3], [58.8, 9, 1],
    [62, 12.6], [66.3, 20], [69.2, 30], [71.6, 50], [73.3, 68], [73.4, 80], [71.4, 90.5], [67.5, 97.2], [62, 101.4], [55.7, 103.8, 1],
    [50, 97.8], [45, 90.6], [39.4, 80.5], [35.2, 74.6], [30.5, 72.4], [24, 72], [0, 72]],
  pro2: [[0, 1.7], [26, 1.7, 1], [28, 0.2], [32, 0], [40, 0], [47, 0.8], [53, 2.4], [57.6, 5.6], [59.3, 7.8, 1],
    [62.8, 10.6], [66.4, 15], [69.4, 20.5], [72.2, 30], [74, 40], [75.8, 58], [76.7, 72], [76.4, 82], [74.4, 90.2], [70.6, 96], [65, 99.8], [59.5, 100.7], [54, 98.5], [49.6, 94],
    [45.6, 84], [42, 75.3], [38, 68.4], [34, 64], [29.8, 61.4, 1], [25.8, 62.8], [21.5, 63.1], [15.5, 61.4], [9, 55.9, 1], [0, 55.9]],
  dualsense: [[0, 1.5], [18, 2], [31, 3.4], [38.8, 4.2, 1], [39.4, 1.2, 1], [45, 0], [50.5, 0.5], [55.4, 2], [59.8, 5.2, 1], [60.6, 7.9, 1], [62.4, 8.8],
    [66.2, 15], [68.4, 20.5], [72.1, 30], [74.9, 40], [77.2, 50], [79.2, 64], [79.9, 77], [78.6, 90], [76.6, 97], [73, 102.6], [67.6, 104.8, 1], [58.4, 106.2, 1],
    [55, 99.5], [50, 87.2], [45, 77], [40.5, 71.3], [36, 69], [31.5, 68.5], [25, 69.3], [18, 69.4], [0, 69.4]],
  dualsenseEdge: [[0, 0.9], [18, 1.4], [35.5, 2.5, 1], [38.8, 0.6], [42, 0], [46, 0.2], [51, 1], [55.4, 2.2], [59, 4, 1],
    [62.6, 7.8], [66.6, 15], [68.8, 20.5], [72.5, 30], [75.3, 40], [77.3, 50], [79.4, 66], [79.9, 79], [78.7, 92], [76.4, 100.6], [73, 106.6], [68.5, 110.2], [64, 111.3, 1],
    [59.5, 108.4], [55, 103.6], [50, 93.7], [45, 79.6], [42, 73.8], [38.5, 71.2], [33, 70.8], [0, 70.8]],
  dualshock4: [[0, 5.9], [35, 6, 1], [38.2, 4.2, 1], [38.8, 1.8], [43, 0.6], [49, 0.1], [55, 0.8], [58.4, 2.2], [59.2, 4.2, 1],
    [61.6, 5.8], [64.2, 10], [67.2, 15.2], [69.6, 20.5], [72.3, 30], [74.9, 40], [77.2, 50], [79.8, 64], [80.9, 78], [79.6, 90], [76, 97], [71, 101.2], [64.5, 102.9], [59, 101.6], [54.4, 98.6], [50, 93.4],
    [45, 83.2], [40, 70.4], [37.8, 66.6, 1], [35.6, 66.4, 1], [31, 69], [25.6, 70], [20, 69], [14.4, 65.7, 1], [0, 65.7]],
  xboxSeries: [[0, 3.1], [23.8, 3.1, 1], [26.4, 1.1], [29.2, 0], [35, 0.4], [42, 1.9], [47, 4.1], [51, 7.5], [53.6, 11.8, 1],
    [56.2, 15], [58.8, 20.5], [62.6, 30], [66.3, 40], [69.7, 50], [72.7, 60], [75.6, 73], [76.9, 85], [75.8, 94.5], [73, 100.2], [67.8, 105], [61.3, 107.5, 1],
    [55, 102.4], [45, 90.9], [39.2, 83.5], [34.6, 79.5], [29.5, 77.4], [24, 77], [0, 77]],
  xboxOne: [[0, 3.5], [21.4, 3.5, 1], [24.6, 1.8], [28.6, 0.3], [32, 0.2], [37, 1.3], [43, 3.2], [48, 5.4], [51.8, 8], [53.7, 11.8, 1],
    [56.9, 15.2], [59.9, 20.5], [63.7, 30], [67.1, 40], [70.5, 50], [73.3, 60], [75.8, 72], [76.9, 84], [75.8, 94], [73, 100.4], [68.4, 105], [61.6, 108.2, 1],
    [55, 103.9], [45, 91.5], [39.6, 85], [35, 80.7], [30.5, 78.5], [25.5, 77.8], [0, 77.8]],
  xboxElite2: [[0, 3.1], [21.3, 3.2, 1], [24.5, 1.8], [28, 0.2], [31, 0], [36, 1], [42, 2.6], [47, 4.6], [51.4, 7.4], [54, 11.8, 1],
    [57.2, 15.2], [60.5, 20.5], [64.2, 30], [67.8, 40], [71, 50], [73.8, 60], [76.3, 71], [77.4, 82], [76.7, 92.5], [73.5, 100.2], [68.6, 105], [61.6, 108.5, 1],
    [55, 104], [45, 91.8], [39.5, 85.2], [35, 80.9], [30.8, 78.9], [26, 78.3], [0, 78.3]],
  switch2Pro: [[0, 1.9], [12, 2], [21.6, 2.6, 1], [25, 1.1], [29.5, 0], [35, 0.4], [42, 1.4], [48, 3.3], [53, 6.4], [56.5, 10.2], [57.7, 12.6, 1],
    [60.6, 16.2], [62.4, 20.5], [65, 30], [68.9, 50], [72.3, 70], [73.9, 84], [73.1, 94], [70.2, 100.4], [65.8, 103.8], [60, 105.4], [54.6, 104], [50, 100],
    [45, 91.8], [40.2, 82.2], [37.4, 77], [34.5, 75], [30, 74.6], [0, 74.6]]
}

// A smooth closed line through the points of a half and their mirror images.
function body(width, half) {
  var points = half.concat(half.slice(1, -1).reverse().map(function(p) { return [-p[0], p[1], p[2]] }))
  function at(i) { return points[(i + points.length) % points.length] }
  function gap(a, b) { return Math.hypot(b[0] - a[0], b[1] - a[1]) }
  function n(value) { return Math.round(value * 100) / 100 }
  // Rounding a curve must not push it out of the box it is drawn in.
  function xy(p) { return n(Math.min(width, Math.max(0, p[0] + width / 2))) + " " + n(Math.max(0, p[1])) }
  // The control point beside points[i], a third of the way towards its neighbour.
  function handle(i, side) {
    var p = at(i), to = at(i + side), reach = gap(p, to) / 3
    if (p[2]) return [p[0] + (to[0] - p[0]) / 3, p[1] + (to[1] - p[1]) / 3]
    var before = at(i - 1), after = at(i + 1), d1 = gap(before, p), d2 = gap(p, after)
    var slope = [0, 1].map(function(k) {
      return ((p[k] - before[k]) / d1 * d2 + (after[k] - p[k]) / d2 * d1) / (d1 + d2)
    })
    if (p[1] === before[1] || p[1] === after[1]) slope[1] = 0   // a level stretch stays level
    var size = Math.hypot(slope[0], slope[1])
    return [p[0] + slope[0] / size * reach * side, p[1] + slope[1] / size * reach * side]
  }
  var d = "M " + xy(at(0))
  for (var i = 0; i < points.length; i++)
    d += " C " + [handle(i, 1), handle(i + 1, -1), at(i + 1)].map(xy).join(" ")
  return d + " Z"
}

// ------------------------------------------------------------------- 8BitDo
//
// The 3C+ was measured on 8BitDo's own front view, its shoulder and back
// buttons after its photos and manual.

var C_SERIES_SHOULDER = [
  { axis: "lt", from: -10.7, to: -23.5, at: [25.75, -16.6],
    d: "M 17.5 -10.7 L 34 -10.7 C 35 -10.7 35.5 -11.2 35.5 -12.2 L 35.5 -17 C 35.5 -21 31.5 -23.5 25.75 -23.5 C 20 -23.5 16 -21 16 -17 L 16 -12.2 C 16 -11.2 16.5 -10.7 17.5 -10.7 Z" },
  { code: 310, at: [26, -5.1],
    d: "M 48.8 -2.5 L 42.5 -2.5 C 33 -2.5 24.8 -0.4 18.6 5.2 C 17.4 6.2 16 5.6 16 4 L 16 -6.5 C 16 -8.6 17 -9.5 19 -9.5 L 35 -9.5 C 37.4 -9.5 36.6 -7.2 39 -7.2 L 48.8 -7.2 C 49.6 -7.2 50 -6.8 50 -6 L 50 -3.7 C 50 -2.9 49.6 -2.5 48.8 -2.5 Z" },
  { extra: "L4", code: 306, at: [43.6, -10.9],
    d: "M 38.7 -8.4 L 48.5 -8.4 C 49.5 -8.4 50 -8.9 50 -9.9 L 50 -11 C 50 -12.8 49 -13.5 47 -13.5 L 38.7 -13.5 C 37.7 -13.5 37.2 -13 37.2 -12 L 37.2 -9.9 C 37.2 -8.9 37.7 -8.4 38.7 -8.4 Z" }
]

var C_SERIES_BUMPER_EDGE = [
  // The edge of the same bumper that shows from the front.
  { code: 310,
    d: "M 19.7 8.8 C 19.9 7.7 20.3 6.8 21.1 6 C 24.8 2.6 31 0.8 36.5 0.6 C 40.5 0.1 44.5 -0.1 47.4 0.1 C 48.9 0.2 49.8 0.8 50.7 1.7 L 49 2.6 C 38.5 3.3 28.5 5.2 19.7 8.8 Z" }
]

var ULTIMATE_3C = {
  width: 155, height: 105.7, above: 25,
  outline: body(155, HALVES.ultimate3c),
  lines: [],
  pieces: bothSides(C_SERIES_SHOULDER.concat(C_SERIES_BUMPER_EDGE), 155),
  extras: ["L4", "R4", "PL", "PR"],
  sticks: [{ side: "l", x: 35.2, y: 29, r: 12.4, cap: 8.4 }, { side: "r", x: 98.2, y: 53, r: 12.4, cap: 8.4 }],
  dpad: { x: 57, y: 53, reach: 13, arm: 9.6, plate: 15.2 },
  face: { x: 120, y: 29, step: 10.7, r: 5.3 },
  round: [
    { code: 314, x: 57.8, y: 16.2, r: 3.8, icon: "−" },
    { code: 316, x: 77.5, y: 16.2, r: 5.9, icon: "⌂" },
    { code: 315, x: 97.2, y: 16.2, r: 3.8, icon: "+" },
    // Square maps the extra buttons and Star sets turbo, inside the pad itself.
    { x: 67.3, y: 27.5, r: 3.8, icon: "■" },
    { x: 87.7, y: 27.5, r: 3.8, icon: "★" },
    { x: 77.5, y: 27.5, r: 0.8 }
  ],
  back: {
    width: 155, height: 105.7, above: 0,
    outline: body(155, HALVES.ultimate3c),
    lines: bothSides([
      { d: "M 19 14 C 18 17 19.5 18.3 22 18.2 L 30 17.6 C 35 17.2 38 14 38.4 9.5 L 38.6 6.5 C 38.7 4.5 37.5 4 35.5 4 C 28 4 21 7.5 19 14 Z" }
    ], 155).map(function(piece) { return piece.d }),
    pieces: bothSides([
      { extra: "L4", at: [45.5, 13], beside: true,
        d: "M 40.6 1.8 L 49.4 1.8 C 50.8 1.8 51.4 2.6 51.4 4 C 51.4 6.6 50 7.9 47.8 8 L 43 8.2 C 41 8.3 40 7 39.6 4.4 C 39.3 2.6 39.5 1.8 40.6 1.8 Z" },
      { extra: "PL", at: [44.6, 49],
        d: "M 43 42.2 L 51 42 C 52.5 42 53.3 42.8 53.3 44.3 L 53.2 49 C 53.2 52 51 52.6 48.5 53.2 C 45.5 54 44.8 57 43.5 60.5 C 42.3 63.6 40.6 65.6 38.6 65.3 C 35.6 64.8 34.2 60 34.4 55.5 C 34.7 48 37 42.5 43 42.2 Z" }
    ], 155),
    sticks: [], dpad: null, face: null, round: []
  }
}

// Its L4 and R4 report themselves over Bluetooth, but not through the dongle.
var ULTIMATE_2C = {
  width: 147, height: 103.8, above: 25,
  outline: body(147, HALVES.ultimate2c),
  lines: [],
  pieces: bothSides(moved(C_SERIES_SHOULDER, -4), 147),
  extras: ["L4", "R4"],
  sticks: [{ side: "l", x: 29.5, y: 28.5, r: 11.8, cap: 8.4 }, { side: "r", x: 95.5, y: 53, r: 11.8, cap: 8.4 }],
  dpad: { x: 53, y: 53.3, reach: 13, arm: 9.2, plate: 15 },
  face: { x: 118.2, y: 28.7, step: 10.9, r: 5.5 },
  round: [
    { code: 314, x: 54, y: 15.5, r: 3.8, icon: "−" },
    { code: 316, x: 73.6, y: 15.5, r: 5, icon: "⌂" },
    { code: 315, x: 93.5, y: 15.5, r: 3.8, icon: "+" },
    { x: 63, y: 27.3, r: 3.8, icon: "■" },
    { x: 84.2, y: 27.3, r: 3.8, icon: "★" },
    { x: 73.6, y: 27.3, r: 0.8 }
  ],
  back: null
}

// Numbered by position in its D-input mode, with Nintendo's letters.
var PRO_2 = {
  width: 153.6, height: 100.7, above: 25,
  outline: body(153.6, HALVES.pro2),
  lines: [],
  pieces: bothSides(shoulder(18.5, 49, 4.5), 153.6),
  extras: [],
  sticks: [{ side: "l", x: 55.3, y: 48.2, r: 11.2, cap: 8 }, { side: "r", x: 98.3, y: 48.2, r: 11.2, cap: 8 }],
  dpad: { x: 34.7, y: 26, reach: 12.8, arm: 9, plate: 0 },
  face: { x: 119.5, y: 26, step: 11.3, r: 5.4 },
  faces: { south: [305, "B"], east: [304, "A"], north: [307, "X"], west: [308, "Y"] },
  round: [
    { code: 314, x: 69.8, y: 25.5, w: 10.6, h: 3.8, icon: "−" },
    { code: 315, x: 83.8, y: 25.5, w: 10.6, h: 3.8, icon: "+" },
    { x: 34.7, y: 51, r: 3.4, icon: "★" },
    { code: 316, x: 119, y: 51, r: 3.8, icon: "⌂" }
  ],
  back: null
}

// ------------------------------------------------------------- PlayStation

var DUALSENSE = {
  width: 160, height: 106.2, above: 25,
  outline: body(160, HALVES.dualsense),
  lines: ["M 48 3.9 C 49 12 51 22 52.6 29.5 C 53.8 34.2 56 36 60 36 L 100 36 C 104 36 106.2 34.2 107.4 29.5 C 109 22 111 12 112 3.9"],
  pieces: bothSides(shoulder(19, 42, 5), 160),
  extras: [],
  sticks: [{ side: "l", x: 54.6, y: 52.5, r: 12.2, cap: 8.6 }, { side: "r", x: 105.4, y: 52.5, r: 12.2, cap: 8.6 }],
  dpad: { x: 30, y: 30.5, reach: 14, arm: 9.4, plate: 0, split: true },
  face: { x: 130, y: 30.5, step: 11.9, r: 5.7 },
  round: [
    { code: 314, x: 43.6, y: 12.4, w: 4.2, h: 8.6 },
    { code: 315, x: 116.4, y: 12.4, w: 4.2, h: 8.6 },
    { code: 316, x: 80, y: 50.5, r: 4.4, icon: "\u{F0414}" },
    { x: 80, y: 61.5, w: 7, h: 2.6 }
  ],
  back: null
}

var DUALSENSE_EDGE = {
  width: 160, height: 111.3, above: 25,
  outline: body(160, HALVES.dualsenseEdge),
  lines: ["M 48 2.3 C 49.5 12 50.6 20 52 27 C 53.2 31.8 55 33.4 58.5 33.4 L 101.5 33.4 C 105 33.4 106.8 31.8 108 27 C 109.4 20 110.5 12 112 2.3"],
  pieces: bothSides(shoulder(19, 44, 5), 160),
  extras: [],
  sticks: [{ side: "l", x: 54, y: 47, r: 12, cap: 8.6 }, { side: "r", x: 106, y: 47, r: 12, cap: 8.6 }],
  dpad: { x: 30, y: 26.3, reach: 13.6, arm: 9.2, plate: 0, split: true },
  face: { x: 130.2, y: 26.5, step: 11.8, r: 5.5 },
  round: [
    { code: 314, x: 42.6, y: 9, w: 4.2, h: 8 },
    { code: 315, x: 117.4, y: 9, w: 4.2, h: 8 },
    { code: 316, x: 80, y: 47, r: 4.4, icon: "\u{F0414}" },
    { x: 80, y: 57.5, w: 7, h: 2.6 },
    { code: 704, x: 54.6, y: 70, w: 12, h: 5.6, icon: "Fn" },
    { code: 705, x: 105.4, y: 70, w: 12, h: 5.6, icon: "Fn" }
  ],
  back: null
}

var DUALSHOCK_4 = {
  width: 162, height: 102.9, above: 25,
  outline: body(162, HALVES.dualshock4),
  lines: ["M 54.5 6 L 54.5 33.8 C 54.5 35.9 55.4 36.8 57.5 36.8 L 104.5 36.8 C 106.6 36.8 107.5 35.9 107.5 33.8 L 107.5 6"],
  pieces: bothSides(shoulder(20.5, 42.5, 3.5), 162),
  extras: [],
  sticks: [{ side: "l", x: 55.2, y: 53.5, r: 10.6, cap: 7.8 }, { side: "r", x: 106.8, y: 53.5, r: 10.6, cap: 7.8 }],
  dpad: { x: 30.5, y: 30.8, reach: 14, arm: 9.6, plate: 0, split: true },
  face: { x: 131.6, y: 31, step: 12, r: 5.7 },
  round: [
    { code: 314, x: 48, y: 14.8, w: 4.8, h: 9.4 },
    { code: 315, x: 114, y: 14.8, w: 4.8, h: 9.4 },
    { code: 316, x: 81, y: 54.2, r: 4.6, icon: "\u{F0414}" }
  ],
  back: null
}

// -------------------------------------------------------------------- Xbox

var XBOX_SERIES = {
  width: 154, height: 107.5, above: 25,
  outline: body(154, HALVES.xboxSeries),
  lines: [],
  pieces: bothSides(shoulder(22, 50.5, 8), 154),
  extras: [],
  sticks: [{ side: "l", x: 37.4, y: 29.6, r: 11.2, cap: 8 }, { side: "r", x: 97.6, y: 53, r: 11.2, cap: 8 }],
  dpad: { x: 57, y: 54.6, reach: 10.4, arm: 7.4, plate: 12.6 },
  face: { x: 116.8, y: 30, step: 10.5, r: 5.5 },
  round: [
    { code: 314, x: 65.8, y: 29.5, r: 3.5, icon: "⧉" },
    { code: 316, x: 77, y: 13.8, r: 6, icon: "\u{F05B9}" },
    { code: 315, x: 88.2, y: 29.5, r: 3.5, icon: "≡" },
    { code: 167, x: 77, y: 38, w: 8, h: 4.2 }
  ],
  back: null
}

var XBOX_ONE = {
  width: 154, height: 108.2, above: 25,
  outline: body(154, HALVES.xboxOne),
  lines: [],
  pieces: bothSides(shoulder(22, 51, 8.5), 154),
  extras: [],
  sticks: [{ side: "l", x: 37.5, y: 30, r: 12, cap: 8 }, { side: "r", x: 98, y: 53, r: 12, cap: 8 }],
  dpad: { x: 56.8, y: 55.2, reach: 10.6, arm: 7, plate: 12.6 },
  face: { x: 117.4, y: 30, step: 10.5, r: 5.4 },
  round: [
    { code: 314, x: 66, y: 30, r: 3.5, icon: "⧉" },
    { code: 316, x: 77, y: 14, r: 6, icon: "\u{F05B9}" },
    { code: 315, x: 88.4, y: 30, r: 3.5, icon: "≡" }
  ],
  back: null
}

// The four paddles on its back report themselves; the panel names them P1 to P4.
var XBOX_ELITE_2 = {
  width: 155, height: 108.5, above: 25,
  outline: body(155, HALVES.xboxElite2),
  lines: [],
  pieces: bothSides(shoulder(22.5, 52, 8.5), 155),
  extras: [],
  sticks: [{ side: "l", x: 37.4, y: 30, r: 11.6, cap: 8 }, { side: "r", x: 98.4, y: 53.6, r: 11.6, cap: 8 }],
  dpad: { x: 56.8, y: 55.7, reach: 11, arm: 7.6, plate: 13 },
  face: { x: 118.2, y: 30.4, step: 10.7, r: 5.5 },
  round: [
    { code: 314, x: 66.2, y: 30, r: 3.6, icon: "⧉" },
    { code: 316, x: 77.5, y: 14, r: 6, icon: "\u{F05B9}" },
    { code: 315, x: 89, y: 30, r: 3.6, icon: "≡" },
    { x: 77.5, y: 38, w: 8, h: 3.6 }
  ],
  back: null
}

// ---------------------------------------------------------------- Nintendo
//
// Measured on the Switch 2 Pro Controller; the first Pro Controller is laid out
// almost the same and uses this drawing too.

var SWITCH_PRO = {
  width: 148, height: 105.4, above: 25,
  outline: body(148, HALVES.switch2Pro),
  lines: [],
  pieces: bothSides(shoulder(16.5, 48, 7), 148),
  extras: [],
  sticks: [{ side: "l", x: 34, y: 31.6, r: 12.4, cap: 8.2 }, { side: "r", x: 92, y: 52.8, r: 12.4, cap: 8.2 }],
  dpad: { x: 52.5, y: 52.8, reach: 12, arm: 8.4, plate: 0 },
  face: { x: 112.2, y: 31.8, step: 11.2, r: 5.8 },
  round: [
    { code: 314, x: 56.2, y: 20.4, r: 3.7, icon: "−" },
    { code: 315, x: 91.8, y: 20.4, r: 3.7, icon: "+" },
    { code: 309, x: 65, y: 32, r: 3.6, icon: "●" },
    { code: 316, x: 83, y: 32, r: 3.8, icon: "⌂" }
  ],
  back: null
}

// ------------------------------------------------------------- everything else
//
// An Xbox-like pad. Outline adapted from avb7/omarchy-controller (MIT).

var GENERIC = {
  width: 100, height: 55, above: 9.4,
  outline: "M 24 3 C 36 0 64 0 76 3 C 86 5 92 9 94 18 C 97 32 98 46 90 52 C 85 56 79 52 76 47 C 72 42 64 41 50 41 C 36 41 28 42 24 47 C 21 52 15 56 10 52 C 2 46 3 32 6 18 C 8 9 14 5 24 3 Z",
  lines: [],
  pieces: bothSides([
    { axis: "lt", from: -3.6, to: -8.6, at: [21, -6.1],
      d: "M 15 -3.6 L 27 -3.6 C 27.7 -3.6 28 -3.9 28 -4.6 L 28 -7.6 C 28 -8.3 27.7 -8.6 27 -8.6 L 15 -8.6 C 14.3 -8.6 14 -8.3 14 -7.6 L 14 -4.6 C 14 -3.9 14.3 -3.6 15 -3.6 Z" },
    { code: 310, at: [23, -0.6],
      d: "M 15 1.4 L 31 1.4 C 31.7 1.4 32 1.1 32 0.4 L 32 -1.6 C 32 -2.3 31.7 -2.6 31 -2.6 L 15 -2.6 C 14.3 -2.6 14 -2.3 14 -1.6 L 14 0.4 C 14 1.1 14.3 1.4 15 1.4 Z" }
  ], 100),
  extras: [],
  sticks: [{ side: "l", x: 24, y: 18, r: 7, cap: 4.2 }, { side: "r", x: 63, y: 31, r: 7, cap: 4.2 }],
  dpad: { x: 37, y: 31, reach: 6.3, arm: 4.2, plate: 0 },
  face: { x: 76, y: 18, step: 6.8, r: 3.2 },
  round: [
    { code: 314, x: 41, y: 13.5, r: 1.9, caption: true },
    { code: 316, x: 50, y: 13.5, r: 2.7, caption: true },
    { code: 315, x: 59, y: 13.5, r: 1.9, caption: true }
  ],
  back: null
}

// USB and Bluetooth ids, after SDL's usb_ids.h and the kernel's drivers. Left out
// on purpose: 2dc8:3106, which two 8BitDo pads of different shape share, and
// 045e:028e, the Xbox 360 id that most other brands borrow.
var LAYOUTS = {
  "2dc8:2069": ULTIMATE_3C, "2dc8:2066": ULTIMATE_3C,   // on its dongle, on a cable
  "2dc8:310a": ULTIMATE_2C, "2dc8:301b": ULTIMATE_2C, "2dc8:301c": ULTIMATE_2C,
  "2dc8:6003": PRO_2, "2dc8:6006": PRO_2,
  "054c:0ce6": DUALSENSE,
  "054c:0df2": DUALSENSE_EDGE,
  "054c:05c4": DUALSHOCK_4, "054c:09cc": DUALSHOCK_4, "054c:0ba0": DUALSHOCK_4,
  "045e:0b12": XBOX_SERIES, "045e:0b13": XBOX_SERIES,
  "045e:02d1": XBOX_ONE, "045e:02dd": XBOX_ONE, "045e:02ea": XBOX_ONE, "045e:02e0": XBOX_ONE, "045e:02fd": XBOX_ONE, "045e:0b20": XBOX_ONE,
  "045e:0b00": XBOX_ELITE_2, "045e:0b05": XBOX_ELITE_2, "045e:0b22": XBOX_ELITE_2,
  "057e:2009": SWITCH_PRO, "057e:2069": SWITCH_PRO
}

function layoutFor(model) { return LAYOUTS[model] || GENERIC }

if (typeof module !== "undefined") {
  module.exports = { mirror: mirror, moved: moved, bothSides: bothSides, layoutFor: layoutFor, LAYOUTS: LAYOUTS, GENERIC: GENERIC }
}

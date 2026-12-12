// Draws a controller from its layout (Layouts.js) and lights up what is
// pressed. Only draws: the panel hands it the live state.

import QtQuick
import QtQuick.Shapes
import qs.Commons
import qs.Commons as Commons
import "Layouts.js" as Layouts
import "Model.js" as Model

Item {
  id: map

  property var layout: Layouts.GENERIC
  property string brand: "other"
  property var keys: ({})       // { "<linux code>": 0 | 1 }
  property var axes: ({})       // lx ly rx ry hx hy in -1..1, lt rt in 0..1
  property string marked: ""    // the extra button to point out
  property color foreground: Commons.Color.popups.text
  property string fontFamily: Style.font.family

  readonly property real s: width / layout.width   // pixels per millimetre
  readonly property var names: Model.labels(brand, layout.faces)
  readonly property var faces: layout.faces || Model.faces(brand)
  readonly property color line: Util.alpha(foreground, 0.5)
  readonly property color quiet: Util.alpha(foreground, 0.28)
  readonly property color faint: Util.alpha(foreground, 0.07)
  readonly property color lit: Commons.Color.accent.hslSaturation > 0.25 ? Commons.Color.accent : foreground
  readonly property color ink: Commons.Color.popups.background
  readonly property real stroke: Math.max(1, width / 320)

  implicitHeight: (layout.above + layout.height) * s

  // A picture of a real object: it must not flip in right-to-left languages.
  LayoutMirroring.enabled: false
  LayoutMirroring.childrenInherit: true

  function down(code) { return map.keys[String(code)] === 1 }
  function axis(name) { var v = map.axes[name]; return v === undefined ? 0 : v }
  function px(size) { return Math.max(8, size * map.s) }

  component Label: Text {
    textFormat: Text.PlainText
    font.family: map.fontFamily
    font.bold: true
  }

  // What a shaped button is called, centred on its `at`.
  component PieceLabel: Label {
    property var of
    visible: of.at !== undefined
    x: visible ? of.at[0] * map.s - width / 2 : 0
    y: visible ? of.at[1] * map.s - height / 2 : 0
    text: of.extra || map.names[of.axis === "lt" ? 312 : of.axis === "rt" ? 313 : of.code] || ""
    color: map.foreground
    font.pixelSize: map.px(map.layout.width * (of.extra ? 0.022 : 0.028))
  }

  // A path in millimetres.
  component Outline: Shape {
    id: shape
    property string d: ""
    property color fill: "transparent"
    property color edge: map.line
    width: map.width
    height: map.height
    preferredRendererType: Shape.CurveRenderer
    transform: Scale { xScale: map.s; yScale: map.s }
    ShapePath {
      fillColor: shape.fill
      strokeColor: shape.edge
      strokeWidth: shape.edge.a > 0 ? map.stroke / map.s : -1
      joinStyle: ShapePath.RoundJoin
      PathSvg { path: shape.d }
    }
  }

  component Round: Rectangle {
    id: disc
    property real cx: 0
    property real cy: 0
    property real r: 0
    property real w: r * 2
    property real h: r * 2
    property bool on: false
    property string label: ""
    property real labelSize: Math.min(w, h) * 0.52
    property color edge: map.line
    x: (cx - w / 2) * map.s
    y: (cy - h / 2) * map.s
    width: w * map.s
    height: h * map.s
    radius: Math.min(width, height) / 2
    color: on ? map.lit : "transparent"
    border.color: on ? map.lit : edge
    border.width: map.stroke
    antialiasing: true
    Label {
      anchors.centerIn: parent
      text: disc.label
      color: disc.on ? map.ink : disc.edge === map.quiet ? map.line : map.foreground
      font.pixelSize: map.px(disc.labelSize)
    }
  }

  Item {
    id: body
    y: map.layout.above * map.s
    width: parent.width
    height: map.layout.height * map.s

    Outline { d: map.layout.outline; fill: map.faint }
    Repeater {
      model: map.layout.lines
      delegate: Outline { required property string modelData; d: modelData; edge: map.quiet }
    }

    Repeater {
      model: map.layout.pieces
      delegate: Item {
        id: piece
        required property var modelData
        readonly property bool on: (modelData.extra !== undefined && map.marked === modelData.extra)
          || (modelData.code !== undefined && map.down(modelData.code))
        // Triggers fill as they are pulled.
        readonly property real pull: modelData.axis === undefined ? 0
          : Math.max(map.down(modelData.axis === "lt" ? 312 : 313) ? 1 : 0, map.axis(modelData.axis))

        Outline { d: piece.modelData.d; fill: piece.on ? map.lit : "transparent"; edge: piece.on ? map.lit : map.line }
        // A label beside its button, not on it, keeps its color.
        PieceLabel { of: piece.modelData; color: piece.on && !piece.modelData.beside ? map.ink : map.foreground }
        Item {
          readonly property real tall: (piece.modelData.from - piece.modelData.to) * map.s * piece.pull
          visible: piece.pull > 0.02
          clip: true
          width: map.width
          height: visible ? tall : 0
          y: visible ? piece.modelData.from * map.s - tall : 0
          Item {
            y: -parent.y
            Outline { d: piece.modelData.d; fill: map.lit; edge: "transparent" }
            PieceLabel { of: piece.modelData; color: map.ink }
          }
        }
      }
    }

    // Sticks: the cap moves, and a click lights it.
    Repeater {
      model: map.layout.sticks
      delegate: Item {
        id: stick
        required property var modelData
        readonly property real travel: modelData.r - modelData.cap
        Round { cx: stick.modelData.x; cy: stick.modelData.y; r: stick.modelData.r }
        Round {
          readonly property int code: stick.modelData.side === "l" ? 317 : 318
          cx: stick.modelData.x + map.axis(stick.modelData.side + "x") * stick.travel
          cy: stick.modelData.y + map.axis(stick.modelData.side + "y") * stick.travel
          r: stick.modelData.cap
          labelSize: stick.modelData.cap * 0.62
          label: map.names[code]
          on: map.down(code)
          color: on ? map.lit : Util.alpha(map.foreground, 0.1)
        }
      }
    }

    // One cross, with the pressed arm filled. It comes as a hat axis from most
    // drivers and as buttons from some.
    Item {
      id: dpad
      readonly property var at: map.layout.dpad || ({ x: 0, y: 0, reach: 1, arm: 1, plate: 0 })
      readonly property bool split: at.split === true
      visible: map.layout.dpad !== null
      function cross(x, y, reach, half) {
        var corners = [[-half, -reach], [half, -reach], [half, -half], [reach, -half], [reach, half], [half, half],
          [half, reach], [-half, reach], [-half, half], [-reach, half], [-reach, -half], [-half, -half]]
        return corners.map(function(c, i) { return (i ? "L " : "M ") + (x + c[0]) + " " + (y + c[1]) }).join(" ") + " Z"
      }
      // One of four separate keys, pointing at the middle.
      function key(x, y, dx, dy, reach, half) {
        var corners = [[-half, reach - 1.5], [1.5 - half, reach], [half - 1.5, reach], [half, reach - 1.5],
          [half, half + 2], [0, 2], [-half, half + 2]]
        return corners.map(function(c, i) {
          return (i ? "L " : "M ") + (x + c[1] * dx - c[0] * dy) + " " + (y + c[1] * dy + c[0] * dx)
        }).join(" ") + " Z"
      }
      Round { visible: dpad.at.plate > 0; cx: dpad.at.x; cy: dpad.at.y; r: dpad.at.plate; edge: map.quiet }
      Repeater {
        model: [{ dx: 0, dy: -1, code: 544 }, { dx: 0, dy: 1, code: 545 }, { dx: -1, dy: 0, code: 546 }, { dx: 1, dy: 0, code: 547 }]
        delegate: Item {
          id: way
          required property var modelData
          readonly property real half: dpad.at.arm / 2
          readonly property real arm: dpad.at.reach - half
          readonly property bool on: map.down(modelData.code) || (modelData.dx !== 0 && map.axis("hx") === modelData.dx)
            || (modelData.dy !== 0 && map.axis("hy") === modelData.dy)
          Outline {
            visible: dpad.split
            d: visible ? dpad.key(dpad.at.x, dpad.at.y, way.modelData.dx, way.modelData.dy, dpad.at.reach, way.half) : ""
            fill: way.on ? map.lit : "transparent"
            edge: way.on ? map.lit : map.line
          }
          Rectangle {
            visible: !dpad.split && way.on
            width: (way.modelData.dx ? way.arm : dpad.at.arm) * map.s
            height: (way.modelData.dy ? way.arm : dpad.at.arm) * map.s
            x: (dpad.at.x + way.modelData.dx * (way.half + way.arm / 2)) * map.s - width / 2
            y: (dpad.at.y + way.modelData.dy * (way.half + way.arm / 2)) * map.s - height / 2
            color: map.lit
          }
        }
      }
      Outline { visible: !dpad.split; d: dpad.cross(dpad.at.x, dpad.at.y, dpad.at.reach, dpad.at.arm / 2) }
    }

    Repeater {
      model: map.layout.face ? [["north", 0, -1], ["east", 1, 0], ["south", 0, 1], ["west", -1, 0]] : []
      delegate: Round {
        required property var modelData
        readonly property var button: map.faces[modelData[0]]
        cx: map.layout.face.x + modelData[1] * map.layout.face.step
        cy: map.layout.face.y + modelData[2] * map.layout.face.step
        r: map.layout.face.r
        labelSize: r * 1.15
        label: button[1]
        on: map.down(button[0])
      }
    }

    // Minus, home, plus and the like: an icon inside, or their name above.
    Repeater {
      model: map.layout.round
      delegate: Round {
        id: small
        required property var modelData
        cx: modelData.x
        cy: modelData.y
        w: modelData.w || modelData.r * 2
        h: modelData.h || modelData.r * 2
        edge: modelData.code === undefined ? map.quiet : map.line
        label: modelData.icon || ""
        on: modelData.code !== undefined && map.down(modelData.code)
        Label {
          visible: small.modelData.caption === true
          anchors.horizontalCenter: parent.horizontalCenter
          anchors.bottom: parent.top
          anchors.bottomMargin: map.s * 0.4
          text: visible ? map.names[small.modelData.code] : ""
          color: Util.alpha(map.foreground, 0.65)
          font.bold: false
          font.pixelSize: map.px(2.4)
        }
      }
    }
  }
}

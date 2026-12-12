// Game controllers in the bar. The icon is dimmed while no pad is on; its panel
// lists the pads with their state and battery and tests the selected one live.
// bin/controllers talks to the hardware.
//
// The shell reads a QML file only once, so a changed one must come in a folder
// with a new name: that is what the version folder is for.

import QtQuick
import QtQuick.Controls
import Quickshell
import Quickshell.Io
import qs.Ui
import qs.Commons
import qs.Commons as Commons
import "Layouts.js" as Layouts
import "Model.js" as Model

Panel {
  id: root
  moduleName: "alessskeno.controllers"
  ipcTarget: "alessskeno.controllers"

  readonly property string helper: decodeURIComponent(String(Qt.resolvedUrl("../bin/controllers")).replace(/^(file|qs):\/\//, ""))
  readonly property color fg: Commons.Color.popups.text
  readonly property color dim: Util.alpha(fg, 0.62)
  readonly property string ff: bar ? bar.fontFamily : Style.font.family

  Commons.Translations { id: strings; directory: Qt.resolvedUrl("../i18n") }

  // --------------------------------------------------------------- settings

  readonly property var names: setting("names", ({}))
  readonly property var lights: setting("lights", ({}))   // pad id -> player number
  readonly property var extras: setting("extras", ({}))   // pad id -> { L4: ["Y"], ... }

  function save(key, value) {
    var entry = { id: moduleName }
    for (var existing in settings) if (existing !== "id") entry[existing] = settings[existing]
    entry[key] = value
    settings = entry
    if (bar && bar.shell && typeof bar.shell.updateEntryInline === "function") bar.shell.updateEntryInline(moduleName, entry)
  }

  // A copy of one of the per-device maps with one entry changed; undefined removes it.
  function withEntry(object, id, value) {
    var copy = JSON.parse(JSON.stringify(object || {}))
    if (value === undefined) delete copy[id]
    else copy[id] = value
    return copy
  }

  // ---------------------------------------------------------------- devices

  property var pads: []
  property bool loaded: false
  property string selectedId: ""

  readonly property var padLabels: Model.labelPads(pads, names)
  readonly property var padsOn: pads.filter(function(pad) { return pad.state === "on" })
  readonly property var selected: Model.byId(pads, selectedId) || padsOn[0] || pads[0] || null
  readonly property bool selectedOn: selected !== null && selected.state === "on"
  readonly property var layout: Layouts.layoutFor(selected ? selected.model : "")

  // Every bar (one per monitor) has this widget, and only the first acts.
  property bool leads: false
  function checkLead() {
    var items = bar && typeof bar.moduleWidgets === "function" ? bar.moduleWidgets(moduleName) : []
    leads = !items || items.length === 0 || items[0] === root
  }
  onBarChanged: Qt.callLater(checkLead)
  Component.onCompleted: Qt.callLater(checkLead)

  function notify(title, body, glyph) {
    Quickshell.execDetached(["omarchy-notification-send", "--app-name", "Controllers", "-g", glyph, title, body])
  }

  function absorb(line) {
    var data
    try { data = JSON.parse(line) } catch (e) { return }
    var before = pads
    // Always in the same order, so a pad doesn't change places when it wakes.
    pads = (data.pads || []).sort(function(a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0 })
    checkLead()
    if (loaded && leads) {
      Model.changes(before, pads).forEach(function(change) {
        var pad = Model.byId(pads, change.id) || Model.byId(before, change.id)
        var label = padLabels[change.id] || Model.nameOf(pad, names)
        notify(strings.t("notify." + change.event).arg(label), change.event === "on" && pad.battery ? batteryText(pad.battery, strings.t("notify.battery")) : "", Model.PAD_GLYPH)
        // The driver hands out player lights by plug order; put back the chosen one.
        if (change.event === "on" && pad.led && lights[pad.id] && lights[pad.id] !== pad.light) setLight(pad, lights[pad.id])
      })
    }
    loaded = true
  }

  Process {
    id: watcher
    command: [root.helper, "watch"]
    running: true
    stdout: SplitParser { onRead: function(line) { root.absorb(line) } }
    onExited: watcherRestart.restart()
  }
  Timer { id: watcherRestart; interval: 3000; onTriggered: watcher.running = true }

  readonly property bool lowBattery: padsOn.some(function(pad) { return Model.isLow(pad.battery) })

  function percentText(battery) {
    return strings.t("percent").arg(Commons.I18n.formatNumber(battery.percent))
  }

  function chargeText(battery) {
    return !battery || !battery.charging ? "" : strings.t(battery.full ? "charged" : "charging")
  }

  // "75%", "60% · Charging", or "Charging" where the level isn't known; `pattern` words the level.
  function batteryText(battery, pattern) {
    var level = typeof battery.percent !== "number" ? "" : (pattern || "%1").arg(percentText(battery))
    return [level, chargeText(battery)].filter(Boolean).join(" · ")
  }

  function padStatus(pad) {
    return [strings.t("state." + pad.state), strings.t("via." + pad.connection), chargeText(pad.battery)].filter(Boolean).join(" · ")
  }

  // ---------------------------------------------------------------- actions

  // One at a time: presses while a pad still buzzes are dropped, not queued.
  // A Process only reports `running` a moment after it is told to start, so the
  // lock is a property of its own, shut by the press itself.
  property bool rumbling: false
  function rumble(pad) {
    if (rumbling || !pad || pad.state !== "on" || !pad.rumble) return
    rumbling = true
    shaker.command = [helper, "rumble", pad.node]
    shaker.running = true
  }
  Process {
    id: shaker
    onRunningChanged: if (!running) root.rumbling = false
  }
  // Opens the lock again should the helper never start, or hang.
  Timer {
    interval: 3000
    running: root.rumbling
    onTriggered: { shaker.running = false; root.rumbling = false }
  }

  function setLight(pad, player) {
    if (pad && pad.led) Quickshell.execDetached([helper, "light", pad.led, String(player)])
  }

  property string renamingId: ""
  function finishRename(id, text) {
    if (renamingId !== id) return
    renamingId = ""
    var name = Model.cleanName(text)
    save("names", withEntry(names, id, name === "" ? undefined : name))
    keyCatcher.forceActiveFocus()
  }
  function cancelRename() {
    renamingId = ""
    keyCatcher.forceActiveFocus()
  }

  function moveSelection(step) {
    if (pads.length === 0 || step === 0) return
    var index = pads.indexOf(selected)
    selectedId = pads[(index + step + pads.length) % pads.length].id
  }

  onOpenedChanged: if (!opened) { renamingId = ""; stopLearning() }

  // --------------------------------------------------------------- live test

  property var liveKeys: ({})
  property var liveAxes: ({})
  property bool live: false
  readonly property string liveNode: opened && selectedOn ? selected.node : ""
  readonly property var held: Model.pressed(liveKeys, liveAxes, selected ? selected.brand : "other", layout.faces)

  onLiveNodeChanged: {
    tester.running = false
    live = false
    liveKeys = ({})
    liveAxes = ({})
    stopLearning()
    if (liveNode === "") return
    tester.command = [helper, "events", liveNode]
    Qt.callLater(function() { tester.running = root.liveNode !== "" })
  }

  function absorbLive(line) {
    var data
    try { data = JSON.parse(line) } catch (e) { return }
    live = !data.error
    if (data.k) liveKeys = Object.assign({}, liveKeys, data.k)
    if (data.a) liveAxes = Object.assign({}, liveAxes, data.a)
    learn()
  }

  Process {
    id: tester
    stdout: SplitParser { onRead: function(line) { root.absorbLive(line) } }
  }

  // ------------------------------------------------------------ back buttons

  // The pad never says which back button was pressed, only the buttons it has
  // mapped to it. So: ask for one, and keep what arrives until it is let go. It
  // also never says that a mapping changed, so the list holds what was last read.
  property string learning: ""
  property var learnQueue: []    // what to ask for after this one
  property int learnSeconds: 0   // left to press it
  property var learned: []
  readonly property var selectedExtras: selected && extras[selected.id] ? extras[selected.id] : ({})

  function ask(button) {
    learned = []
    learnSeconds = 5
    learning = button
  }

  function startLearning(button) {
    var again = learning === button
    stopLearning()
    if (!again) ask(button)
  }

  function learnAll() {
    learnQueue = layout.extras.slice(1)
    ask(layout.extras[0])
  }

  function stopLearning() {
    learnQueue = []
    learning = ""
  }

  function learn() {
    if (learning === "") return
    for (var i = 0; i < held.length; i++) if (learned.indexOf(held[i]) < 0) learned = learned.concat([held[i]])
    if (learned.length > 0 && held.length === 0) finishLearning()
  }

  function finishLearning() {
    if (learning === "" || !selected) return
    save("extras", withEntry(extras, selected.id, withEntry(selectedExtras, learning, learned)))
    var next = learnQueue[0] || ""
    learnQueue = learnQueue.slice(1)
    if (next !== "") ask(next)
    else learning = ""
  }

  // Nothing came in time: the pad has nothing mapped to that button.
  Timer {
    interval: 1000
    repeat: true
    running: root.learning !== ""
    onTriggered: if (root.held.length === 0 && --root.learnSeconds <= 0) root.finishLearning()
  }

  // -------------------------------------------------------------------- bar

  visible: pads.length > 0
  implicitWidth: visible ? button.implicitWidth : 0
  implicitHeight: button.implicitHeight

  BarIconButton {
    id: button
    anchors.fill: parent
    bar: root.bar
    text: Model.PAD_GLYPH
    dimmed: root.padsOn.length === 0
    active: root.lowBattery
    tooltipText: root.opened ? "" : root.padsOn.length === 0
      ? strings.t("bar.none")
      : root.padsOn.map(function(pad) {
          return root.padLabels[pad.id] + (pad.battery ? " · " + root.batteryText(pad.battery) : "")
        }).join("\n")
    onPressed: function(mouseButton) {
      // Omarchy's own Stay Awake, whose cup shows up among the bar's indicators.
      if (mouseButton === Qt.RightButton) Quickshell.execDetached(["omarchy-toggle-idle"])
      else root.toggle()
    }
  }

  // ------------------------------------------------------------------ panel

  component Label: Text {
    textFormat: Text.PlainText
    color: root.fg
    font.family: root.ff
    font.pixelSize: Style.font.body
    elide: Text.ElideRight
  }

  component Chip: Button {
    bordered: true
    foreground: root.fg
    fontFamily: root.ff
    fontSize: Style.font.bodySmall
    verticalPadding: Style.space(3)
  }

  component Battery: Row {
    id: battery
    property var reading: null
    property bool faded: false
    readonly property bool known: reading !== null && typeof reading.percent === "number"
    readonly property bool charging: reading !== null && reading.charging === true
    readonly property bool low: known && !faded && Model.isLow(reading)
    visible: known || charging
    spacing: Style.space(4)
    opacity: faded ? 0.5 : 1
    Label {
      anchors.verticalCenter: parent.verticalCenter
      visible: battery.known
      text: battery.known ? root.percentText(battery.reading) : ""
      color: battery.low ? Commons.Color.urgent : root.fg
    }
    Label {
      anchors.verticalCenter: parent.verticalCenter
      text: Model.batteryGlyph(battery.known ? battery.reading.percent : null, battery.charging)
      color: battery.low ? Commons.Color.urgent : root.fg
      font.pixelSize: Style.font.icon
    }
  }

  // One pad: icon, name over status, and its buttons. The name turns into a
  // text field while it is being changed.
  component PadRow: CursorSurface {
    id: row
    required property var modelData
    readonly property bool off: modelData.state !== "on"
    readonly property bool renaming: root.renamingId === modelData.id

    width: parent ? parent.width : 0
    implicitHeight: Math.max(info.implicitHeight, end.implicitHeight) + Style.spacing.rowPaddingX
    foreground: root.fg
    hasCursor: rowHover.hovered
    current: root.selected !== null && root.selected.id === modelData.id

    HoverHandler { id: rowHover }
    MouseArea {
      anchors.fill: parent
      cursorShape: Qt.PointingHandCursor
      onClicked: root.selectedId = row.modelData.id
    }

    Label {
      id: icon
      anchors.left: parent.left
      anchors.leftMargin: Style.space(10)
      anchors.verticalCenter: parent.verticalCenter
      width: Style.space(22)
      text: Model.PAD_GLYPH
      font.pixelSize: Style.font.heading
      opacity: row.off ? 0.45 : 1
    }
    Column {
      id: info
      anchors.left: icon.right
      anchors.leftMargin: Style.space(8)
      anchors.right: end.left
      anchors.rightMargin: Style.space(8)
      anchors.verticalCenter: parent.verticalCenter
      spacing: Style.space(1)
      Label { width: parent.width; visible: !row.renaming; text: root.padLabels[row.modelData.id] || ""; opacity: row.off ? 0.7 : 1 }
      TextField {
        id: field
        width: parent.width
        visible: row.renaming
        maximumLength: 40
        verticalPadding: Style.space(3)
        foreground: root.fg
        font.family: root.ff
        placeholderText: strings.t("rename.placeholder")
        // Focused a beat later: in the same pass the field isn't shown yet.
        onVisibleChanged: if (visible) {
          text = Model.cleanName(root.names[row.modelData.id])
          selectAll()
          Qt.callLater(function() { if (field.visible) field.forceActiveFocus() })
        }
        onEditingFinished: root.finishRename(row.modelData.id, text)
        Keys.onEscapePressed: root.cancelRename()
      }
      Label { width: parent.width; text: root.padStatus(row.modelData); color: root.dim; font.pixelSize: Style.font.caption }
    }
    Row {
      id: end
      anchors.right: parent.right
      anchors.rightMargin: Style.space(8)
      anchors.verticalCenter: parent.verticalCenter
      spacing: Style.space(4)
      PanelActionButton {
        anchors.verticalCenter: parent.verticalCenter
        iconText: "󰏫"
        tooltipText: strings.t("rename")
        foreground: root.fg
        fontFamily: root.ff
        opacity: rowHover.hovered || row.renaming ? 1 : 0
        onClicked: root.renamingId = row.modelData.id
      }
      PanelActionButton {
        anchors.verticalCenter: parent.verticalCenter
        visible: !row.off && row.modelData.rumble
        enabled: !root.rumbling
        iconText: "󰕦"
        tooltipText: strings.t("rumble")
        foreground: root.fg
        fontFamily: root.ff
        onClicked: root.rumble(row.modelData)
      }
      Battery {
        anchors.verticalCenter: parent.verticalCenter
        reading: row.modelData.battery || null
        faded: row.off   // the level it was switched off at
      }
    }
  }

  KeyboardPanel {
    id: panel
    anchorItem: button
    owner: root
    bar: root.bar
    open: root.opened
    focusTarget: keyCatcher
    contentWidth: panel.fittedContentWidth(Style.space(400))
    contentHeight: panel.fittedContentHeight(column.implicitHeight)

    PanelKeyCatcher {
      id: keyCatcher
      anchors.fill: parent
      blocked: root.renamingId !== ""
      onMoveRequested: function(dx, dy) { root.moveSelection(dy) }
      onActivateRequested: root.rumble(root.selected)
      onCloseRequested: root.close()
      onTabRequested: function(direction) { root.switchPanel(direction) }

      Flickable {
        anchors.fill: parent
        contentWidth: width
        contentHeight: column.implicitHeight
        clip: true
        boundsBehavior: Flickable.StopAtBounds
        interactive: contentHeight > height
        ScrollBar.vertical: ScrollBar { policy: ScrollBar.AsNeeded }

        Column {
          id: column
          width: parent.width
          spacing: Style.space(10)

          Column {
            width: parent.width
            spacing: Style.space(2)
            Label { width: parent.width; text: strings.t("title"); font.pixelSize: Style.font.title; font.bold: true }
            Label {
              width: parent.width
              color: root.dim
              font.pixelSize: Style.font.caption
              text: root.padsOn.length > 0
                ? strings.tn("summary.on", root.padsOn.length).arg(Commons.I18n.formatNumber(root.padsOn.length))
                : strings.t("bar.none")
            }
          }

          Column {
            width: parent.width
            spacing: Style.space(4)

            Repeater {
              model: root.pads
              delegate: PadRow {}
            }

            Label {
              visible: root.loaded && root.pads.length === 0
              width: parent.width
              wrapMode: Text.WordWrap
              color: root.dim
              font.pixelSize: Style.font.bodySmall
              text: strings.t("pads.empty")
            }
          }

          // ---------- The selected pad ----------
          Column {
            visible: root.selectedOn
            width: parent.width
            spacing: Style.space(10)

            PanelSeparator { foreground: root.fg }

            ControllerMap {
              width: Math.min(parent.width, Style.space(360))
              anchors.horizontalCenter: parent.horizontalCenter
              layout: root.layout
              marked: root.learning
              brand: root.selected ? root.selected.brand : "other"
              keys: root.liveKeys
              axes: root.liveAxes
              foreground: root.fg
              fontFamily: root.ff
            }

            Label {
              width: parent.width
              horizontalAlignment: Text.AlignHCenter
              font.bold: root.held.length > 0
              color: root.held.length > 0 ? root.fg : root.dim
              text: root.held.length > 0 ? root.held.join(" + ") : strings.t(root.live ? "test.ready" : "test.starting")
            }

            // At rest these should read close to zero; a stick that drifts doesn't.
            Label {
              width: parent.width
              horizontalAlignment: Text.AlignHCenter
              color: root.dim
              font.pixelSize: Style.font.caption
              function at(axis) { return Commons.I18n.formatNumber(root.liveAxes[axis] || 0, 2) }
              text: strings.t("test.sticks").arg(at("lx")).arg(at("ly")).arg(at("rx")).arg(at("ry"))
            }

            Column {
              visible: root.layout.extras.length > 0
              width: parent.width
              spacing: Style.space(8)
              Item {
                width: parent.width
                implicitHeight: Math.max(extrasHeader.implicitHeight, readAll.implicitHeight)
                PanelSectionHeader {
                  id: extrasHeader
                  anchors.left: parent.left
                  anchors.verticalCenter: parent.verticalCenter
                  text: strings.t("extras")
                  foreground: root.fg
                  fontFamily: root.ff
                }
                Chip {
                  id: readAll
                  anchors.right: parent.right
                  anchors.verticalCenter: parent.verticalCenter
                  text: strings.t(root.learning !== "" ? "extras.stop" : "extras.all")
                  onClicked: if (root.learning !== "") root.stopLearning(); else root.learnAll()
                }
              }
              Row {
                width: parent.width
                spacing: Style.space(14)
                ControllerMap {
                  id: backMap
                  visible: root.layout.back !== null
                  width: visible ? Style.space(160) : 0
                  anchors.verticalCenter: parent.verticalCenter
                  layout: root.layout.back || Layouts.GENERIC
                  marked: root.learning
                  foreground: root.fg
                  fontFamily: root.ff
                }
                Flow {
                  width: parent.width - (backMap.visible ? backMap.width + parent.spacing : 0)
                  anchors.verticalCenter: parent.verticalCenter
                  spacing: Style.space(6)
                  Repeater {
                    model: root.layout.extras
                    delegate: Chip {
                      required property string modelData
                      readonly property var mapped: root.selectedExtras[modelData]
                      // Two by two, as they sit on the pad; a long mapping gets a line of its own.
                      readonly property real half: Math.floor((parent.width - Style.space(6)) / 2)
                      width: implicitWidth <= half ? half : parent.width
                      selected: root.learning === modelData
                      text: modelData + "  " + (mapped === undefined ? "?" : mapped.length === 0 ? "—" : mapped.join(" + "))
                      tooltipText: mapped !== undefined && mapped.length === 0 ? strings.t("extras.none").arg(modelData) : strings.t("extras.hint").arg(modelData)
                      onClicked: root.startLearning(modelData)
                    }
                  }
                }
              }
              Label {
                width: parent.width
                wrapMode: Text.WordWrap
                color: root.learning !== "" ? root.fg : root.dim
                font.pixelSize: root.learning !== "" ? Style.font.bodySmall : Style.font.caption
                text: root.learning !== ""
                  ? strings.t("extras.press").arg(root.learning).arg(Commons.I18n.formatNumber(root.learnSeconds))
                  : strings.t("extras.about")
              }
            }

            Row {
              visible: root.selected !== null && root.selected.led !== ""
              spacing: Style.space(6)
              PanelSectionHeader {
                anchors.verticalCenter: parent.verticalCenter
                text: strings.t("light")
                foreground: root.fg
                fontFamily: root.ff
                rightPadding: Style.space(6)
              }
              Repeater {
                model: 4
                delegate: Chip {
                  required property int index
                  text: Commons.I18n.formatNumber(index + 1)
                  selected: root.selected !== null && (root.lights[root.selected.id] || root.selected.light) === index + 1
                  onClicked: {
                    root.setLight(root.selected, index + 1)
                    root.save("lights", root.withEntry(root.lights, root.selected.id, index + 1))
                  }
                }
              }
            }
          }

        }
      }
    }
  }
}

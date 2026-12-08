// Kept as one file (~490 lines): single cohesive UIKit panel whose rows share private state; splitting adds cross-file coupling for no reuse.
import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {Button} from "UIKit.lspkg/Scripts/Components/Button/Button"
import {addContentToElement} from "UIKit.lspkg/Scripts/Components/Content/ElementContentFactory"
import {ElementContent, TextAlignment, TextSizing} from "UIKit.lspkg/Scripts/Components/Content/ElementContent"
import {FlexLayout} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexItem} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {FlexDirection, FlexJustify, FlexAlign} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {RoundedRectangle} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {CanvasController} from "UIKit.lspkg/Scripts/Utility/CanvasController"
import {createChildSceneObjectWithParentLayer, setTransformZOffset} from "UIKit.lspkg/Scripts/Utility/SceneUtilities"

// ─── Layout constants (cm) ───────────────────────────────────────────
const PANEL_W = 38
const PANEL_H = 33
const PADDING = 1.2
const ROW_GAP = 0.6
const LIST_GAP = 0.3
const LIST_W = PANEL_W - 2 * PADDING // 35.6
const HEADER_H = 4.5
const FOOTER_H = 4.5
const CELL_H = 3.0
const MAX_ROWS = 6
const ACTION_GAP = 0.4
const EDIT_W = 5.0
const DELETE_W = 3.4
const TASK_W = LIST_W - EDIT_W - DELETE_W - 2 * ACTION_GAP // task text button, left part of the row
const TASK_X = -LIST_W / 2 + TASK_W / 2
const EDIT_X = LIST_W / 2 - DELETE_W - ACTION_GAP - EDIT_W / 2
const DELETE_X = LIST_W / 2 - DELETE_W / 2
const STRIKE_W = TASK_W - 4
const STRIKE_H = 0.18

// ─── Theme (light pastels, additive display) ─────────────────────────
// Warm cocoa: on the additive display a deeper backing lets the light UIKit text read.
const CREAM = new vec4(0.36, 0.26, 0.2, 1)
const HONEY = new vec4(0.96, 0.8, 0.55, 1)
const DEFAULT_PULSE = new vec4(1.0, 0.92, 0.6, 1)
const DEFAULT_STRIKE = new vec4(0.85, 0.82, 0.95, 1)
const BORDER_REST = 0.25
const BORDER_PEAK = 0.6
const DEFAULT_PERIOD = 2.5

const LOG = "[LoFiOfficeTodoPanelUI]"

type TodoTask = {text: string; done: boolean}

type RowCell = {
  cell: SceneObject
  button: Button
  content: ElementContent
  strike: RoundedRectangle
  editButton: Button
  deleteButton: Button
}

function isUnsetColor(c: vec4 | undefined | null): boolean {
  return !c || (c.x === 0 && c.y === 0 && c.z === 0 && c.w === 0)
}

function lerpColor(a: vec4, b: vec4, t: number): vec4 {
  return new vec4(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, a.w + (b.w - a.w) * t)
}

/**
 * Passive to-do panel view. Renders the tasks / pulse / add-enabled state pushed by the
 * controller and reports intent through events. Holds no domain state beyond the copy
 * it renders (plus the ephemeral pulse-glow animation it owns).
 */
@component
export class LoFiOfficeTodoPanelUI extends BaseScriptComponent {
  @input
  @hint("Glow color the panel border pulses toward while Pulse is on")
  @widget(new ColorWidget())
  pulseColor: vec4 = new vec4(1, 0.92, 0.6, 1)

  @input
  @hint("Seconds per full pulse-glow cycle (<= 0 falls back to 2.5)")
  pulsePeriodSec: number = 2.5

  @input
  @hint("Color of the strike line and the text of completed tasks")
  @widget(new ColorWidget())
  strikeColor: vec4 = new vec4(0.85, 0.82, 0.95, 1)

  @input
  @allowUndefined
  @hint("Icon shown on completed tasks (defaults to check_circle)")
  checkIcon: Texture

  @input
  @allowUndefined
  @hint("Optional leading icon for the Add task button (text-only when empty)")
  addIcon: Texture

  @input
  @allowUndefined
  @hint("Optional leading icon for the Pulse button (text-only when empty)")
  pulseIcon: Texture

  // ─── Events ────────────────────────────────────────────────────────
  private taskToggledEvent = new Event<number>()
  public readonly onTaskToggled: PublicApi<number> = this.taskToggledEvent.publicApi()

  private addTaskRequestedEvent = new Event<void>()
  public readonly onAddTaskRequested: PublicApi<void> = this.addTaskRequestedEvent.publicApi()

  private pulseToggledEvent = new Event<boolean>()
  public readonly onPulseToggled: PublicApi<boolean> = this.pulseToggledEvent.publicApi()

  private taskEditRequestedEvent = new Event<number>()
  public readonly onTaskEditRequested: PublicApi<number> = this.taskEditRequestedEvent.publicApi()

  private taskDeleteRequestedEvent = new Event<number>()
  public readonly onTaskDeleteRequested: PublicApi<number> = this.taskDeleteRequestedEvent.publicApi()

  // ─── Pushed view state ─────────────────────────────────────────────
  private tasks: TodoTask[] = []
  private pulseOn: boolean = false
  private addEnabled: boolean = true

  // ─── View objects ──────────────────────────────────────────────────
  private built: boolean = false
  private backing: RoundedRectangle | null = null
  private list: FlexLayout | null = null
  private rows: RowCell[] = []
  private pulseButton: Button | null = null
  private addButton: Button | null = null
  private checkTex: Texture | null = null

  private syncEvt: DelayedCallbackEvent
  private pulseEvt: UpdateEvent
  private pulseTime: number = 0

  onAwake(): void {
    this.syncEvt = this.createEvent("DelayedCallbackEvent")
    this.syncEvt.bind(() => this.applyState())

    this.pulseEvt = this.createEvent("UpdateEvent")
    this.pulseEvt.bind(() => this.tickPulse())
    this.pulseEvt.enabled = false

    this.createEvent("OnStartEvent").bind(() => this.build())
  }

  // ─── Public API ────────────────────────────────────────────────────

  public setTasks(tasks: {text: string; done: boolean}[]): void {
    const next: TodoTask[] = []
    if (tasks) {
      for (let i = 0; i < tasks.length && next.length < MAX_ROWS; i++) {
        const t = tasks[i]
        if (!t) continue
        next.push({text: t.text !== undefined && t.text !== null ? String(t.text) : "", done: !!t.done})
      }
    }
    this.tasks = next
    if (this.built) this.applyState()
  }

  public setTaskDone(index: number, done: boolean): void {
    if (index === undefined || index === null || index < 0 || index >= this.tasks.length) return
    this.tasks[index].done = !!done
    if (this.built) this.applyState()
  }

  public setPulseOn(on: boolean): void {
    this.pulseOn = !!on
    if (this.built) this.applyState()
  }

  public setAddTaskEnabled(enabled: boolean): void {
    this.addEnabled = !!enabled
    if (this.built) this.applyState()
  }

  public isTaskStruck(index: number): boolean {
    if (!this.built || index < 0 || index >= this.tasks.length || index >= this.rows.length) return false
    const row = this.rows[index]
    return row.cell.enabled && row.strike.sceneObject.enabled && this.tasks[index].done
  }

  public getTaskCount(): number {
    return this.tasks.length
  }

  public isPulseOn(): boolean {
    return this.pulseOn
  }

  // ─── Build ─────────────────────────────────────────────────────────

  private build(): void {
    if (this.built) return
    try {
      if (!(this.pulsePeriodSec > 0)) this.pulsePeriodSec = DEFAULT_PERIOD
      if (isUnsetColor(this.pulseColor)) this.pulseColor = DEFAULT_PULSE
      if (isUnsetColor(this.strikeColor)) this.strikeColor = DEFAULT_STRIKE

      this.checkTex = this.loadIcon(this.checkIcon, "check_circle", () => requireAsset("../Icons/check_circle.png") as Texture)
      const addTex = this.loadIcon(this.addIcon, "add_circle", () => requireAsset("../Icons/add_circle.png") as Texture)
      const pulseTex = this.loadIcon(this.pulseIcon, "brightness_5", () => requireAsset("../Icons/brightness_5.png") as Texture)

      // Panel host 0.5 cm in front of the root (in front of the draggable collider).
      const host = createChildSceneObjectWithParentLayer("LoFiOfficeTodoPanelUIPanel", this.sceneObject)
      host.getTransform().setLocalPosition(new vec3(0, 0, 0.5))
      host.getTransform().setLocalScale(vec3.one())
      new CanvasController(host).ensure(new vec2(PANEL_W, PANEL_H))

      // Backing (z = 0).
      const backingObj = createChildSceneObjectWithParentLayer("Backing", host)
      const backing = backingObj.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
      backing.size = new vec2(PANEL_W, PANEL_H)
      backing.cornerRadius = 1.5
      backing.backgroundColor = CREAM
      backing.border = true
      backing.borderSize = BORDER_REST
      backing.borderColor = HONEY
      backing.initialize()
      backing.opacity = 0.4
      this.backing = backing

      // Flex content column (single +0.1 cm layer offset).
      const contentObj = createChildSceneObjectWithParentLayer("Content", host)
      setTransformZOffset(contentObj.getTransform(), 0.1)
      const column = contentObj.createComponent(FlexLayout.getTypeName()) as FlexLayout
      column.direction = FlexDirection.Column
      column.width = PANEL_W
      column.height = PANEL_H
      column.justifyContent = FlexJustify.Start
      column.alignItems = FlexAlign.Stretch
      column.rowGap = ROW_GAP
      column.paddingTop = PADDING
      column.paddingRight = PADDING
      column.paddingBottom = PADDING
      column.paddingLeft = PADDING

      // 1. Header row.
      const header = createChildSceneObjectWithParentLayer("Header", contentObj)
      const headerItem = header.createComponent(FlexItem.getTypeName()) as FlexItem
      headerItem.overrideHeight = HEADER_H
      headerItem.flexShrink = 0
      const headerRow = header.createComponent(FlexLayout.getTypeName()) as FlexLayout
      headerRow.direction = FlexDirection.Row
      headerRow.justifyContent = FlexJustify.SpaceBetween
      headerRow.alignItems = FlexAlign.Center

      const title = createChildSceneObjectWithParentLayer("Title", header)
      const titleItem = title.createComponent(FlexItem.getTypeName()) as FlexItem
      titleItem.flexShrink = 0
      addContentToElement(title, {
        text: "To-Do",
        textAlignment: TextAlignment.Left,
        textSize: 44,
        sizeOverride: new vec2(14, 4)
      })

      const pulseObj = createChildSceneObjectWithParentLayer("PulseButton", header)
      const pulseItem = pulseObj.createComponent(FlexItem.getTypeName()) as FlexItem
      pulseItem.flexShrink = 0
      const pulseButton = pulseObj.createComponent(Button.getTypeName()) as Button
      pulseButton.setVariant({theme: "System3", shape: "Capsule", style: "Secondary"})
      pulseButton.setIsToggleable(true)
      pulseButton.size = new vec3(11, 3.8, 1)
      pulseButton.initialize()
      pulseButton.onTriggerUp.add(() => this.handlePulseClick())
      const pulseContent = addContentToElement(
        pulseObj,
        pulseTex ? {text: "Pulse", leadingIcon: pulseTex, textSize: 32} : {text: "Pulse", textSize: 32}
      )
      if (pulseTex) pulseContent.leadingIconSize = 2.2
      this.pulseButton = pulseButton

      // 2. Task list (pool of MAX_ROWS cells).
      const listObj = createChildSceneObjectWithParentLayer("TaskList", contentObj)
      const listItem = listObj.createComponent(FlexItem.getTypeName()) as FlexItem
      listItem.flexGrow = 1
      const list = listObj.createComponent(FlexLayout.getTypeName()) as FlexLayout
      list.direction = FlexDirection.Column
      list.justifyContent = FlexJustify.Start
      list.alignItems = FlexAlign.Stretch
      list.rowGap = LIST_GAP
      this.list = list

      for (let i = 0; i < MAX_ROWS; i++) {
        this.rows.push(this.buildRow(listObj, i))
      }

      // 3. Footer row.
      const footer = createChildSceneObjectWithParentLayer("Footer", contentObj)
      const footerItem = footer.createComponent(FlexItem.getTypeName()) as FlexItem
      footerItem.overrideHeight = FOOTER_H
      footerItem.flexShrink = 0
      const footerRow = footer.createComponent(FlexLayout.getTypeName()) as FlexLayout
      footerRow.direction = FlexDirection.Row
      footerRow.justifyContent = FlexJustify.Center
      footerRow.alignItems = FlexAlign.Center

      const addObj = createChildSceneObjectWithParentLayer("AddTaskButton", footer)
      const addItem = addObj.createComponent(FlexItem.getTypeName()) as FlexItem
      addItem.flexShrink = 0
      const addButton = addObj.createComponent(Button.getTypeName()) as Button
      addButton.setVariant({theme: "System3", shape: "Capsule", style: "Secondary"})
      addButton.size = new vec3(14, 3.8, 1)
      addButton.initialize()
      addButton.onTriggerUp.add(() => this.handleAddClick())
      const addContent = addContentToElement(
        addObj,
        addTex ? {text: "Add task", leadingIcon: addTex, textSize: 32} : {text: "Add task", textSize: 32}
      )
      if (addTex) addContent.leadingIconSize = 2.2
      this.addButton = addButton

      headerRow.refreshChildren()
      footerRow.refreshChildren()
      list.refreshChildren()
      column.refreshChildren()

      this.built = true
      this.applyState()
      print(LOG + " built")
    } catch (e) {
      print(LOG + " build failed: " + e)
    }
  }

  private buildRow(listObj: SceneObject, index: number): RowCell {
    const cell = createChildSceneObjectWithParentLayer("TaskRow" + index, listObj)
    const cellItem = cell.createComponent(FlexItem.getTypeName()) as FlexItem
    // Declare both axes so the naked cell host lays out at scale 1 (stretch width = LIST_W).
    cellItem.overrideWidth = LIST_W
    cellItem.overrideHeight = CELL_H
    cellItem.flexShrink = 0

    const buttonObj = createChildSceneObjectWithParentLayer("TaskButton", cell)
    buttonObj.getTransform().setLocalPosition(new vec3(TASK_X, 0, 0))
    const button = buttonObj.createComponent(Button.getTypeName()) as Button
    button.setVariant({theme: "System3", shape: "Rectangle", style: "Ghost"})
    button.setIsToggleable(true)
    button.size = new vec3(TASK_W, CELL_H, 1)
    button.initialize()
    button.onTriggerUp.add(() => this.handleRowClick(index))
    const content = addContentToElement(buttonObj, {
      text: "",
      textAlignment: TextAlignment.Left,
      textSizing: TextSizing.Hug,
      textSize: 30
    })
    content.wrapText = false
    content.leadingIconSize = 2.2

    const editButton = this.buildActionButton(cell, "EditButton", "Edit", EDIT_X, EDIT_W, () => this.handleEditClick(index))
    const deleteButton = this.buildActionButton(cell, "DeleteButton", "X", DELETE_X, DELETE_W, () =>
      this.handleDeleteClick(index)
    )

    const strikeObj = createChildSceneObjectWithParentLayer("StrikeLine", cell)
    strikeObj.getTransform().setLocalPosition(new vec3(TASK_X, 0, 0))
    setTransformZOffset(strikeObj.getTransform(), 0.6)
    const strike = strikeObj.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    strike.size = new vec2(STRIKE_W, STRIKE_H)
    strike.cornerRadius = STRIKE_H / 2
    strike.backgroundColor = this.strikeColor
    strike.initialize()
    strikeObj.enabled = false

    cell.enabled = false
    return {cell, button, content, strike, editButton, deleteButton}
  }

  private buildActionButton(
    cell: SceneObject,
    name: string,
    label: string,
    x: number,
    width: number,
    onClick: () => void
  ): Button {
    const obj = createChildSceneObjectWithParentLayer(name, cell)
    obj.getTransform().setLocalPosition(new vec3(x, 0, 0))
    const btn = obj.createComponent(Button.getTypeName()) as Button
    btn.setVariant({theme: "System3", shape: "Capsule", style: "Secondary"})
    btn.size = new vec3(width, CELL_H - 0.4, 1)
    btn.initialize()
    btn.onTriggerUp.add(onClick)
    addContentToElement(obj, {text: label, textSize: 26})
    return btn
  }

  // Fallbacks are literal requireAsset thunks so Lens Studio bundles them statically; wired @inputs win.
  private loadIcon(input: Texture | undefined, name: string, fallback: () => Texture): Texture | null {
    if (input) return input
    try {
      return fallback()
    } catch (e) {
      print(LOG + " icon missing: " + name)
      return null
    }
  }

  // ─── Interaction (report intent; optimistic local flip + deferred re-sync) ──

  private handleRowClick(index: number): void {
    if (index >= this.tasks.length) {
      this.syncEvt.reset(0)
      return
    }
    this.tasks[index].done = !this.tasks[index].done
    this.taskToggledEvent.invoke(index)
    this.syncEvt.reset(0)
  }

  private handleEditClick(index: number): void {
    if (index >= this.tasks.length) return
    this.taskEditRequestedEvent.invoke(index)
  }

  private handleDeleteClick(index: number): void {
    if (index >= this.tasks.length) return
    this.taskDeleteRequestedEvent.invoke(index)
  }

  private handlePulseClick(): void {
    const desired = !this.pulseOn
    this.pulseOn = desired
    this.pulseToggledEvent.invoke(desired)
    this.syncEvt.reset(0)
  }

  private handleAddClick(): void {
    if (!(this.addEnabled && this.tasks.length < MAX_ROWS)) return
    this.addTaskRequestedEvent.invoke()
  }

  // ─── Render ────────────────────────────────────────────────────────

  private applyState(): void {
    if (!this.built) return
    try {
      const count = this.tasks.length
      for (let i = 0; i < this.rows.length; i++) {
        const row = this.rows[i]
        const visible = i < count
        if (row.cell.enabled !== visible) row.cell.enabled = visible
        if (!visible) {
          row.strike.sceneObject.enabled = false
          continue
        }
        const task = this.tasks[i]
        row.content.text = task.text
        row.content.leadingIcon = task.done ? this.checkTex : null
        row.content.textColorOverride = this.strikeColor
        row.content.useTextColorOverride = task.done
        row.strike.backgroundColor = this.strikeColor
        row.strike.sceneObject.enabled = task.done
        if (row.button.isOn !== task.done) row.button.isOn = task.done
      }
      if (this.list) this.list.refreshChildren()

      if (this.pulseButton && this.pulseButton.isOn !== this.pulseOn) this.pulseButton.isOn = this.pulseOn
      this.updatePulseGlow()

      if (this.addButton) this.addButton.inactive = !(this.addEnabled && count < MAX_ROWS)
    } catch (e) {
      print(LOG + " applyState failed: " + e)
    }
  }

  private updatePulseGlow(): void {
    if (this.pulseOn) {
      if (!this.pulseEvt.enabled) {
        this.pulseTime = 0
        this.pulseEvt.enabled = true
      }
    } else {
      this.pulseEvt.enabled = false
      if (this.backing) {
        this.backing.borderColor = HONEY
        this.backing.borderSize = BORDER_REST
      }
    }
  }

  private tickPulse(): void {
    if (!this.backing || !this.pulseOn) return
    const period = this.pulsePeriodSec > 0 ? this.pulsePeriodSec : DEFAULT_PERIOD
    this.pulseTime = (this.pulseTime + getDeltaTime()) % period
    const s = 0.5 - 0.5 * Math.cos((2 * Math.PI * this.pulseTime) / period)
    this.backing.borderColor = lerpColor(HONEY, this.pulseColor, s)
    this.backing.borderSize = BORDER_REST + (BORDER_PEAK - BORDER_REST) * s
  }
}

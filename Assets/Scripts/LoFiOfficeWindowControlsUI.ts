import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {Button} from "UIKit.lspkg/Scripts/Components/Button/Button"
import {addContentToElement} from "UIKit.lspkg/Scripts/Components/Content/ElementContentFactory"
import {ElementContent} from "UIKit.lspkg/Scripts/Components/Content/ElementContent"
import {FlexLayout} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexItem} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {FlexDirection, FlexJustify, FlexAlign} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {RoundedRectangle} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {CanvasController} from "UIKit.lspkg/Scripts/Utility/CanvasController"
import {createChildSceneObjectWithParentLayer, setTransformZOffset} from "UIKit.lspkg/Scripts/Utility/SceneUtilities"

const PANEL_W = 56
const PANEL_H = 7
const BUTTON_SIZE = new vec3(10, 6, 1)
const COLUMN_GAP = 1.2
const TEXT_SIZE = 30
const ICON_SIZE = 2.2

// Muted mauve: on the additive display a deeper backing lets the light UIKit text read.
const LAVENDER = new vec4(0.34, 0.27, 0.45, 1)
const HONEY = new vec4(0.96, 0.8, 0.55, 1)

const SCENE_IDS = ["forest", "beach", "rain", "curtains"]

/**
 * Passive view for the window-scene control row (Forest / Beach / Rain / Close + Ambience toggle).
 * Renders pushed state and reports user intent; holds no domain logic.
 */
@component
export class LoFiOfficeWindowControlsUI extends BaseScriptComponent {
  @input
  @allowUndefined
  @hint("Icon for the Forest button (falls back to Icons/forest.png)")
  forestIcon: Texture

  @input
  @allowUndefined
  @hint("Icon for the Beach button (falls back to Icons/beach_access.png)")
  beachIcon: Texture

  @input
  @allowUndefined
  @hint("Icon for the Rain button (falls back to Icons/rainy.png)")
  rainIcon: Texture

  @input
  @allowUndefined
  @hint("Icon for the Close (curtains) button (falls back to Icons/curtains_closed.png)")
  curtainsIcon: Texture

  @input
  @allowUndefined
  @hint("Icon for the Ambience toggle (falls back to Icons/volume_up.png)")
  ambienceIcon: Texture

  private sceneSelectedEvent = new Event<string>()
  public readonly onSceneSelected: PublicApi<string> = this.sceneSelectedEvent.publicApi()

  private ambienceToggledEvent = new Event<boolean>()
  public readonly onAmbienceToggled: PublicApi<boolean> = this.ambienceToggledEvent.publicApi()

  private selectedScene: string = "forest"
  private ambienceOn: boolean = true
  private built: boolean = false

  private sceneButtons: {[id: string]: Button} = {}
  private ambienceButton: Button | null = null
  private syncEvt: DelayedCallbackEvent

  onAwake(): void {
    this.syncEvt = this.createEvent("DelayedCallbackEvent")
    this.syncEvt.bind(() => this.applyState())
    this.createEvent("OnStartEvent").bind(() => this.build())
  }

  // ─── Public API ──────────────────────────────────────────────────────

  public setSelectedScene(scene: string): void {
    this.selectedScene = typeof scene === "string" ? scene : ""
    if (this.built) this.applyState()
  }

  public setAmbienceOn(on: boolean): void {
    this.ambienceOn = !!on
    if (this.built) this.applyState()
  }

  public getSelectedScene(): string {
    return this.selectedScene
  }

  public isAmbienceOn(): boolean {
    return this.ambienceOn
  }

  // ─── Build ───────────────────────────────────────────────────────────

  private build(): void {
    if (this.built) return
    try {
      const host = createChildSceneObjectWithParentLayer("LoFiOfficeWindowControlsUIPanel", this.sceneObject)
      const hostT = host.getTransform()
      hostT.setLocalPosition(new vec3(0, 0, 0.5))
      hostT.setLocalScale(vec3.one())
      new CanvasController(host).ensure(new vec2(PANEL_W, PANEL_H))

      // Backing surface (z = 0)
      const backingObj = createChildSceneObjectWithParentLayer("Backing", host)
      const backing = backingObj.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
      backing.size = new vec2(PANEL_W, PANEL_H)
      backing.cornerRadius = 1.5
      backing.backgroundColor = LAVENDER
      backing.border = true
      backing.borderSize = 0.25
      backing.borderColor = HONEY
      backing.initialize()
      backing.opacity = 0.4

      // Flex row (one absolute +Z for the next stacked layer)
      const rowObj = createChildSceneObjectWithParentLayer("ControlsRow", host)
      setTransformZOffset(rowObj.getTransform(), 0.1)
      const row = rowObj.createComponent(FlexLayout.getTypeName()) as FlexLayout
      row.direction = FlexDirection.Row
      row.width = PANEL_W
      row.height = PANEL_H
      row.justifyContent = FlexJustify.Center
      row.alignItems = FlexAlign.Center
      row.columnGap = COLUMN_GAP

      const defs: {id: string; label: string; icon: Texture | undefined; fallback: () => Texture}[] = [
        {id: "forest", label: "Forest", icon: this.forestIcon, fallback: () => requireAsset("../Icons/forest.png") as Texture},
        {id: "beach", label: "Beach", icon: this.beachIcon, fallback: () => requireAsset("../Icons/beach_access.png") as Texture},
        {id: "rain", label: "Rain", icon: this.rainIcon, fallback: () => requireAsset("../Icons/rainy.png") as Texture},
        {id: "curtains", label: "Close", icon: this.curtainsIcon, fallback: () => requireAsset("../Icons/curtains_closed.png") as Texture}
      ]

      for (const d of defs) {
        const id = d.id
        const button = this.createToggleButton(rowObj, d.label, this.loadIcon(d.icon, d.label, d.fallback))
        this.sceneButtons[id] = button
        button.onTriggerUp.add(() => this.onSceneClicked(id))
      }

      const amb = this.createToggleButton(rowObj, "Ambience", this.loadIcon(this.ambienceIcon, "volume_up", () => requireAsset("../Icons/volume_up.png") as Texture))
      this.ambienceButton = amb
      amb.onTriggerUp.add(() => this.onAmbienceClicked())

      row.refreshChildren()

      this.built = true
      this.applyState()
      print("[LoFiOfficeWindowControlsUI] built")
    } catch (e) {
      print("[LoFiOfficeWindowControlsUI] build failed: " + e)
    }
  }

  private createToggleButton(parent: SceneObject, label: string, icon: Texture | null): Button {
    const obj = createChildSceneObjectWithParentLayer(label + "Button", parent)
    const item = obj.createComponent(FlexItem.getTypeName()) as FlexItem
    item.flexShrink = 0
    const button = obj.createComponent(Button.getTypeName()) as Button
    button.setVariant({theme: "System3", shape: "Capsule", style: "Secondary"})
    button.setIsToggleable(true)
    button.size = BUTTON_SIZE
    button.initialize()
    const config: {text: string; textSize: number; leadingIcon?: Texture} = {text: label, textSize: TEXT_SIZE}
    if (icon) config.leadingIcon = icon
    const content: ElementContent = addContentToElement(obj, config)
    if (icon) content.leadingIconSize = ICON_SIZE
    return button
  }

  // Fallbacks are literal requireAsset thunks so Lens Studio bundles them statically; wired @inputs win.
  private loadIcon(input: Texture | undefined, name: string, fallback: () => Texture): Texture | null {
    if (input) return input
    try {
      return fallback()
    } catch (e) {
      print("[LoFiOfficeWindowControlsUI] icon missing: " + name)
      return null
    }
  }

  // ─── Interaction ─────────────────────────────────────────────────────

  private onSceneClicked(id: string): void {
    this.selectedScene = id
    this.sceneSelectedEvent.invoke(id)
    this.syncEvt.reset(0)
  }

  private onAmbienceClicked(): void {
    const desired = !this.ambienceOn
    this.ambienceOn = desired
    this.ambienceToggledEvent.invoke(desired)
    this.syncEvt.reset(0)
  }

  // ─── Render pushed state ─────────────────────────────────────────────

  private applyState(): void {
    if (!this.built) return
    for (const id of SCENE_IDS) {
      const b = this.sceneButtons[id]
      if (!b) continue
      const want = id === this.selectedScene
      if (b.isOn !== want) b.isOn = want
    }
    if (this.ambienceButton && this.ambienceButton.isOn !== this.ambienceOn) {
      this.ambienceButton.isOn = this.ambienceOn
    }
  }
}

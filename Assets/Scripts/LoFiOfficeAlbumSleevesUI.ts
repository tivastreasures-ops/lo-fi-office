import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {Button} from "UIKit.lspkg/Scripts/Components/Button/Button"
import {FlexLayout} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexItem} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {FlexDirection, FlexJustify, FlexAlign} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {RoundedRectangle} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {CanvasController} from "UIKit.lspkg/Scripts/Utility/CanvasController"
import {createChildSceneObjectWithParentLayer, setTransformZOffset} from "UIKit.lspkg/Scripts/Utility/SceneUtilities"

const BUTTER = new vec4(1.0, 0.92, 0.6, 1)

const FOOTPRINT_W = 40
const FOOTPRINT_H = 12
const CELL_SIZE = 12
const CELL_GAP = 2
const ART_SIZE = 10.6
const ART_CORNER = 0.8
const ART_Z = 0.6
const BORDER_SIZE = 0.4

interface SleeveCell {
  id: string
  button: Button
  art: RoundedRectangle | null
}

/**
 * Passive view: three album sleeves (beach / flower / moon) in a centered row.
 * Renders the pushed playing album (toggle highlight + butter border) and reports clicks.
 */
@component
export class LoFiOfficeAlbumSleevesUI extends BaseScriptComponent {
  @input
  @allowUndefined
  @hint("Sleeve art for the 'beach' album (falls back to Assets/beach_sleeve.png)")
  beachSleeve: Texture

  @input
  @allowUndefined
  @hint("Sleeve art for the 'flower' album (falls back to Assets/flower_sleeve.png)")
  flowerSleeve: Texture

  @input
  @allowUndefined
  @hint("Sleeve art for the 'moon' album (falls back to Assets/moon_sleeve.png)")
  moonSleeve: Texture

  private albumSelectedEvent = new Event<string>()
  public readonly onAlbumSelected: PublicApi<string> = this.albumSelectedEvent.publicApi()

  private playingAlbum: string | null = null
  private built = false
  private cells: SleeveCell[] = []
  private syncEvt: DelayedCallbackEvent | null = null

  onAwake(): void {
    this.syncEvt = this.createEvent("DelayedCallbackEvent")
    this.syncEvt.bind(() => this.applyState())
    this.createEvent("OnStartEvent").bind(() => this.build())
  }

  /** Highlight the given album's sleeve; null or unknown id clears the highlight. */
  public setPlayingAlbum(albumId: string | null): void {
    this.playingAlbum = this.isKnownAlbum(albumId) ? albumId : null
    if (this.built) {
      this.applyState()
    }
  }

  /** Currently highlighted album id, or null. */
  public getPlayingAlbum(): string | null {
    return this.playingAlbum
  }

  private isKnownAlbum(albumId: string | null): boolean {
    return albumId === "beach" || albumId === "flower" || albumId === "moon"
  }

  private loadTexture(input: Texture | undefined, which: string): Texture | null {
    if (input) return input
    try {
      let tex: Texture | null = null
      if (which === "beach") tex = requireAsset("../beach_sleeve.png") as Texture
      else if (which === "flower") tex = requireAsset("../flower_sleeve.png") as Texture
      else if (which === "moon") tex = requireAsset("../moon_sleeve.png") as Texture
      if (!tex) print("[LoFiOfficeAlbumSleevesUI] sleeve texture missing: " + which)
      return tex
    } catch (e) {
      print("[LoFiOfficeAlbumSleevesUI] sleeve texture missing: " + which + " (" + e + ")")
      return null
    }
  }

  private build(): void {
    if (this.built) return
    try {
      const panel = createChildSceneObjectWithParentLayer("LoFiOfficeAlbumSleevesUIPanel", this.sceneObject)
      const panelTr = panel.getTransform()
      panelTr.setLocalPosition(new vec3(0, 0, 0.5))
      panelTr.setLocalScale(vec3.one())
      new CanvasController(panel).ensure(new vec2(FOOTPRINT_W, FOOTPRINT_H))

      // No backing panel: the row container still begins its own layer at +0.1 cm.
      const row = createChildSceneObjectWithParentLayer("SleeveRow", panel)
      setTransformZOffset(row.getTransform(), 0.1)
      const flex = row.createComponent(FlexLayout.getTypeName()) as FlexLayout
      flex.direction = FlexDirection.Row
      flex.width = FOOTPRINT_W
      flex.height = FOOTPRINT_H
      flex.justifyContent = FlexJustify.Center
      flex.alignItems = FlexAlign.Center
      flex.columnGap = CELL_GAP

      const albums: {id: string; label: string; input: Texture | undefined}[] = [
        {id: "beach", label: "Beach", input: this.beachSleeve},
        {id: "flower", label: "Flower", input: this.flowerSleeve},
        {id: "moon", label: "Moon", input: this.moonSleeve}
      ]

      for (const album of albums) {
        this.cells.push(this.buildCell(row, album.id, album.label, this.loadTexture(album.input, album.id)))
      }

      flex.refreshChildren()

      this.built = true
      this.applyState()
      print("[LoFiOfficeAlbumSleevesUI] built")
    } catch (e) {
      print("[LoFiOfficeAlbumSleevesUI] build failed: " + e)
    }
  }

  private buildCell(row: SceneObject, id: string, label: string, texture: Texture | null): SleeveCell {
    const cell = createChildSceneObjectWithParentLayer("Sleeve_" + label, row)
    const item = cell.createComponent(FlexItem.getTypeName()) as FlexItem
    item.overrideWidth = CELL_SIZE
    item.overrideHeight = CELL_SIZE
    item.flexShrink = 0

    // (1) Toggleable button: its toggled visual is the playing highlight.
    const buttonObj = createChildSceneObjectWithParentLayer("Button", cell)
    const button = buttonObj.createComponent(Button.getTypeName()) as Button
    button.setVariant({theme: "System3", shape: "Rectangle", style: "Secondary"})
    button.setIsToggleable(true)
    button.size = new vec3(CELL_SIZE, CELL_SIZE, 1)
    button.initialize()
    button.onTriggerUp.add(() => this.handleClick(id))

    // (2) Sleeve art in front of the 1 cm-deep button face; no collider, so rays still hit the button.
    let art: RoundedRectangle | null = null
    const artObj = createChildSceneObjectWithParentLayer("SleeveArt", cell)
    setTransformZOffset(artObj.getTransform(), ART_Z)
    if (texture) {
      art = artObj.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
      art.size = new vec2(ART_SIZE, ART_SIZE)
      art.cornerRadius = ART_CORNER
      art.useTexture = true
      art.texture = texture
      art.border = false
      art.borderColor = BUTTER
      art.borderSize = BORDER_SIZE
      art.initialize()
    } else {
      artObj.enabled = false
      print("[LoFiOfficeAlbumSleevesUI] no art for '" + id + "', sleeve art hidden")
    }

    return {id, button, art}
  }

  private handleClick(id: string): void {
    // Optimistic local state; the owner will push the authoritative value via setPlayingAlbum.
    this.playingAlbum = id
    this.albumSelectedEvent.invoke(id)
    // Re-sync toggle visuals one frame later so the IK toggle state machine finishes first.
    if (this.syncEvt) this.syncEvt.reset(0)
  }

  private applyState(): void {
    if (!this.built) return
    for (const cell of this.cells) {
      const playing = cell.id === this.playingAlbum
      if (cell.button.isOn !== playing) {
        cell.button.isOn = playing
      }
      if (cell.art) {
        cell.art.border = playing
        if (playing) {
          cell.art.borderColor = BUTTER
          cell.art.borderSize = BORDER_SIZE
        }
      }
    }
  }
}

/**
 * Shared helpers for the Lo-Fi Office LEAF scenarios (test-only, not part of the Lens).
 */
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractablesByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {findSceneObjectByName, hasAncestorWithName, sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {Interactable} from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {LoFiOfficeMain} from "../LoFiOfficeMain"
import {SceneId, WINDOW_TEXTURES} from "../LoFiOfficeSceneContracts"

export const LOG = "[LoFiOfficeLeaf]"

export function log(msg: string): void {
  print(LOG + " " + msg)
}

/** Waits for LoFiOfficeRoot/LoFiOfficeMain and for the runtime-built UI to exist. */
export async function getMain(): Promise<LoFiOfficeMain> {
  let main: LoFiOfficeMain | null = null
  await waitUntil(
    () => {
      const root = findSceneObjectByName("LoFiOfficeRoot")
      if (!root) return false
      main = root.getComponent(LoFiOfficeMain.getTypeName()) as LoFiOfficeMain
      return !!main && main.getTaskCount() > 0
    },
    20000,
    () => "LoFiOfficeRoot / LoFiOfficeMain not ready (no seed tasks)",
  )
  return main!
}

/**
 * Finds an IK Interactable on a SceneObject named `name` that lives under an ancestor named `ancestor`.
 * Waits for runtime-built UI (UIKit Buttons are created in OnStart).
 */
export async function findButton(name: string, ancestor: string, timeoutMs: number = 10000): Promise<Interactable> {
  let found: Interactable | undefined
  await waitUntil(
    () => {
      found = findInteractablesByName(name, undefined, true).find((i) =>
        hasAncestorWithName(i.getSceneObject(), ancestor),
      )
      return !!found
    },
    timeoutMs,
    () => `Interactable "${name}" under "${ancestor}" not found`,
  )
  return found!
}

/** Real UI click through InteractionKit (DefaultLeafInteractor targets + triggers the Interactable). */
export async function click(interactor: DefaultLeafInteractor, target: Interactable): Promise<void> {
  log("click " + target.getSceneObject().name + " (parent " + (target.getSceneObject().getParent()?.name ?? "-") + ")")
  await interactor.trigger(target)
  await sleep(300)
}

export function newInteractor(): DefaultLeafInteractor {
  const i = new DefaultLeafInteractor()
  i.eventTimeoutMs = 10000
  return i
}

/** Texture currently bound on the window quad (WindowUnit/WindowSceneImage), read from the live material. */
export function windowTexture(): Texture | null {
  const quad = findSceneObjectByName("WindowSceneImage")
  if (!quad) return null
  const rmv = quad.getComponent("Component.RenderMeshVisual") as RenderMeshVisual
  if (!rmv || !rmv.mainMaterial) return null
  return (rmv.mainMaterial.mainPass.baseTex as Texture) ?? null
}

/** True if the live window material shows the sheet for `scene` (asset identity, not the controller's bookkeeping). */
export function windowShows(scene: SceneId): boolean {
  const tex = windowTexture()
  return !!tex && tex.isSame(WINDOW_TEXTURES[scene])
}

export function windowTextureName(): string {
  const tex = windowTexture()
  return tex ? tex.name : "<none>"
}

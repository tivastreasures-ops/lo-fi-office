/**
 * Done criterion 3 — dragging the wand toy near the sleeping cat wakes it and it swats.
 * Real input: an InteractionKit drag on the CatWand Interactable, moved toward the cat's chest while
 * the scenario polls the cat state every frame (swatting only lasts while the wand is held).
 * Secondary: debugSetWandHeld(true) test-API path.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {getInteractables} from "Leaf.lspkg/Interactors/InteractableUtils"
import {findSceneObjectByName, hasAncestorWithName, nextFrame, sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {Interactable} from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {InteractableManipulation} from "InteractionKit.lspkg/Components/Interaction/InteractableManipulation/InteractableManipulation"
import {getMain, log, newInteractor} from "./LoFiOfficeLeafHelpers"

const CAT_CHEST_UP_CM = 13.5 // half of the 27 cm cat sprite (LoFiOfficeCatController.spriteHeightCm / 2)
const STEP_CM = 1.0 // per drag-update ray offset

@component
export class LoFiOfficeCatWandScenario extends Scenario {
  async run(): Promise<void> {
    const main = await getMain()
    await sleep(500)

    const startState = main.getCatState()
    log("cat: start state=" + startState)
    expect(main.isCatAwake()).toBe(false)

    let wand: Interactable | undefined
    await waitUntil(
      () => {
        wand = getInteractables().find((i) => hasAncestorWithName(i.getSceneObject(), "CatWand"))
        return !!wand
      },
      10000,
      () => "no Interactable under CatWand",
    )
    const tipObj = findSceneObjectByName("WandTip")
    const pivotObj = findSceneObjectByName("CatSpritePivot")
    if (!tipObj || !pivotObj) throw new Error("WandTip / CatSpritePivot not found")

    const chest = () => pivotObj.getTransform().getWorldPosition().add(new vec3(0, CAT_CHEST_UP_CM, 0))
    const tip = () => tipObj.getTransform().getWorldPosition()
    const startDist = tip().distance(chest())
    const dir = chest().sub(tip()).normalize()
    const durationMs = Math.min(8000, Math.max(1500, ((startDist + 30) / STEP_CM) * 33))
    log(`cat: wand=${wand!.getSceneObject().name} startDist=${startDist.toFixed(1)}cm dragMs=${durationMs.toFixed(0)}`)

    // Poll the cat while the drag runs.
    let sawAwake = false
    let sawSwat = false
    let minDist = startDist
    let polling = true
    const poll = (async () => {
      while (polling) {
        if (main.isCatAwake()) sawAwake = true
        if (main.isCatSwatting()) sawSwat = true
        minDist = Math.min(minDist, tip().distance(chest()))
        await nextFrame()
      }
    })()

    const interactor = newInteractor()
    let dragError = ""
    let dragUpdates = 0
    let maxTipMove = 0
    const tipStart = tip()
    // LEAF's simulated ray starts at the camera with maxRaycastDistance 0, which makes IK's depth stretch
    // fling the wand toward the camera. Real hands don't do this; disable stretch for the simulated drag only.
    let wandRoot: SceneObject | null = wand!.getSceneObject()
    let manip: InteractableManipulation | null = null
    while (wandRoot && !manip) {
      const m = wandRoot.getComponent(InteractableManipulation.getTypeName()) as InteractableManipulation
      if (!isNull(m)) manip = m
      else wandRoot = wandRoot.getParent()
    }
    const prevStretch = manip ? manip.enableStretchZ : true
    if (manip) manip.enableStretchZ = false
    const unsubUpdate = wand!.onDragUpdate.add(() => {
      dragUpdates++
      maxTipMove = Math.max(maxTipMove, tip().distance(tipStart))
    })
    try {
      await interactor.drag(wand!, dir.uniformScale(STEP_CM), durationMs)
    } catch (e) {
      dragError = "" + e
    }
    unsubUpdate()
    if (manip) manip.enableStretchZ = prevStretch
    await sleep(200)
    polling = false
    await poll
    const tipEnd = tip()
    log(`cat: drag diag -> updates=${dragUpdates} maxTipMove=${maxTipMove.toFixed(1)}cm netMove=(${tipEnd.sub(tipStart).x.toFixed(1)},${tipEnd.sub(tipStart).y.toFixed(1)},${tipEnd.sub(tipStart).z.toFixed(1)}) dir=(${dir.x.toFixed(2)},${dir.y.toFixed(2)},${dir.z.toFixed(2)})`)
    log(`cat: real drag -> sawAwake=${sawAwake} sawSwat=${sawSwat} minTipDist=${minDist.toFixed(1)}cm endState=${main.getCatState()} dragError=${dragError || "none"}`)

    // Test-API path (deterministic): held wand in range -> swatting; release -> awake.
    main.debugSetWandHeld(true)
    await sleep(300)
    const apiSwat = main.isCatSwatting()
    const apiAwake = main.isCatAwake()
    main.debugSetWandHeld(false)
    await sleep(300)
    log(`cat: debugSetWandHeld(true) -> awake=${apiAwake} swatting=${apiSwat}; after release state=${main.getCatState()}`)
    expect(apiAwake).toBe(true)
    expect(apiSwat).toBe(true)
    expect(main.isCatSwatting()).toBe(false)

    // Primary assertion: the real drag woke the cat and made it swat.
    expect(dragError).toBe("")
    expect(sawAwake).toBe(true)
    expect(sawSwat).toBe(true)
    log("cat: PASS")
  }
}

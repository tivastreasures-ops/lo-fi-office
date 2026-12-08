/**
 * Done criterion 1 — choose the window scene (forest / beach / rain) or close it (curtains).
 * Real UI: clicks the UIKit buttons under WindowControls via InteractionKit.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {SceneId, WINDOW_TEXTURE_NAMES} from "../LoFiOfficeSceneContracts"
import {click, findButton, getMain, log, newInteractor, windowShows, windowTextureName} from "./LoFiOfficeLeafHelpers"

const STEPS: {button: string; scene: SceneId}[] = [
  {button: "BeachButton", scene: "beach"},
  {button: "RainButton", scene: "rain"},
  {button: "CloseButton", scene: "curtains"},
  {button: "ForestButton", scene: "forest"},
]

@component
export class LoFiOfficeWindowSceneScenario extends Scenario {
  async run(): Promise<void> {
    const main = await getMain()
    await sleep(500)
    const interactor = newInteractor()
    log("window: start scene=" + main.getScene() + " tex=" + windowTextureName())

    for (const step of STEPS) {
      const button = await findButton(step.button, "WindowControls")
      await click(interactor, button)
      log(`window: after ${step.button} scene=${main.getScene()} ctrlTex=${main.getWindowTextureName()} liveTex=${windowTextureName()}`)
      expect(main.getScene()).toBe(step.scene)
      expect(main.getWindowTextureName()).toBe(WINDOW_TEXTURE_NAMES[step.scene])
      expect(windowShows(step.scene)).toBe(true)
    }
    log("window: PASS")
  }
}

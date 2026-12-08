/**
 * Done criterion 2 — ambience turns on/off, and keeps playing (last open scene) when the window is closed.
 * Real UI: AmbienceButton, BeachButton and CloseButton under WindowControls.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {click, findButton, getMain, log, newInteractor} from "./LoFiOfficeLeafHelpers"

@component
export class LoFiOfficeAmbienceScenario extends Scenario {
  async run(): Promise<void> {
    const main = await getMain()
    await sleep(500)
    const interactor = newInteractor()
    const ambience = await findButton("AmbienceButton", "WindowControls")

    // Make sure we begin from "on" (seeded default) — if not, one click turns it on.
    if (!main.isAmbiencePlaying()) {
      log("ambience: was off at start, clicking to turn on")
      await click(interactor, ambience)
    }
    await waitUntil(() => main.isAmbiencePlaying(), 3000, () => "ambience never started")
    log("ambience: on, scene=" + main.getAmbienceScene())

    // Off
    await click(interactor, ambience)
    await waitUntil(() => !main.isAmbiencePlaying(), 3000, () => "ambience did not stop")
    expect(main.isAmbiencePlaying()).toBe(false)
    log("ambience: off OK")

    // On again
    await click(interactor, ambience)
    await waitUntil(() => main.isAmbiencePlaying(), 3000, () => "ambience did not restart")
    expect(main.isAmbiencePlaying()).toBe(true)
    log("ambience: on OK")

    // Open the beach, then close the window: audio keeps playing the beach.
    await click(interactor, await findButton("BeachButton", "WindowControls"))
    expect(main.getScene()).toBe("beach")
    await waitUntil(() => main.getAmbienceScene() === "beach" && main.isAmbiencePlaying(), 3000, () =>
      "ambience scene=" + main.getAmbienceScene(),
    )
    await click(interactor, await findButton("CloseButton", "WindowControls"))
    await sleep(500)
    log(`ambience: after close scene=${main.getScene()} ambienceScene=${main.getAmbienceScene()} playing=${main.isAmbiencePlaying()}`)
    expect(main.getScene()).toBe("curtains")
    expect(main.isAmbiencePlaying()).toBe(true)
    expect(main.getAmbienceScene()).toBe("beach")

    // Test-API cross-check named in the task: setScene('curtains') keeps the last open scene audible.
    main.setScene("rain")
    await sleep(300)
    main.setScene("curtains")
    await sleep(300)
    expect(main.isAmbiencePlaying()).toBe(true)
    expect(main.getAmbienceScene()).toBe("rain")
    log("ambience: PASS")
  }
}

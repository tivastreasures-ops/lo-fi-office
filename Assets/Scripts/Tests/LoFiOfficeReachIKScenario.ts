/**
 * Reachability — an IK avatar presses one control from each panel the way a standing user would.
 * A trigger that fails to converge / times out is a placement finding, not a test bug.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {createIKInteractor} from "Leaf.lspkg/Interactors/interactor/ik/visualizer/BitmojiAvatar"
import {findButton, getMain, log} from "./LoFiOfficeLeafHelpers"

@component
export class LoFiOfficeReachIKScenario extends Scenario {
  async run(): Promise<void> {
    const main = await getMain()
    await sleep(500)
    // Diagnostic: what does a straight ray from the camera to each target hit first?
    const cam = findSceneObjectByName("Camera Object")
    for (const [name, anc] of [["RainButton", "WindowControls"], ["Button", "Sleeve_Moon"], ["TaskButton", "TaskRow2"]]) {
      const b = await findButton(name, anc)
      const p = b.getTransform().getWorldPosition()
      const head = cam ? cam.getTransform().getWorldPosition() : vec3.zero()
      for (const [tag, from] of [["head", head], ["rShoulder", head.add(new vec3(18, -22, -5))], ["rHandFwd", head.add(new vec3(20, -30, -35))]] as [string, vec3][]) {
        const to = from.add(p.sub(from).uniformScale(1.5))
        await new Promise<void>((resolve) => {
          const probe = Physics.createGlobalProbe()
          probe.rayCastAll(from, to, (hits) => {
            const names = hits.map((h) => {
              const o = h.collider.getSceneObject()
              return (o.getParent() ? o.getParent().name + "/" : "") + o.name + "@" + h.distance.toFixed(0)
            }).join(", ")
            log(`ik-probe[${tag}]: ${anc}/${name} pos=(${p.x.toFixed(0)},${p.y.toFixed(0)},${p.z.toFixed(0)}) hits=[${names}]`)
            resolve()
          })
        })
      }
    }
    const ik = createIKInteractor()

    // Each panel is tried independently so one unreachable control doesn't hide the others' results.
    const failures: string[] = []
    const attempt = async (label: string, name: string, anc: string, check: () => boolean) => {
      try {
        await ik.trigger(await findButton(name, anc))
        await sleep(500)
        const ok = check()
        log(`ik: ${label} -> ${ok ? "OK" : "triggered but state unchanged"}`)
        if (!ok) failures.push(label + " (state unchanged)")
      } catch (e) {
        log(`ik: ${label} -> UNREACHABLE: ${e}`)
        failures.push(label + " (" + e + ")")
      }
    }

    await attempt("window RainButton", "RainButton", "WindowControls", () => main.getScene() === "rain")
    await attempt("record Sleeve_Moon", "Button", "Sleeve_Moon", () => main.getPlayingAlbum() === "moon")
    const before = main.isTaskDone(2)
    await attempt("todo TaskRow2", "TaskButton", "TaskRow2", () => main.isTaskDone(2) === !before)

    log("ik: " + (failures.length === 0 ? "PASS" : "FAIL " + failures.join("; ")))
    expect(failures.length).toBe(0)
  }
}

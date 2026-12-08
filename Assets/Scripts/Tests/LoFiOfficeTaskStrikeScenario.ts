/**
 * Done criterion 4 — clicking a task draws a line through it.
 * Real UI: TodoUnit/.../TaskRow0/TaskButton (UIKit Button) via InteractionKit.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObject, hasAncestorWithName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {click, findButton, getMain, log, newInteractor} from "./LoFiOfficeLeafHelpers"

@component
export class LoFiOfficeTaskStrikeScenario extends Scenario {
  async run(): Promise<void> {
    const main = await getMain()
    await sleep(500)
    const interactor = newInteractor()

    const before = main.isTaskDone(0)
    log(`task: row0 text="${main.getTaskText(0)}" done=${before} struck=${main.isTaskStruck(0)}`)

    const rowButton = await findButton("TaskButton", "TaskRow0")
    expect(hasAncestorWithName(rowButton.getSceneObject(), "TodoUnit")).toBe(true)
    await click(interactor, rowButton)
    await sleep(300)

    const strikeObj = findSceneObject(
      (o) => (o.name === "StrikeLine" && !!o.getParent() && o.getParent()!.name === "TaskRow0" ? o : undefined),
    )
    log(`task: after click done=${main.isTaskDone(0)} struck=${main.isTaskStruck(0)} StrikeLine.enabled=${strikeObj ? strikeObj.enabled : "n/a"}`)
    expect(main.isTaskDone(0)).toBe(!before)
    expect(main.isTaskStruck(0)).toBe(!before)
    if (strikeObj) expect(strikeObj.enabled).toBe(!before)
    // Other rows untouched.
    expect(main.isTaskStruck(1)).toBe(main.isTaskDone(1))

    // Click again: line removed (toggle back).
    await click(interactor, rowButton)
    await sleep(300)
    log(`task: after 2nd click done=${main.isTaskDone(0)} struck=${main.isTaskStruck(0)}`)
    expect(main.isTaskDone(0)).toBe(before)
    expect(main.isTaskStruck(0)).toBe(before)
    log("task: PASS")
  }
}

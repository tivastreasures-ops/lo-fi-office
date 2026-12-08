/**
 * Extra — delete a task (real UI: TaskRow1/DeleteButton) and rename a task (test API editTask:
 * the Edit button opens the SPECS AR keyboard, which preview does not provide).
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {click, findButton, getMain, log, newInteractor} from "./LoFiOfficeLeafHelpers"

@component
export class LoFiOfficeTaskEditDeleteScenario extends Scenario {
  async run(): Promise<void> {
    const main = await getMain()
    await sleep(500)
    const interactor = newInteractor()

    // ---- Delete via the real row button ----
    const countBefore = main.getTaskCount()
    expect(countBefore).toBeGreaterThan(2)
    const texts: string[] = []
    for (let i = 0; i < countBefore; i++) texts.push(main.getTaskText(i))
    log(`delete: before count=${countBefore} texts=${JSON.stringify(texts)}`)

    await click(interactor, await findButton("DeleteButton", "TaskRow1"))
    await sleep(300)
    const after: string[] = []
    for (let i = 0; i < main.getTaskCount(); i++) after.push(main.getTaskText(i))
    log(`delete: after count=${main.getTaskCount()} texts=${JSON.stringify(after)}`)
    expect(main.getTaskCount()).toBe(countBefore - 1)
    expect(main.getTaskText(0)).toBe(texts[0])
    expect(main.getTaskText(1)).toBe(texts[2]) // rows shifted up
    expect(after.indexOf(texts[1])).toBe(-1)

    // ---- Edit button in preview: keyboard unavailable -> must be a safe no-op ----
    const text0 = main.getTaskText(0)
    await click(interactor, await findButton("EditButton", "TaskRow0"))
    await sleep(500)
    log(`edit: EditButton click (preview, no AR keyboard) -> text0="${main.getTaskText(0)}" count=${main.getTaskCount()}`)
    expect(main.getTaskCount()).toBe(countBefore - 1)

    // ---- Rename via test API, done state kept ----
    if (!main.isTaskDone(0)) main.toggleTask(0)
    await sleep(200)
    expect(main.isTaskDone(0)).toBe(true)
    main.editTask(0, "Renamed")
    await sleep(300)
    log(`edit: editTask(0,'Renamed') -> text0="${main.getTaskText(0)}" done=${main.isTaskDone(0)} struck=${main.isTaskStruck(0)} (was "${text0}")`)
    expect(main.getTaskText(0)).toBe("Renamed")
    expect(main.isTaskDone(0)).toBe(true)
    expect(main.isTaskStruck(0)).toBe(true)
    expect(main.getTaskCount()).toBe(countBefore - 1)
    log("edit/delete: PASS")
  }
}

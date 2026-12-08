/**
 * Done criterion 5 — clicking an album sleeve plays that album.
 * Real UI: AlbumSleeves/.../Sleeve_<Album>/Button (UIKit Button) via InteractionKit.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {click, findButton, getMain, log, newInteractor} from "./LoFiOfficeLeafHelpers"

const SLEEVES: {cell: string; album: string}[] = [
  {cell: "Sleeve_Flower", album: "flower"},
  {cell: "Sleeve_Moon", album: "moon"},
  {cell: "Sleeve_Beach", album: "beach"},
]

@component
export class LoFiOfficeRecordScenario extends Scenario {
  async run(): Promise<void> {
    const main = await getMain()
    await sleep(500)
    const interactor = newInteractor()
    log(`record: start album=${main.getPlayingAlbum()} spinning=${main.isRecordSpinning()}`)

    for (const s of SLEEVES) {
      const button = await findButton("Button", s.cell)
      await click(interactor, button)
      await sleep(300)
      log(`record: after ${s.cell} album=${main.getPlayingAlbum()} spinning=${main.isRecordSpinning()}`)
      expect(main.getPlayingAlbum()).toBe(s.album)
      expect(main.isRecordSpinning()).toBe(true)
    }
    log("record: PASS")
  }
}

import {scenariosIndex} from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator"
import {ScenarioMetadata} from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata"
import {LoFiOfficeWindowSceneScenario} from "./LoFiOfficeWindowSceneScenario"
import {LoFiOfficeAmbienceScenario} from "./LoFiOfficeAmbienceScenario"
import {LoFiOfficeCatWandScenario} from "./LoFiOfficeCatWandScenario"
import {LoFiOfficeTaskStrikeScenario} from "./LoFiOfficeTaskStrikeScenario"
import {LoFiOfficeRecordScenario} from "./LoFiOfficeRecordScenario"
import {LoFiOfficeTaskEditDeleteScenario} from "./LoFiOfficeTaskEditDeleteScenario"
import {LoFiOfficeReachIKScenario} from "./LoFiOfficeReachIKScenario"

@component
export class LeafIndex extends BaseScriptComponent {
  @scenariosIndex
  static scenariosIndex: ScenarioMetadata[] = [
    {id: "1-window-scene", typename: LoFiOfficeWindowSceneScenario.getTypeName()},
    {id: "2-ambience", typename: LoFiOfficeAmbienceScenario.getTypeName()},
    {id: "3-cat-wand", typename: LoFiOfficeCatWandScenario.getTypeName()},
    {id: "4-task-strike", typename: LoFiOfficeTaskStrikeScenario.getTypeName()},
    {id: "5-record", typename: LoFiOfficeRecordScenario.getTypeName()},
    {id: "6-task-edit-delete", typename: LoFiOfficeTaskEditDeleteScenario.getTypeName()},
    {id: "7-reach-ik", typename: LoFiOfficeReachIKScenario.getTypeName()},
  ]
}

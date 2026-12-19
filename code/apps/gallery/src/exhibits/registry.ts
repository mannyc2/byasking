import type { Exhibit, ExhibitGroup } from "../core/exhibit.ts"
import { codeWalkExhibit } from "./code-walk.exhibit.ts"
import { pressableExhibit } from "./action.exhibit.ts"
import { choiceExhibit } from "./choice.exhibit.ts"
import { commandExhibit } from "./command.exhibit.ts"
import { dialogExhibit } from "./dialog.exhibit.ts"
import { disclosureExhibit } from "./disclosure.exhibit.ts"
import { factsExhibit } from "./facts.exhibit.ts"
import { graphExhibit } from "./graph.exhibit.ts"
import { iconExhibit } from "./icon.exhibit.ts"
import { layoutExhibit } from "./layout.exhibit.ts"
import { linkExhibit } from "./link.exhibit.ts"
import { meterExhibit } from "./meter.exhibit.ts"
import { noticeExhibit } from "./notice.exhibit.ts"
import { peekExhibit } from "./peek.exhibit.ts"
import { pickerExhibit } from "./picker.exhibit.ts"
import { plotExhibit } from "./plot.exhibit.ts"
import { secretExhibit } from "./secret.exhibit.ts"
import { sessionStageExhibit } from "./session-stage.exhibit.ts"
import { sheetExhibit } from "./sheet.exhibit.ts"
import { signalExhibit } from "./signal.exhibit.ts"
import { stagePrimitivesExhibit } from "./stage.exhibit.ts"
import { statedGuessExhibit } from "./stated-guess.exhibit.ts"
import { stepsExhibit } from "./steps.exhibit.ts"
import { tabsExhibit } from "./tabs.exhibit.ts"
import { textFieldExhibit } from "./text-field.exhibit.ts"
import { toastExhibit } from "./toast.exhibit.ts"
import { todayScreenExhibit } from "./today.exhibit.ts"
import { toggleExhibit } from "./toggle.exhibit.ts"
import { tokensScaleExhibit, tokensTypeExhibit } from "./tokens.exhibit.ts"
import { tokensColourExhibit } from "./tokens-colour.exhibit.ts"

export const EXHIBIT_GROUPS: ReadonlyArray<ExhibitGroup> = [
  "Screens",
  "Session",
  "Primitives",
  "Fields",
  "Overlays",
  "Tokens"
]

export const EXHIBITS: ReadonlyArray<Exhibit> = [
  sessionStageExhibit,
  todayScreenExhibit,
  statedGuessExhibit,
  pressableExhibit,
  signalExhibit,
  linkExhibit,
  iconExhibit,
  factsExhibit,
  meterExhibit,
  stepsExhibit,
  noticeExhibit,
  disclosureExhibit,
  tabsExhibit,
  commandExhibit,
  textFieldExhibit,
  choiceExhibit,
  toggleExhibit,
  secretExhibit,
  pickerExhibit,
  dialogExhibit,
  sheetExhibit,
  peekExhibit,
  toastExhibit,
  layoutExhibit,
  stagePrimitivesExhibit,
  graphExhibit,
  codeWalkExhibit,
  plotExhibit,
  tokensColourExhibit,
  tokensTypeExhibit,
  tokensScaleExhibit
]

export const DEFAULT_EXHIBIT: Exhibit = sessionStageExhibit

export const exhibitById = (id: string): Exhibit | undefined => EXHIBITS.find((e) => e.id === id)

export const exhibitsByGroup = (group: ExhibitGroup, query: string): ReadonlyArray<Exhibit> => {
  const needle = query.trim().toLowerCase()
  return EXHIBITS.filter(
    (e) =>
      e.group === group &&
      (needle === "" ||
        e.title.toLowerCase().includes(needle) ||
        e.summary.toLowerCase().includes(needle) ||
        e.id.toLowerCase().includes(needle))
  )
}

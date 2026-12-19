import type { Exhibit, ExhibitGroup } from "../core/exhibit.ts"
import { codeWalkExhibit } from "./code-walk.exhibit.ts"
import { pressableExhibit, textFieldExhibit } from "./action.exhibit.ts"
import { layoutExhibit } from "./layout.exhibit.ts"
import { sessionStageExhibit } from "./session-stage.exhibit.ts"
import { signalExhibit } from "./signal.exhibit.ts"
import { stagePrimitivesExhibit } from "./stage.exhibit.ts"
import { statedGuessExhibit } from "./stated-guess.exhibit.ts"
import { todayScreenExhibit } from "./today.exhibit.ts"
import { tokensScaleExhibit, tokensTypeExhibit } from "./tokens.exhibit.ts"
import { tokensColourExhibit } from "./tokens-colour.exhibit.ts"

export const EXHIBIT_GROUPS: ReadonlyArray<ExhibitGroup> = ["Screens", "Session", "Primitives", "Tokens"]

export const EXHIBITS: ReadonlyArray<Exhibit> = [
  sessionStageExhibit,
  todayScreenExhibit,
  statedGuessExhibit,
  pressableExhibit,
  signalExhibit,
  textFieldExhibit,
  layoutExhibit,
  stagePrimitivesExhibit,
  codeWalkExhibit,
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

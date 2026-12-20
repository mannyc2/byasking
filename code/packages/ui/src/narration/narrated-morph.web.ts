import { Stack } from "@tutor/design-system/web"
import { Html } from "effect/ui/html"
import { CodeMorph } from "../code-morph/code-morph.web.ts"
import {
  narratedParts,
  NarratedMorphLogic,
  NarratedMorphMessage as Message,
  type NarratedMorphOptions
} from "./narrated-morph.logic.ts"
import { NarrationBar } from "./narration.web.ts"

export const NarratedMorphComponent = Html.component(NarratedMorphLogic).make({
  view: (h, model) => {
    const { bar, code } = narratedParts(h.props, model)
    return Stack(h, { gap: 6 }).children(
      CodeMorph(h, { ...code, onStep: (index) => Message.SteppedCode({ index }) }),
      NarrationBar(h, { ...bar, onMove: (clock) => Message.MovedClock({ clock }) })
    )
  }
})

export const NarratedMorph = <M>(h: Html.H<M>, { key, ...props }: NarratedMorphOptions) =>
  NarratedMorphComponent(h, { key, props })

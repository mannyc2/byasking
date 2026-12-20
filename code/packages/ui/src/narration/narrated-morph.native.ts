import * as Native from "@effect/ui-native/Native"
import { Stack } from "@tutor/design-system/native"
import { kitHelper } from "@tutor/design-system/native/theme"
import { CodeMorph } from "../code-morph/code-morph.native.ts"
import {
  narratedParts,
  NarratedMorphLogic,
  NarratedMorphMessage as Message,
  type NarratedMorphOptions
} from "./narrated-morph.logic.ts"
import { NarrationBar } from "./narration.native.ts"

export const NarratedMorphComponent = Native.component(NarratedMorphLogic).make({
  view: (h, model) => {
    const { bar, code } = narratedParts(h.props, model)
    return Stack(h, { gap: 6 }).children(
      CodeMorph(h, { ...code, onStep: (index) => Message.SteppedCode({ index }) }),
      NarrationBar(h, { ...bar, onMove: (clock) => Message.MovedClock({ clock }) })
    )
  }
})

export const NarratedMorph = <M>(h: Native.Tags<M>, { key, ...props }: NarratedMorphOptions) =>
  NarratedMorphComponent(kitHelper(h), { key, props })

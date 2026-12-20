import type { Native } from "@effect/ui-native"
import { ChoiceGroup, Pressable, Stack } from "@tutor/design-system/native"
import { confidenceChoices, type ConfidencePickerOptions, skipButton } from "./confidence-picker.logic.ts"

/** The segments take the whole width on iOS, so Skip goes under them. */
export const ConfidencePicker = <M>(h: Native.Tags<M>, o: ConfidencePickerOptions<M>) => {
  const skip = skipButton(o)
  return Stack(h, { gap: 2 }).children(
    ChoiceGroup(h, confidenceChoices(o)),
    skip !== undefined && h.view.style({ alignItems: "center" }).children(Pressable(h, skip))
  )
}

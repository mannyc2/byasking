import type { OpenTui } from "@effect/ui-opentui"
import { ChoiceGroup, Pressable, Stack } from "@tutor/design-system/tui"
import { confidenceChoices, type ConfidencePickerOptions, skipButton } from "./confidence-picker.logic.ts"

export const ConfidencePicker = <M>(h: OpenTui.Tags<M>, o: ConfidencePickerOptions<M>) => {
  const skip = skipButton(o)
  return Stack(h).children(ChoiceGroup(h, confidenceChoices(o)), skip !== undefined && Pressable(h, skip))
}

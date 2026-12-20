import { ChoiceGroup, Pressable, Row } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { confidenceChoices, type ConfidencePickerOptions, skipButton } from "./confidence-picker.logic.ts"

export const ConfidencePicker = <M>(h: Html.H<M>, o: ConfidencePickerOptions<M>) => {
  const skip = skipButton(o)
  return Row(h, { gap: 3, align: "end", wrap: true }).children(
    ChoiceGroup(h, confidenceChoices(o)),
    skip !== undefined && Pressable(h, skip)
  )
}

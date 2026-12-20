import type { Native } from "@effect/ui-native"
import { Box, ChoiceGroup, Stack } from "@tutor/design-system/native"
import { Caption } from "../caption/caption.native.ts"
import { StatedGuess } from "../stated-guess/stated-guess.native.ts"
import { type AppearanceOptions, motionGuess, paceChoices, previewCaption, themeGroup } from "./appearance.logic.ts"

/** iOS has no slider of ours until its Swift module lands, so the pace is one of a few set ones. */
export const Appearance = <M>(h: Native.Tags<M>, o: AppearanceOptions<M>) =>
  Stack(h, { gap: 6 }).children(
    ChoiceGroup(h, themeGroup(o)),
    Stack(h, { gap: 3 }).children(
      ChoiceGroup(h, paceChoices(o)),
      Box(h, { pad: 5, surface: "surface", line: true, radius: 2 }).children(Caption(h, previewCaption(o)))
    ),
    StatedGuess(h, motionGuess(o))
  )

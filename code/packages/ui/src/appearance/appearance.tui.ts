import type { OpenTui } from "@effect/ui-opentui"
import { Box, ChoiceGroup, Stack } from "@tutor/design-system/tui"
import { Caption } from "../caption/caption.tui.ts"
import { StatedGuess } from "../stated-guess/stated-guess.tui.ts"
import { type AppearanceOptions, motionGuess, paceChoices, previewCaption, themeGroup } from "./appearance.logic.ts"

/** The pace is one of a few set ones, since a slider in a terminal moves a cell at a time. */
export const Appearance = <M>(h: OpenTui.Tags<M>, o: AppearanceOptions<M>) =>
  Stack(h, { gap: 4 }).children(
    ChoiceGroup(h, themeGroup(o)),
    ChoiceGroup(h, paceChoices(o)),
    Box(h, { pad: 4, surface: "surface", line: true }).children(Caption(h, previewCaption(o))),
    StatedGuess(h, motionGuess(o))
  )

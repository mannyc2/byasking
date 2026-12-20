import { Box, ChoiceGroup, Slider, Stack } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { Caption } from "../caption/caption.web.ts"
import { StatedGuess } from "../stated-guess/stated-guess.web.ts"
import { type AppearanceOptions, motionGuess, paceSlider, previewCaption, themeGroup } from "./appearance.logic.ts"

export const Appearance = <M>(h: Html.H<M>, o: AppearanceOptions<M>) =>
  Stack(h, { gap: 6 })
    .class("c-settings")
    .children(
      ChoiceGroup(h, themeGroup(o)),
      Stack(h, { gap: 3 }).children(
        Slider(h, paceSlider(o)),
        // A preview of the words at that pace, on the stage's own surface.
        Box(h, { pad: 5, surface: "surface", line: true, radius: 2 })
          .attrs({ role: "group", "aria-label": "Preview" })
          .children(Caption(h, previewCaption(o)))
      ),
      StatedGuess(h, motionGuess(o))
    )

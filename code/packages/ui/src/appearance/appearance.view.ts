import type { Kit } from "../kit/kit.ts"
import { type AppearanceOptions, motionGroup, themeGroup } from "./appearance.logic.ts"

export const Appearance = <M>(Ui: Kit<M>, o: AppearanceOptions<M>) =>
  Ui.Wrap(
    "c-settings",
    Ui.Panel(
      { label: "Appearance" },
      Ui.Stack({ gap: Ui.surface === "tui" ? 4 : 6 }).children(
        Ui.ChoiceGroup(themeGroup(o)),
        Ui.ChoiceGroup(motionGroup(o))
      )
    )
  )

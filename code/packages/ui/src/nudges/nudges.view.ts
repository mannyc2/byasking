import type { Content, Kit } from "../kit/kit.ts"
import { nudgeChannels, type NudgesOptions, nudgeSwitch, nudgeTypedTime } from "./nudges.logic.ts"

/** The web has a `time` field. Elsewhere the time is typed, and checked as it's typed. */
export const Nudges = <M>(Ui: Kit<M>, o: NudgesOptions<M>, time: Content<M> = Ui.TextField(nudgeTypedTime(o))) => {
  const channels = nudgeChannels(o)
  return Ui.Wrap(
    "c-settings",
    Ui.Panel(
      { label: "Notifications" },
      Ui.Stack({ gap: 5 }).children(
        Ui.Switch(nudgeSwitch(o)),
        o.enabled && time,
        channels !== undefined && Ui.ChoiceGroup(channels)
      )
    )
  )
}

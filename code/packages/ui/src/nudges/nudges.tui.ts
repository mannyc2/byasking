import type { OpenTui } from "@effect/ui-opentui"
import { ChoiceGroup, Stack, Switch, TextField } from "@tutor/design-system/tui"
import { nudgeChannels, type NudgesOptions, nudgeSwitch, nudgeTypedTime } from "./nudges.logic.ts"

export interface TerminalNudgesOptions<M> extends NudgesOptions<M> {
  /** Email is the only way they go out, so there's nothing to pick. */
  readonly emailOnly?: boolean
}

/** The time is typed, and checked as it's typed. */
export const Nudges = <M>(h: OpenTui.Tags<M>, o: TerminalNudgesOptions<M>) =>
  Stack(h, { gap: 4 }).children(
    Switch(h, nudgeSwitch(o)),
    o.enabled && TextField(h, nudgeTypedTime(o)),
    o.enabled && o.emailOnly !== true && ChoiceGroup(h, nudgeChannels(o))
  )

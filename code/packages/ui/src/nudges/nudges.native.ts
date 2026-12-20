import type { Native } from "@effect/ui-native"
import { ChoiceGroup, Stack, Switch, TextField } from "@tutor/design-system/native"
import { nudgeChannels, type NudgesOptions, nudgeSwitch, nudgeTypedTime } from "./nudges.logic.ts"

/** iOS has no time field of ours until its Swift module lands, so the time is typed, and checked as it's typed. */
export const Nudges = <M>(h: Native.Tags<M>, o: NudgesOptions<M>) =>
  Stack(h, { gap: 5 }).children(
    Switch(h, nudgeSwitch(o)),
    o.enabled && Stack(h, { gap: 5 }).children(TextField(h, nudgeTypedTime(o)), ChoiceGroup(h, nudgeChannels(o)))
  )

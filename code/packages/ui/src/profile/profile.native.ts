import type { Native } from "@effect/ui-native"
import { Facts, Icon, Pressable, Row, Stack, Text, TextField } from "@tutor/design-system/native"
import { StatedGuess } from "../stated-guess/stated-guess.native.ts"
import { profileFacts, profileForm, type ProfileOptions, profileStatus, profileZone } from "./profile.logic.ts"
import { Status } from "../sign-in-form/status.native.ts"

export const Profile = <M>(h: Native.Tags<M>, o: ProfileOptions<M>) => {
  const { name, save } = profileForm(o)
  return Stack(h, { gap: 6 }).children(
    Stack(h, { gap: 3 }).children(
      TextField(h, name),
      Row(h, { gap: 3 }).children(
        Pressable(h, save),
        o.state._tag === "Saved" &&
          Row(h, { gap: 1 }).children(
            Icon(h, { name: "check", role: "small" }),
            Text(h, { role: "small" }).children("Saved")
          )
      )
    ),
    Facts(h, { layout: "rows" }, profileFacts(o)),
    StatedGuess(h, profileZone(o)),
    // A failure is on the field, which says it itself.
    Status(h, `${o.key}:status`, { text: o.state._tag === "Failed" ? "" : profileStatus(o) })
  )
}

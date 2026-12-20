import type { OpenTui } from "@effect/ui-opentui"
import { Facts, Pressable, Row, Stack, Text, TextField } from "@tutor/design-system/tui"
import { StatedGuess } from "../stated-guess/stated-guess.tui.ts"
import { profileFacts, profileForm, type ProfileOptions, profileZone } from "./profile.logic.ts"

export const Profile = <M>(h: OpenTui.Tags<M>, o: ProfileOptions<M>) => {
  const { name, save } = profileForm(o)
  return Stack(h, { gap: 4 }).children(
    TextField(h, name),
    Row(h, { gap: 3 }).children(Pressable(h, save), o.state._tag === "Saved" && Text(h).children("✓ Saved")),
    Facts(h, { layout: "rows" }, profileFacts(o)),
    StatedGuess(h, profileZone(o))
  )
}

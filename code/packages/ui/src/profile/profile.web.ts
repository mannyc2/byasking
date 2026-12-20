import { Announce, Facts, Icon, Pressable, Row, Stack, Text, TextField } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { StatedGuess } from "../stated-guess/stated-guess.web.ts"
import { profileFacts, profileForm, type ProfileOptions, profileStatus, profileZone } from "./profile.logic.ts"

export const Profile = <M>(h: Html.H<M>, o: ProfileOptions<M>) => {
  const { name, save } = profileForm(o)
  return Stack(h, { gap: 6 })
    .class("c-settings")
    .children(
      Stack(h, { gap: 3, align: "start" }).children(
        h.div.class("c-settings-field").children(TextField(h, name)),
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
      Announce(h, { text: profileStatus(o) })
    )
}

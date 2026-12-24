import type { Kit } from "../kit/kit.ts"
import {
  profileFace,
  profileFacts,
  profileForm,
  profileHead,
  type ProfileOptions,
  profileStatus,
  profileZone
} from "./profile.logic.ts"

export const Profile = <M>(Ui: Kit<M>, o: ProfileOptions<M>) => {
  const { name, save } = profileForm(o)
  const web = Ui.surface === "web"
  // On a phone the field says a failure itself.
  const status = Ui.surface === "native" && o.state._tag === "Failed" ? "" : profileStatus(o)
  return Ui.look(Ui.Stack({ gap: 4 }), { web: "c-settings" }).children(
    Ui.Panel(
      profileHead(o),
      Ui.Stack({ gap: web ? 5 : 4, align: web ? "start" : "stretch" }).children(
        Ui.surface === "tui" && Ui.Facts({ layout: "rows" }, profileFacts(o)),
        Ui.Wrap("c-settings-field", Ui.TextField(name)),
        Ui.Wrap("c-settings-field", Ui.SelectField(profileZone(o))),
        Ui.Row({ gap: 3 }).children(
          Ui.Pressable(save),
          o.state._tag === "Saved" && Ui.Badge({ label: "Saved", tone: "done" })
        )
      ),
      { lead: Ui.Avatar({ name: profileFace(o), size: "large" }) }
    ),
    Ui.Announce({ key: `${o.key}:status`, text: status })
  )
}

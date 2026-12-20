import { Announce, Pressable, SecretField, Stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import {
  tutorKeyAction,
  tutorKeyField,
  tutorKeyIntro,
  type TutorKeyOptions,
  tutorKeyStatus
} from "./tutor-key.logic.ts"

export const TutorKey = <M>(h: Html.H<M>, o: TutorKeyOptions<M>) =>
  Stack(h, { gap: 4, align: "start" })
    .class("c-settings")
    .children(
      Text(h, { tone: "quiet" }).class("c-settings-words").children(tutorKeyIntro),
      h.div.class("c-settings-field").children(SecretField(h, tutorKeyField(o))),
      Pressable(h, tutorKeyAction(o)),
      Announce(h, { text: tutorKeyStatus(o) })
    )

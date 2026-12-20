import type { OpenTui } from "@effect/ui-opentui"
import { Pressable, SecretField, Stack, Text } from "@tutor/design-system/tui"
import { tutorKeyAction, tutorKeyField, tutorKeyIntro, type TutorKeyOptions } from "./tutor-key.logic.ts"

export const TutorKey = <M>(h: OpenTui.Tags<M>, o: TutorKeyOptions<M>) =>
  Stack(h, { gap: 4 }).children(
    Text(h, { tone: "quiet" }).children(tutorKeyIntro),
    SecretField(h, tutorKeyField(o)),
    Pressable(h, tutorKeyAction(o))
  )

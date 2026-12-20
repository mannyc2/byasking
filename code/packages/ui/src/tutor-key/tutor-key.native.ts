import type { Native } from "@effect/ui-native"
import { Pressable, SecretField, Stack, Text } from "@tutor/design-system/native"
import {
  tutorKeyAction,
  tutorKeyField,
  tutorKeyIntro,
  type TutorKeyOptions,
  tutorKeyStatus
} from "./tutor-key.logic.ts"
import { Status } from "../sign-in-form/status.native.ts"

export const TutorKey = <M>(h: Native.Tags<M>, o: TutorKeyOptions<M>) =>
  Stack(h, { gap: 4 }).children(
    Text(h, { tone: "quiet" }).children(tutorKeyIntro),
    SecretField(h, tutorKeyField(o)),
    Pressable(h, tutorKeyAction(o)),
    Status(h, `${o.key}:status`, { text: tutorKeyStatus(o) })
  )

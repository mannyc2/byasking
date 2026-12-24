import type { Native } from "@effect/ui-native"
import { Announce, Pressable, SecretField, Stack } from "@tutor/design-system/native"
import { Panel } from "../panel/panel.native.ts"

import { Tile } from "../tile/tile.native.ts"
import {
  tutorKeyAction,
  tutorKeyField,
  tutorKeyIntro,
  type TutorKeyOptions,
  tutorKeyStatus,
  tutorKeyTitle
} from "./tutor-key.logic.ts"

export const TutorKey = <M>(h: Native.Tags<M>, o: TutorKeyOptions<M>) =>
  Stack(h).children(
    Panel(h, { title: tutorKeyTitle, detail: tutorKeyIntro }, SecretField(h, tutorKeyField(o)), {
      lead: Tile(h, { icon: "key" }),
      foot: Pressable(h, tutorKeyAction(o))
    }),
    Announce(h, { key: `${o.key}:status`, text: tutorKeyStatus(o) })
  )

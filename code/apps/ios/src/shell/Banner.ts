/** The line across the top while the API can't be reached, saying what waits to be sent. */
import type { Native } from "@effect/ui-native"
import { Icon, Pressable, Stack, Text } from "@tutor/design-system/native"
import { color } from "@tutor/design-system/native/theme"
import { space } from "@tutor/design-system/tokens"
import { OFFLINE_DETAIL, OFFLINE_WORDS } from "@tutor/ui/dashboard/logic"
import { waitingWords } from "../services/outbox.ts"

/** `onRetry` asks the API again now, rather than at the next quiet check. */
export const OfflineBanner = <M>(h: Native.Tags<M>, waiting: number, onRetry: M) => {
  const words = waitingWords(waiting) ?? OFFLINE_DETAIL
  return h.view
    .key("offline")
    .props({ role: "alert", accessibilityLabel: `${OFFLINE_WORDS} ${words}` })
    .style({
      flexDirection: "row",
      gap: space[3],
      alignItems: "flex-start",
      paddingHorizontal: space[5],
      paddingVertical: space[3],
      backgroundColor: color.sunken,
      borderBottomWidth: 1,
      borderBottomColor: color.lineStrong
    })
    .children(
      Icon(h, { name: "notice", role: "label" }),
      Stack(h, { gap: 0 })
        .style({ flexShrink: 1 })
        .children(
          Text(h, { role: "label" }).children(OFFLINE_WORDS),
          Text(h, { role: "small", tone: "quiet" }).children(words)
        ),
      Pressable(h, { label: "Try again", size: "small", emphasis: "bare", onPress: onRetry })
    )
}

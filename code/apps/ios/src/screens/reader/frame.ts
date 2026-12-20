/**
 * The reader's frame: the safe area, a way back, and the reader filling the
 * rest. The reader has its own heading and scrolls its own text, so it isn't
 * drawn inside a screen's scroll under a second heading.
 */
import type { Native } from "@effect/ui-native"
import { SafeArea } from "@effect/ui-native/kit"
import { Pressable, Row } from "@tutor/design-system/native"
import { color, kitHelper } from "@tutor/design-system/native/theme"
import { space } from "@tutor/design-system/tokens"

export const ReaderFrame =
  <M>(h: Native.H<M>, back: { readonly label: string; readonly onPress: M }) =>
  <R>(...children: ReadonlyArray<Native.NoTextInput<M, R> | false | null | undefined>) =>
    h.view.style({ flex: 1, backgroundColor: color.ground }).children(
      SafeArea(kitHelper(h)).children(
        h.view.style({ flexGrow: 1, gap: space[4], paddingHorizontal: space[5], paddingTop: space[4] }).children(
          Row(h, { gap: 2 }).children(
            Pressable(h, {
              label: back.label,
              icon: "back",
              emphasis: "bare",
              size: "small",
              onPress: back.onPress
            })
          ),
          ...children
        )
      )
    )

import type { Native } from "@effect/ui-native"
import { Pressable, Row, Stack, Text } from "@tutor/design-system/native"
import { nativeKit } from "../kit/kit.native.ts"
import { StatusLine } from "../status-line/status-line.native.ts"
import { type AddSourceOptions, uploadPrompt } from "./add-source.logic.ts"
import * as views from "./add-source.view.ts"

/** iOS picks files in a window of the system's, so a press asks the app to open it. */
export interface AddSourceNativeOptions<M> extends AddSourceOptions<M> {
  readonly onChooseFile: M
}

export const AddSource = <M>(h: Native.Tags<M>, o: AddSourceNativeOptions<M>) =>
  views.AddSource(nativeKit(h), o, () =>
    Stack(h, { gap: 3 }).children(
      Text(h, { role: "label" }).children("Your file"),
      Text(h, { role: "small", tone: "quiet" }).children(
        `${uploadPrompt}. Only you can read it, unless you say you may share it.`
      ),
      o.error !== undefined && StatusLine(h, { words: o.error }),
      Row(h).children(Pressable(h, { label: "Choose a file", icon: "plus", onPress: o.onChooseFile }))
    )
  )

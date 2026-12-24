import type { FileProblem } from "@tutor/design-system/options"
import { FileDrop } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { webKit } from "../kit/kit.web.ts"
import { type AddSourceOptions, MAX_MEGABYTES, uploadPrompt, uploadTypes } from "./add-source.logic.ts"
import * as views from "./add-source.view.ts"

/** A browser gives the file itself, or says why it can't be used. */
export interface AddSourceWebOptions<M> extends AddSourceOptions<M> {
  readonly onFile: (file: File) => M
  readonly onReject: (problem: FileProblem) => M
}

export const AddSource = <M>(h: Html.H<M>, o: AddSourceWebOptions<M>) =>
  views.AddSource(webKit(h), o, () =>
    FileDrop(h, {
      key: `${o.key}:upload`,
      label: "Your file",
      hint: "Only you can read it, unless you say you may share it.",
      prompt: uploadPrompt,
      accept: uploadTypes,
      maxMegabytes: MAX_MEGABYTES,
      error: o.error,
      onPick: o.onFile,
      onReject: o.onReject
    })
  )

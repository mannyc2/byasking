import type { OpenTui } from "@effect/ui-opentui"
import { Node } from "@tutor/design-system/tui"
import { tuiKit } from "../kit/kit.tui.ts"
import type { PassageNoteOptions } from "./passage-note.logic.ts"
import * as views from "./passage-note.view.ts"

export const PassageNote = <M>(h: OpenTui.Tags<M>, o: PassageNoteOptions<M>) =>
  h.box
    .key(o.key)
    .attr("aria-label", `Your note on ${o.ref}`)
    .children(views.PassageNote(tuiKit(h), o, (text) => Node(h, { label: text, signal: { state: "own" } })))

import type { OpenTui } from "@effect/ui-opentui"
import { Node, Pressable, Row, Stack, TextField } from "@tutor/design-system/tui"
import { ItemMenu } from "../item-menu/item-menu.tui.ts"
import { bind } from "../kit/kit.ts"
import type { PassageNoteOptions } from "./passage-note.logic.ts"
import * as views from "./passage-note.view.ts"

const kit = <M>(h: OpenTui.Tags<M>) =>
  bind<OpenTui.Tags<M>, views.NoteKit<M>, {}, M, never>("tui", h, {
    Block: ({ box }) => box,
    ItemMenu,
    Pressable,
    Row,
    Stack,
    TextField
  })

export const PassageNote = <M>(h: OpenTui.Tags<M>, o: PassageNoteOptions<M>) =>
  h.box
    .key(o.key)
    .attr("aria-label", `Your note on ${o.ref}`)
    .children(views.PassageNote(kit(h), o, (text) => Node(h, { label: text, signal: { state: "own" } })))

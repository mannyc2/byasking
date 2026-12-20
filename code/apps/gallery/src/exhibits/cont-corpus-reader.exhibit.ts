import { jumpTo, PassageNoteState, type ReaderOptions, ReaderState, splitByHeading } from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { Reader } from "@tutor/ui/corpus/web"
import { Result } from "effect"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"
import { menoDetails, menoHighlights, menoPhrases, menoUnits } from "./cont-corpus-passage.exhibit.ts"

const GUIDE = `
# Services

A service is a capability a program asks for by name, such as a clock or a database.

The program says what it needs. Something else decides which one it gets.

# Layers

A layer builds a service, along with whatever that service needs in turn.

## Sharing a layer

A layer used in two places is built once, so both places get the same service.
`
const guideUnits = splitByHeading(GUIDE)

const reader = <M>(ctx: RenderContext<M>): ReaderOptions<M> => {
  const stay = ctx.onSync({ state: ctx.state })
  const meno = variantValue(ctx.variants, "text", "stephanus") === "stephanus"
  const units = meno ? menoUnits : guideUnits
  const typed = ctx.state === "missing" ? "99z" : ""
  const missing = jumpTo(units, typed)
  const marked = meno && ctx.state !== "fresh"
  return {
    key: `reader:${ctx.instance}`,
    layout: variantValue(ctx.variants, "layout", "full") === "beside" ? "beside" : "full",
    state:
      ctx.state === "loading"
        ? ReaderState.Loading()
        : ctx.state === "at"
          ? ReaderState.AtReference({ ref: meno ? "82b" : "2.1" })
          : ReaderState.Ready(),
    title: meno ? "Meno" : "A short guide to Effect",
    details: meno ? menoDetails : { edition: "Course notes" },
    text: {
      units,
      onPress: () => stay,
      phrases: marked ? menoPhrases : [],
      highlights: marked ? menoHighlights : [],
      notes: marked
        ? [
            {
              key: `reader:${ctx.instance}:note`,
              ref: "80e",
              state: PassageNoteState.Saved({ text: "So is asking a question already half an answer?" }),
              onUpdate: () => stay,
              onSave: stay,
              onCancel: stay,
              menu: { open: false, onToggle: () => stay, onPick: () => stay }
            }
          ]
        : []
    },
    hrefOf: (ref) => `#reader-${ref}`,
    contents: {
      open: variantValue(ctx.variants, "contents", "folded") === "out",
      onToggle: (open) => ctx.onSync({ variants: { ...ctx.variants, contents: open ? "out" : "folded" } })
    },
    jump: {
      value: typed,
      ...(ctx.state === "missing" && Result.isFailure(missing) ? { error: missing.failure } : {}),
      onUpdate: () => stay,
      onSubmit: ctx.onSync({ state: "at" })
    }
  }
}

export const readerExhibit = defineExhibit({
  id: "reader",
  title: "Reader",
  group: "Screens",
  kind: "screen",
  summary: "A whole text, with its contents, a jump to any reference, and the learner's notes in it.",
  code: [
    "Reader(h, { key, layout, state, title, details, text, hrefOf, contents, jump })",
    "jumpTo(units, typed) // the reference, or why there isn't one"
  ],
  variants: [
    {
      key: "layout",
      label: "Layout",
      defaultValue: "full",
      options: [
        { value: "full", label: "Full" },
        { value: "beside", label: "Beside the stage" }
      ]
    },
    {
      key: "text",
      label: "Text",
      defaultValue: "stephanus",
      options: [
        { value: "stephanus", label: "Stephanus pages" },
        { value: "headings", label: "Headings" }
      ]
    },
    {
      key: "contents",
      label: "Contents",
      defaultValue: "folded",
      options: [
        { value: "folded", label: "Folded" },
        { value: "out", label: "Out" }
      ]
    }
  ],
  states: [
    { id: "ready", label: "Ready", description: "The text with the learner's marks in it." },
    { id: "at", label: "At a reference", description: "Its reference is in ink, and it's brought into view." },
    { id: "missing", label: "No such reference", description: "Says where the text starts and ends." },
    { id: "fresh", label: "No notes", description: "Says how to add the first one." },
    { id: "loading", label: "Loading", description: "The title is known before the text is." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => Reader(h, reader(ctx)),
  renderNative: (h, ctx) => IosCorpus.Reader(h, reader(ctx))
})

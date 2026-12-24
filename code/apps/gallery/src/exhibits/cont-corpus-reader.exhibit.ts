import { jumpTo, PassageNoteState, type ReaderOptions, ReaderState, type RefUnit } from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { Reader } from "@tutor/ui/corpus/web"
import { Result } from "effect"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"
import { menoDetails, menoHighlights, menoPhrases, menoUnits } from "./cont-corpus-passage.exhibit.ts"

const guideUnits: ReadonlyArray<RefUnit> = [
  {
    ref: "1.1",
    heading: "Services",
    text: "A service is a capability a program asks for by name, such as a clock or a database."
  },
  {
    ref: "1.2",
    heading: "Services",
    text: "The program says what it needs. Something else decides which one it gets."
  },
  { ref: "2.1", heading: "Layers", text: "A layer builds a service, along with whatever that service needs in turn." },
  {
    ref: "2.1.1",
    heading: "Sharing a layer",
    text: "A layer used in two places is built once, so both places get the same service."
  }
]

const reader = (ctx: Ctx): ReaderOptions<Sync> => {
  const stay = ctx.to(ctx.state)
  const meno = ctx.variants["text"] === "stephanus"
  const units = meno ? menoUnits : guideUnits
  const typed = ctx.state === "missing" ? "99z" : ""
  const missing = jumpTo(units, typed)
  const marked = meno && ctx.state !== "fresh"
  return {
    key: ctx.key("reader"),
    layout: ctx.option("layout", ["full", "beside"]),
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
      open: ctx.variants["contents"] === "out",
      onToggle: (open) => ctx.pick("contents", open ? "out" : "folded")
    },
    jump: {
      value: typed,
      ...(ctx.state === "missing" && Result.isFailure(missing) ? { error: missing.failure } : {}),
      onUpdate: () => stay,
      onSubmit: ctx.to("at")
    }
  }
}

export const readerExhibit = defineExhibit({
  id: "reader",
  title: "Reader",
  group: "Screens",
  summary: "A whole text, with its contents, a jump to any reference, and the learner's notes in it.",
  code: [
    "Reader(h, { key, layout, state, title, details, text, hrefOf, contents, jump })",
    "jumpTo(units, typed) // the reference, or why there isn't one"
  ],
  variants: [
    axis("layout", "Layout", { full: "Full", beside: "Beside the stage" }),
    axis("text", "Text", { stephanus: "Stephanus pages", headings: "Headings" }),
    axis("contents", "Contents", { folded: "Folded", out: "Out" })
  ],
  states: {
    ready: ["Ready", "The text with the learner's marks in it."],
    at: ["At a reference", "Its reference is in ink, and it's brought into view."],
    missing: ["No such reference", "Says where the text starts and ends."],
    fresh: ["No notes", "Says how to add the first one."],
    loading: ["Loading", "The title is known before the text is."]
  },
  mcp: false,
  defaultViewport: "desktop",
  ...drawn(Reader<Sync>, IosCorpus.Reader, reader)
})

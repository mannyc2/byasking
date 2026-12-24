import * as Ios from "@tutor/design-system/native"
import { Peek, Stack, Text } from "@tutor/design-system/web"
import { type Ctx, defineExhibit } from "../core/define.ts"

const claim = "If half knowing is possible, the paradox doesn't hold"
const cited = "He would be recovering the knowledge out of himself, and that is recollection."
const why = "You said a person can know part of a thing. The first premise needs knowing to be all or nothing."

const peeks = (ctx: Ctx) => ({
  cite: {
    key: ctx.key("cite"),
    label: "85d",
    look: "chip" as const,
    title: "Meno 85d",
    hover: true,
    open: ctx.state === "cite",
    onToggle: (open: boolean) => ctx.to(open ? "cite" : "closed")
  },
  why: {
    key: ctx.key("why"),
    label: "Why?",
    title: "Why the tutor says this",
    open: ctx.state === "why",
    onToggle: (open: boolean) => ctx.to(open ? "why" : "closed")
  }
})

export const peekExhibit = defineExhibit({
  id: "peek",
  title: "Peek",
  group: "Overlays",
  summary: "A closer look at one thing, next to the words that name it. On a phone app it opens as a sheet.",
  code: [
    'Peek(h, { key, label: "85d", look: "chip", hover: true, title: "Meno 85d", open, onToggle }, excerpt)',
    'Peek(h, { key, label: "Why?", title: "Why the tutor says this", open, onToggle }, reasons)'
  ],
  states: {
    closed: ["Closed", "A reference is a small chip. Why is words."],
    cite: ["Citation", "Opens for a mouse that rests on it, a press, or Enter."],
    why: ["Why", "Opens by pressing, since it's longer."]
  },
  defaultViewport: "phone",
  coversPage: true,
  renderWeb: (h, ctx) => {
    const o = peeks(ctx)
    return Stack(h, { gap: 4, align: "start" }).children(
      Text(h, { role: "reading" }).children(
        claim,
        " ",
        Peek(h, o.cite, Text(h, { role: "reading" }).children(cited)),
        "."
      ),
      Peek(h, o.why, Text(h).children(why))
    )
  },
  renderNative: (h, ctx) => {
    const o = peeks(ctx)
    return Ios.Stack(h, { gap: 4, align: "start" }).children(
      Ios.Text(h, { role: "reading" }).children(`${claim}.`),
      Ios.Peek(h, o.cite, Ios.Text(h, { role: "reading" }).children(cited)),
      Ios.Peek(h, o.why, Ios.Text(h).children(why))
    )
  }
})

import * as Ios from "@tutor/design-system/native"
import { Text } from "@tutor/design-system/web"
import type { CitationOptions } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { Citation } from "@tutor/ui/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"

const claim = "The boy finds the answer without being told it"

const cite = (ctx: Ctx): CitationOptions<Sync> => ({
  key: ctx.key("cite"),
  label: "85d",
  title: "Meno 85d",
  ...(ctx.option("text", ["shared", "unshared"]) === "shared"
    ? {
        passage: "He would be recovering the knowledge out of himself, and that is recollection.",
        reader: { label: "Open in the reader", href: "#reader" }
      }
    : {}),
  open: ctx.state === "open",
  onToggle: (open) => ctx.to(open ? "open" : "closed")
})

export const citationExhibit = defineExhibit({
  id: "citation",
  title: "Citation",
  group: "Components",
  summary: "The place in a source that backs what was just said, with its words one press away.",
  code: ['Citation(h, { key, label: "85d", title: "Meno 85d", passage, reader, open, onToggle })'],
  variants: [axis("text", "Source text", { shared: "Shared", unshared: "Not shared" })],
  states: {
    closed: ["Closed", "A small chip after the words it backs."],
    open: ["Open", "The passage, or why it can't be shown."]
  },
  defaultViewport: "phone",
  coversPage: true,
  variantState: "open",
  renderWeb: (h, ctx) => Text(h, { role: "reading" }).children(claim, " ", Citation(h, cite(ctx)), "."),
  renderNative: (h, ctx) =>
    Ios.Stack(h, { gap: 2, align: "start" }).children(
      Ios.Text(h, { role: "reading" }).children(`${claim}.`),
      IosUi.Citation(h, cite(ctx))
    )
})

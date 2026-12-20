import * as Ios from "@tutor/design-system/native"
import { Text } from "@tutor/design-system/web"
import type { CitationOptions } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { Citation } from "@tutor/ui/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"

const claim = "The boy finds the answer without being told it"

const cite = <M>(ctx: RenderContext<M>): CitationOptions<M> => ({
  key: `cite:${ctx.instance}`,
  label: "85d",
  title: "Meno 85d",
  ...(variantValue(ctx.variants, "text", "shared") === "shared"
    ? {
        passage: "He would be recovering the knowledge out of himself, and that is recollection.",
        reader: { label: "Open in the reader", href: "#reader" }
      }
    : {}),
  open: ctx.state === "open",
  onToggle: (open) => ctx.onSync({ state: open ? "open" : "closed" })
})

export const citationExhibit = defineExhibit({
  id: "citation",
  title: "Citation",
  group: "Components",
  kind: "component",
  summary: "The place in a source that backs what was just said, with its words one press away.",
  code: ['Citation(h, { key, label: "85d", title: "Meno 85d", passage, reader, open, onToggle })'],
  variants: [
    {
      key: "text",
      label: "Source text",
      defaultValue: "shared",
      options: [
        { value: "shared", label: "Shared" },
        { value: "unshared", label: "Not shared" }
      ]
    }
  ],
  states: [
    { id: "closed", label: "Closed", description: "A small chip after the words it backs." },
    { id: "open", label: "Open", description: "The passage, or why it can't be shown." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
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

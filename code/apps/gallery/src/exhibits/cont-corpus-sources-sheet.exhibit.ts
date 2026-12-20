import * as Ios from "@tutor/design-system/native"
import { Pressable, Row } from "@tutor/design-system/web"
import type { CitationOptions } from "@tutor/ui/logic"
import { type SourcesSheetOptions, SourcesSheetState, unitsIn } from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { SourcesSheet } from "@tutor/ui/corpus/web"
import { Schema } from "effect"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"
import { menoDetails, menoPhrases, menoUnits } from "./cont-corpus-passage.exhibit.ts"

const isState = Schema.is(SourcesSheetState)

const cited = <M>(ctx: RenderContext<M>, ref: string): CitationOptions<M> => ({
  key: `cited:${ctx.instance}:${ref}`,
  label: ref,
  title: `Meno ${ref}`,
  passage: unitsIn(menoUnits, { from: ref, to: ref })
    .map(({ text }) => text)
    .join(" "),
  open: ctx.state === `cited-${ref}`,
  onToggle: (open) => ctx.onSync({ state: open ? `cited-${ref}` : "open" })
})

const sheet = <M>(ctx: RenderContext<M>): SourcesSheetOptions<M> => ({
  key: `sources:${ctx.instance}`,
  form: variantValue(ctx.variants, "form", "sideSheet") === "bottomSheet" ? "bottomSheet" : "sideSheet",
  state: isState(ctx.state) ? ctx.state : "open",
  title: "Meno 82d to 82e",
  details: menoDetails,
  ...(variantValue(ctx.variants, "text", "shared") === "shared"
    ? {
        passage: {
          key: `sources:${ctx.instance}:passage`,
          source: "Meno",
          units: unitsIn(menoUnits, { from: "82d", to: "82e" }),
          phrases: menoPhrases
        }
      }
    : {}),
  cited: [cited(ctx, "80d"), cited(ctx, "85d")],
  reader: "#reader",
  onClose: ctx.onSync({ state: "closed" })
})

const opener = <M>(ctx: RenderContext<M>) => ({ label: "Sources", onPress: ctx.onSync({ state: "open" }) })

export const sourcesSheetExhibit = defineExhibit({
  id: "sources-sheet",
  title: "SourcesSheet",
  group: "Components",
  kind: "component",
  summary: "The passage behind a citation, with the stage still in view.",
  code: ["SourcesSheet(h, { key, form, state, title, details, passage, cited, reader, onClose })"],
  variants: [
    {
      key: "form",
      label: "Form",
      defaultValue: "sideSheet",
      options: [
        { value: "sideSheet", label: "Side sheet" },
        { value: "bottomSheet", label: "Bottom sheet" }
      ]
    },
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
    { id: "open", label: "Open", description: "The edition, the lines, what else is cited, and the way to the rest." },
    { id: "loading", label: "Loading", description: "Holds the space of a few lines." },
    { id: "cited-85d", label: "A citation open", description: "Its words, without leaving the sheet." },
    { id: "closed", label: "Closed", description: "Press Sources to open it." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "desktop",
  coversPage: true,
  renderWeb: (h, ctx) => Row(h).children(Pressable(h, opener(ctx)), SourcesSheet(h, sheet(ctx))),
  renderNative: (h, ctx) =>
    Ios.Stack(h, { align: "start" }).children(Ios.Pressable(h, opener(ctx)), IosCorpus.SourcesSheet(h, sheet(ctx)))
})

import type { CitationOptions } from "@tutor/ui/logic"
import { type SourcesSheetOptions, SourcesSheetState, unitsIn } from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { SourcesSheet } from "@tutor/ui/corpus/web"
import { Schema } from "effect"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { drawnBehind } from "../core/draw.ts"
import { menoDetails, menoPhrases, menoUnits } from "./cont-corpus-passage.exhibit.ts"

const isState = Schema.is(SourcesSheetState)

const cited = (ctx: Ctx, ref: string): CitationOptions<Sync> => ({
  key: `cited:${ctx.instance}:${ref}`,
  label: ref,
  title: `Meno ${ref}`,
  passage: unitsIn(menoUnits, { from: ref, to: ref })
    .map(({ text }) => text)
    .join(" "),
  open: ctx.state === `cited-${ref}`,
  onToggle: (open) => ctx.to(open ? `cited-${ref}` : "open")
})

const sheet = (ctx: Ctx): SourcesSheetOptions<Sync> => ({
  key: ctx.key("sources"),
  form: ctx.option("form", ["sideSheet", "bottomSheet"]),
  state: isState(ctx.state) ? ctx.state : "open",
  title: "Meno 82d to 82e",
  details: menoDetails,
  ...(ctx.variants["text"] === "shared"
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
  onClose: ctx.to("closed")
})

export const sourcesSheetExhibit = defineExhibit({
  id: "sources-sheet",
  title: "SourcesSheet",
  group: "Components",
  summary: "The passage behind a citation, with the stage still in view.",
  code: ["SourcesSheet(h, { key, form, state, title, details, passage, cited, reader, onClose })"],
  variants: [
    axis("form", "Form", { sideSheet: "Side sheet", bottomSheet: "Bottom sheet" }),
    axis("text", "Source text", { shared: "Shared", unshared: "Not shared" })
  ],
  states: {
    open: ["Open", "The edition, the lines, what else is cited, and the way to the rest."],
    loading: ["Loading", "Holds the space of a few lines."],
    "cited-85d": ["A citation open", "Its words, without leaving the sheet."],
    closed: ["Closed", "Press Sources to open it."]
  },
  mcp: false,
  defaultViewport: "desktop",
  coversPage: true,
  ...drawnBehind(
    (ctx) => ({ label: "Sources", onPress: ctx.to("open") }),
    SourcesSheet<Sync>,
    IosCorpus.SourcesSheet,
    sheet,
    { align: "start" }
  )
})

import { type SourceListOptions, type SourceRow, SourceState } from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { SourceList } from "@tutor/ui/corpus/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"
import { menoDetails } from "./cont-corpus-passage.exhibit.ts"

const sources = (ctx: Ctx): SourceListOptions<Sync> => {
  const owned = ctx.variants["viewer"] === "owner"
  const withMenu = (source: SourceRow<Sync>): SourceRow<Sync> =>
    owned
      ? {
          ...source,
          menu: {
            open: ctx.state === "menu" && source.key === "meno",
            onToggle: (open) => ctx.to(open ? "menu" : "mixed"),
            onPick: () => ctx.to("mixed")
          }
        }
      : source
  const meno: SourceRow<Sync> = { key: "meno", title: "Meno", state: SourceState.Ready(), ...menoDetails }
  const key = ctx.key("sources")
  if (ctx.state === "empty") return { key, sources: [] }
  if (ctx.state === "loading") return { key, loading: true, sources: [] }
  if (ctx.state === "ready") return { key, sources: [withMenu(meno)] }
  const rows: ReadonlyArray<SourceRow<Sync>> = [
    meno,
    {
      key: "republic",
      title: "Republic, Book 6",
      edition: "Project Gutenberg",
      translator: "Benjamin Jowett",
      licence: "Public domain",
      state: SourceState.Ingesting({ step: "splitting", progress: 0.4 })
    },
    {
      key: "notes",
      title: "Lecture notes, week 3",
      edition: "Your upload",
      state: owned ? SourceState.Ready() : SourceState.NotShared()
    },
    {
      key: "scan",
      title: "Phaedo",
      edition: "Your upload",
      state: SourceState.Failed({ reason: "The file is a scan with no text in it." }),
      ...(owned ? { onRetry: ctx.to("mixed") } : {})
    }
  ]
  return { key, sources: rows.filter((source) => owned || source.key !== "scan").map(withMenu) }
}

export const sourceListExhibit = defineExhibit({
  id: "source-list",
  title: "SourceList",
  group: "Components",
  summary: "What a course teaches from: which edition, whose translation, and what may be done with it.",
  code: ["SourceList(h, { key, loading, sources })"],
  variants: [axis("viewer", "Who's looking", { owner: "Its owner", learner: "Another learner" })],
  states: {
    mixed: ["Every status", "Ready needs no words. The rest say what they are."],
    ready: ["Ready", "One source, with nothing to report."],
    menu: ["Menu open", "Edit and Remove, for the owner."],
    loading: ["Loading", "Holds the space of three rows."],
    empty: ["None yet", "What adding one does."]
  },
  mcp: false,
  defaultViewport: "desktop",
  coversPage: true,
  ...drawn(SourceList<Sync>, IosCorpus.SourceList, sources)
})

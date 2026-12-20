import { type SourceListOptions, type SourceRow, SourceState } from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { SourceList } from "@tutor/ui/corpus/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"
import { menoDetails } from "./cont-corpus-passage.exhibit.ts"

const sources = <M>(ctx: RenderContext<M>): SourceListOptions<M> => {
  const owned = variantValue(ctx.variants, "viewer", "owner") === "owner"
  const withMenu = (source: SourceRow<M>): SourceRow<M> =>
    owned
      ? {
          ...source,
          menu: {
            open: ctx.state === "menu" && source.key === "meno",
            onToggle: (open) => ctx.onSync({ state: open ? "menu" : "mixed" }),
            onPick: () => ctx.onSync({ state: "mixed" })
          }
        }
      : source
  const meno: SourceRow<M> = { key: "meno", title: "Meno", state: SourceState.Ready(), ...menoDetails }
  const key = `sources:${ctx.instance}`
  if (ctx.state === "empty") return { key, sources: [] }
  if (ctx.state === "loading") return { key, loading: true, sources: [] }
  if (ctx.state === "ready") return { key, sources: [withMenu(meno)] }
  const rows: ReadonlyArray<SourceRow<M>> = [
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
      ...(owned ? { onRetry: ctx.onSync({ state: "mixed" }) } : {})
    }
  ]
  return { key, sources: rows.filter((source) => owned || source.key !== "scan").map(withMenu) }
}

export const sourceListExhibit = defineExhibit({
  id: "source-list",
  title: "SourceList",
  group: "Components",
  kind: "component",
  summary: "What a course teaches from: which edition, whose translation, and what may be done with it.",
  code: ["SourceList(h, { key, loading, sources })"],
  variants: [
    {
      key: "viewer",
      label: "Who's looking",
      defaultValue: "owner",
      options: [
        { value: "owner", label: "Its owner" },
        { value: "learner", label: "Another learner" }
      ]
    }
  ],
  states: [
    { id: "mixed", label: "Every status", description: "Ready needs no words. The rest say what they are." },
    { id: "ready", label: "Ready", description: "One source, with nothing to report." },
    { id: "menu", label: "Menu open", description: "Edit and Remove, for the owner." },
    { id: "loading", label: "Loading", description: "Holds the space of three rows." },
    { id: "empty", label: "None yet", description: "What adding one does." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "desktop",
  coversPage: true,
  renderWeb: (h, ctx) => SourceList(h, sources(ctx)),
  renderNative: (h, ctx) => IosCorpus.SourceList(h, sources(ctx))
})

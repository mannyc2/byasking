import { type AddSourceOptions, AddSourceState, SourceInput } from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { AddSource } from "@tutor/ui/corpus/web"
import { Schema } from "effect"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"

const isInput = Schema.is(SourceInput)

const editions = [
  { value: "jowett", words: "the Perseus Greek text with Jowett's translation" },
  { value: "lamb", words: "the Perseus Greek text with Lamb's translation" }
]

const states = {
  idle: AddSourceState.Idle(),
  searching: AddSourceState.Searching(),
  guessed: AddSourceState.Guessed(),
  ingesting: AddSourceState.Ingesting({ step: "splitting", progress: 0.4 }),
  reused: AddSourceState.Reused(),
  ready: AddSourceState.Ready(),
  failed: AddSourceState.Failed({ reason: "The page answered, but there was no text on it." })
}
const isState = (state: string): state is keyof typeof states => state in states

const add = <M>(ctx: RenderContext<M>): AddSourceOptions<M> => {
  const input = variantValue(ctx.variants, "input", "search")
  const to = (state: string) => ctx.onSync({ state })
  const changed = (variant: Record<string, string>) => ctx.onSync({ variants: { ...ctx.variants, ...variant } })
  return {
    key: `add:${ctx.instance}`,
    state: isState(ctx.state) ? states[ctx.state] : states.idle,
    input: isInput(input) ? input : "search",
    value: input === "url" ? "https://www.perseus.tufts.edu/meno" : "Plato's Meno",
    title: "Meno",
    guess: {
      lead: "I'll add",
      value: variantValue(ctx.variants, "edition", "jowett"),
      readings: editions,
      onChange: (edition) => changed({ edition })
    },
    onInput: (picked) => changed({ input: picked }),
    onUpdate: () => to("idle"),
    onFind: to("guessed"),
    onAdd: to("ingesting"),
    onAgain: to("idle"),
    onRetry: to("ingesting"),
    onDone: to("idle")
  }
}

export const addSourceExhibit = defineExhibit({
  id: "add-source",
  title: "AddSource",
  group: "Components",
  kind: "component",
  summary: "The learner names a text. The tutor says which edition it would add, and the learner can change that.",
  code: ["AddSource(h, { key, state, input, value, title, guess, onInput, onUpdate, onFind, onAdd, onAgain, ... })"],
  variants: [
    {
      key: "input",
      label: "From",
      defaultValue: "search",
      options: [
        { value: "search", label: "A search" },
        { value: "url", label: "An address" },
        { value: "upload", label: "A file" }
      ]
    },
    {
      key: "edition",
      label: "Edition",
      defaultValue: "jowett",
      options: [
        { value: "jowett", label: "Jowett" },
        { value: "lamb", label: "Lamb" }
      ]
    }
  ],
  states: [
    { id: "idle", label: "Idle", description: "A field, or a place for a file." },
    { id: "searching", label: "Searching", description: "The field waits with its words in it." },
    { id: "guessed", label: "Guessed", description: "One edition, stated, with Change beside it." },
    { id: "ingesting", label: "Adding", description: "How far it is, and what's left." },
    { id: "reused", label: "Already here", description: "Another course had it, so there's no wait." },
    { id: "ready", label: "Ready", description: "The tutor can cite it." },
    { id: "failed", label: "Failed", description: "Why, and a way to try again." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "phone",
  renderWeb: (h, ctx) =>
    AddSource(h, {
      ...add(ctx),
      onFile: () => ctx.onSync({ state: "ingesting" }),
      onReject: () => ctx.onSync({ state: "idle" })
    }),
  renderNative: (h, ctx) => IosCorpus.AddSource(h, { ...add(ctx), onChooseFile: ctx.onSync({ state: "ingesting" }) })
})

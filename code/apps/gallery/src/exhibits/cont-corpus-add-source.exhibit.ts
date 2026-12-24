import { type AddSourceOptions, AddSourceState, SourceInput } from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { AddSource } from "@tutor/ui/corpus/web"
import { Schema } from "effect"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"

const isInput = Schema.is(SourceInput)

const editions = [
  { value: "jowett", words: "the Perseus Greek text with Jowett's translation" },
  { value: "lamb", words: "the Perseus Greek text with Lamb's translation" }
]

const states: Readonly<Record<string, AddSourceState>> = {
  idle: AddSourceState.Idle(),
  searching: AddSourceState.Searching(),
  guessed: AddSourceState.Guessed(),
  ingesting: AddSourceState.Ingesting({ step: "splitting", progress: 0.4 }),
  reused: AddSourceState.Reused(),
  ready: AddSourceState.Ready(),
  failed: AddSourceState.Failed({ reason: "The page answered, but there was no text on it." })
}
const add = (ctx: Ctx): AddSourceOptions<Sync> => {
  const input = ctx.variants["input"] ?? "search"
  return {
    key: ctx.key("add"),
    state: states[ctx.state] ?? AddSourceState.Idle(),
    input: isInput(input) ? input : "search",
    value: input === "url" ? "https://www.perseus.tufts.edu/meno" : "Plato's Meno",
    title: "Meno",
    guess: {
      lead: "I'll add",
      value: ctx.variants["edition"] ?? "jowett",
      readings: editions,
      onChange: (edition) => ctx.pick("edition", edition)
    },
    onInput: (picked) => ctx.pick("input", picked),
    onUpdate: () => ctx.to("idle"),
    onFind: ctx.to("guessed"),
    onAdd: ctx.to("ingesting"),
    onAgain: ctx.to("idle"),
    onRetry: ctx.to("ingesting"),
    onDone: ctx.to("idle")
  }
}

export const addSourceExhibit = defineExhibit({
  id: "add-source",
  title: "AddSource",
  group: "Components",
  summary: "The learner names a text. The tutor says which edition it would add, and the learner can change that.",
  code: ["AddSource(h, { key, state, input, value, title, guess, onInput, onUpdate, onFind, onAdd, onAgain, ... })"],
  variants: [
    axis("input", "From", { search: "A search", url: "An address", upload: "A file" }),
    axis("edition", "Edition", { jowett: "Jowett", lamb: "Lamb" })
  ],
  states: {
    idle: ["Idle", "A field, or a place for a file."],
    searching: ["Searching", "The field waits with its words in it."],
    guessed: ["Guessed", "One edition, stated, with Change beside it."],
    ingesting: ["Adding", "How far it is, and what's left."],
    reused: ["Already here", "Another course had it, so there's no wait."],
    ready: ["Ready", "The tutor can cite it."],
    failed: ["Failed", "Why, and a way to try again."]
  },
  mcp: false,
  defaultViewport: "phone",
  renderWeb: (h, ctx) =>
    AddSource(h, {
      ...add(ctx),
      onFile: () => ctx.to("ingesting"),
      onReject: () => ctx.to("idle")
    }),
  renderNative: (h, ctx) => IosCorpus.AddSource(h, { ...add(ctx), onChooseFile: ctx.to("ingesting") })
})

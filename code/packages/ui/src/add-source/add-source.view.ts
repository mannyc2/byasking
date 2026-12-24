import type { Content, ScreenKit } from "../kit/kit.ts"
import {
  addingTitle,
  addingWords,
  type AddSourceOptions,
  AddSourceState,
  guessActions,
  guessTitle,
  ingestList,
  ingestMeter,
  inputChoices,
  sourceField,
  sourceOutcome
} from "./add-source.logic.ts"

const Input = <M>(Ui: ScreenKit<M>, o: AddSourceOptions<M>, upload: () => Content<M>) => {
  if (o.input === "upload") return upload()
  const { field, find } = sourceField(o, o.input)
  return Ui.Stack({ gap: 4 }).children(Ui.TextField(field), Ui.Fit(Ui.Pressable(find)))
}

/** One panel all the way through: the way to name a text, what was found, how far it is, and how it ended. */
const Body = <M>(Ui: ScreenKit<M>, o: AddSourceOptions<M>, upload: () => Content<M>) => {
  const web = Ui.surface === "web"
  const outcome = sourceOutcome(o)
  if (outcome !== undefined) {
    const { action, body, icon, title } = outcome
    const button = Ui.Pressable(action)
    const lead = Ui.Tile({ icon, tone: icon === "check" ? "tint" : "quiet" })
    const head = { title, detail: body, level: 3 } as const
    return web ? Ui.Panel(head, undefined, { lead, foot: button }) : Ui.Panel(head, button, { lead })
  }
  const lead = Ui.Tile({ icon: "courses" })
  if (AddSourceState.is("Ingesting")(o.state)) {
    const title = o.title ?? "the text"
    return Ui.Panel(
      { title: addingTitle(o), level: 3 },
      Ui.Stack({ gap: 5 }).children(
        Ui.Meter(ingestMeter(title, o.state.progress)),
        Ui.StepList(ingestList(title, o.state.step))
      ),
      { lead }
    )
  }
  if (AddSourceState.is("Guessed")(o.state) && o.guess !== undefined) {
    const guess = Ui.StatedGuess({ ...o.guess, key: `${o.key}:guess` })
    const buttons = guessActions(o).map((action) => Ui.Pressable(action).key(action.label))
    const head = { title: guessTitle(o), level: 3 } as const
    return web
      ? Ui.Panel(head, guess, { lead, foot: Ui.Row({ gap: 2, wrap: true }).children(buttons) })
      : Ui.Panel(head, Ui.Stack({ gap: 5 }).children(guess, Ui.Stack({ gap: 2 }).children(buttons)), { lead })
  }
  return Ui.Panel(
    { label: "Add a text" },
    Ui.Stack({ gap: 5 }).children(
      Ui.ChoiceGroup({
        key: `${o.key}:input`,
        label: "How to add it",
        hideLabel: true,
        layout: "segmented",
        value: o.input,
        choices: inputChoices,
        onPick: o.onInput
      }),
      Input(Ui, o, upload)
    )
  )
}

/** `upload` is each surface's own way to hand over a file. */
export const AddSource = <M>(Ui: ScreenKit<M>, o: AddSourceOptions<M>, upload: () => Content<M>) =>
  Ui.Block({ web: "c-add-source" })
    .key(o.key)
    .children(Body(Ui, o, upload), Ui.Announce({ text: addingWords(o) }))

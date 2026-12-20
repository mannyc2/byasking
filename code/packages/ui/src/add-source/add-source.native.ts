import type { Native } from "@effect/ui-native"
import {
  Announce,
  ChoiceGroup,
  Heading,
  Icon,
  Meter,
  Pressable,
  Row,
  Stack,
  StepList,
  Text,
  TextField
} from "@tutor/design-system/native"
import { StatedGuess } from "../stated-guess/stated-guess.native.ts"
import {
  addingWords,
  type AddSourceOptions,
  AddSourceState,
  ingestList,
  ingestMeter,
  inputChoices,
  sourceField,
  sourceOutcome,
  uploadPrompt
} from "./add-source.logic.ts"

/** iOS picks files in a window of the system's, so a press asks the app to open it. */
export interface AddSourceNativeOptions<M> extends AddSourceOptions<M> {
  readonly onChooseFile: M
}

const Input = <M>(h: Native.Tags<M>, o: AddSourceNativeOptions<M>) => {
  if (o.input === "upload") {
    return Stack(h, { gap: 3 }).children(
      Text(h, { role: "label" }).children("Your file"),
      Text(h, { role: "small", tone: "quiet" }).children(
        `${uploadPrompt}. Only you can read it, unless you say you may share it.`
      ),
      o.error !== undefined &&
        Row(h, { gap: 2, align: "start" }).children(
          Icon(h, { name: "notice", role: "small" }),
          Text(h, { role: "small" }).style({ flexShrink: 1 }).children(o.error),
          Announce(h, { text: o.error })
        ),
      Row(h).children(Pressable(h, { label: "Choose a file", icon: "plus", onPress: o.onChooseFile }))
    )
  }
  const { field, find } = sourceField(o, o.input)
  return Stack(h, { gap: 4 }).children(TextField(h, field), Pressable(h, find))
}

const Body = <M>(h: Native.Tags<M>, o: AddSourceNativeOptions<M>) => {
  const outcome = sourceOutcome(o)
  if (outcome !== undefined) {
    return Stack(h, { gap: 4 }).children(
      Stack(h, { gap: 2 }).children(
        Heading(h, 3).children(outcome.title),
        Text(h, { tone: "quiet" }).children(outcome.body)
      ),
      Pressable(h, outcome.action)
    )
  }
  if (AddSourceState.is("Ingesting")(o.state)) {
    const title = o.title ?? "the text"
    return Stack(h, { gap: 5 }).children(
      Meter(h, ingestMeter(title, o.state.progress)),
      StepList(h, ingestList(title, o.state.step))
    )
  }
  if (AddSourceState.is("Guessed")(o.state) && o.guess !== undefined) {
    return Stack(h, { gap: 5 }).children(
      StatedGuess(h, { ...o.guess, key: `${o.key}:guess` }),
      Stack(h, { gap: 2 }).children(
        Pressable(h, { label: "Add it", emphasis: "primary", onPress: o.onAdd }),
        Pressable(h, { label: "Look for another", emphasis: "bare", onPress: o.onAgain })
      )
    )
  }
  return Stack(h, { gap: 5 }).children(
    ChoiceGroup(h, {
      key: `${o.key}:input`,
      label: "How to add it",
      hideLabel: true,
      layout: "segmented",
      value: o.input,
      choices: inputChoices,
      onPick: o.onInput
    }),
    Input(h, o)
  )
}

export const AddSource = <M>(h: Native.Tags<M>, o: AddSourceNativeOptions<M>) =>
  h.view.key(o.key).children(Body(h, o), Announce(h, { text: addingWords(o) }))

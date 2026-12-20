import type { FileProblem } from "@tutor/design-system/options"
import {
  Announce,
  ChoiceGroup,
  FileDrop,
  Heading,
  Meter,
  Pressable,
  Row,
  Stack,
  StepList,
  Text,
  TextField
} from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { StatedGuess } from "../stated-guess/stated-guess.web.ts"
import {
  addingWords,
  type AddSourceOptions,
  AddSourceState,
  ingestList,
  ingestMeter,
  inputChoices,
  MAX_MEGABYTES,
  sourceField,
  sourceOutcome,
  uploadPrompt,
  uploadTypes
} from "./add-source.logic.ts"

/** A browser gives the file itself, or says why it can't be used. */
export interface AddSourceWebOptions<M> extends AddSourceOptions<M> {
  readonly onFile: (file: File) => M
  readonly onReject: (problem: FileProblem) => M
}

const Input = <M>(h: Html.H<M>, o: AddSourceWebOptions<M>) => {
  if (o.input === "upload") {
    return FileDrop(h, {
      key: `${o.key}:upload`,
      label: "Your file",
      hint: "Only you can read it, unless you say you may share it.",
      prompt: uploadPrompt,
      accept: uploadTypes,
      maxMegabytes: MAX_MEGABYTES,
      error: o.error,
      onPick: o.onFile,
      onReject: o.onReject
    })
  }
  const { field, find } = sourceField(o, o.input)
  return Stack(h, { gap: 4 }).children(TextField(h, field), Row(h).children(Pressable(h, find)))
}

const Body = <M>(h: Html.H<M>, o: AddSourceWebOptions<M>) => {
  const outcome = sourceOutcome(o)
  if (outcome !== undefined) {
    return Stack(h, { gap: 2 }).children(
      Heading(h, 3).children(outcome.title),
      Text(h, { tone: "quiet" }).children(outcome.body),
      Row(h).class("c-add-source-next").children(Pressable(h, outcome.action))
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
      Row(h, { gap: 2, wrap: true }).children(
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

export const AddSource = <M>(h: Html.H<M>, o: AddSourceWebOptions<M>) =>
  h.div
    .class("c-add-source")
    .key(o.key)
    .children(Body(h, o), Announce(h, { text: addingWords(o) }))

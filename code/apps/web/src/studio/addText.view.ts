/** The add-a-text dialog's view: a box for the words, then what was worked out from them. */
import {
  ChoiceGroup,
  Dialog,
  Pressable,
  Row,
  SelectField,
  Skeleton,
  Span,
  Stack,
  Text,
  TextField
} from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { AddTextMessage, type AddTextModel, type Field } from "./addText.model.ts"
import { firstWords, previewSplit, rightsChoices, splitterChoices, splitWords } from "./texts.logic.ts"

type H = Html.H<AddTextMessage>

const Giving = (h: H, { text }: AddTextModel) =>
  Stack(h, { gap: 4, align: "stretch" })
    .class("w-text-drop")
    .dropTarget({ accepts: ["Files", "text/plain", "text/html"], dropEffect: "copy" })
    .on("drop", ({ data, files }) => {
      if (files.length > 0) return AddTextMessage.GotFiles({ files })
      // A page's markup is never taken: only its plain words, when the drag carries them.
      const dropped = data["text/plain"]
      if (dropped !== undefined)
        return dropped.trim() === "" ? undefined : AddTextMessage.DroppedText({ value: dropped })
      return data["text/html"] === undefined ? undefined : AddTextMessage.DroppedPage()
    })
    .children(
      TextField(h, {
        key: "text",
        label: "Paste the text, or drop a file here",
        multiline: true,
        value: text,
        onUpdate: (value) => AddTextMessage.Typed({ value })
      }),
      Row(h).children(
        Pressable(h, { label: "Choose a file", icon: "note", onPress: AddTextMessage.PressedChooseFile() })
      )
    )

const field = (h: H, model: AddTextModel, name: typeof Field.Type, label: string) =>
  TextField(h, {
    key: name,
    label,
    value: model.details[name],
    onUpdate: (value) => AddTextMessage.Changed({ field: name, value })
  })

const Correcting = (h: H, model: AddTextModel) =>
  Stack(h, { gap: 4 }).children(
    field(h, model, "title", "Title"),
    field(h, model, "translator", "Translator"),
    field(h, model, "edition", "Edition"),
    field(h, model, "licence", "Licence"),
    SelectField(h, {
      key: "splitter",
      label: "Cited by",
      value: model.splitter,
      choices: splitterChoices,
      onPick: (value) => AddTextMessage.PickedSplitter({ value })
    })
  )

/** What it doesn't say about itself, which only its owner can answer. */
const Missing = (h: H, model: AddTextModel) => {
  const { details, missing } = model
  return [
    ...(missing.title ? [field(h, model, "title", "What is it called?")] : []),
    ...(missing.licence
      ? [
          ChoiceGroup(h, {
            key: "rights",
            label: "Why can this course use it?",
            value: rightsChoices.find(({ value }) => value === details.licence)?.value ?? null,
            choices: rightsChoices,
            onPick: (value) => AddTextMessage.Changed({ field: "licence", value })
          })
        ]
      : [])
  ]
}

/** What was found, as the course will keep it, with its first passages as the tutor will cite them. */
const Found = (h: H, model: AddTextModel) => {
  const { details, missing, splitter, text } = model
  const preview = previewSplit(splitter, text)
  return h.div.class("w-text-found").children(
    Stack(h, { gap: 1 }).children(
      !missing.title && Text(h, { role: "label" }).children(details.title),
      details.translator !== "" && Text(h, { role: "small" }).children(`Translated by ${details.translator}`),
      details.edition !== "" && Text(h, { role: "small" }).children(details.edition),
      !missing.licence && Text(h, { role: "small" }).children(details.licence),
      Text(h, { role: "small", tone: "quiet" }).children(splitWords(splitter, preview))
    ),
    preview.units.length > 0 &&
      h.dl
        .class("w-text-units")
        .children(
          preview.units
            .slice(0, 3)
            .flatMap(({ label, ref, text: words }) => [
              h.dt.key(`${ref}:at`).children(label),
              h.dd.key(`${ref}:words`).children(firstWords(words, 10))
            ])
        ),
    preview.warnings.map((words, i) => Text(h, { role: "small" }).key(`warning-${i}`).children(words))
  )
}

const Checking = (h: H, model: AddTextModel) =>
  Stack(h, { gap: 5 }).children(
    Found(h, model),
    ...(model.correcting
      ? [Correcting(h, model)]
      : [
          ...Missing(h, model),
          Row(h).children(
            Pressable(h, {
              label: "Edit these details",
              emphasis: "bare",
              size: "small",
              onPress: AddTextMessage.PressedCorrect()
            })
          )
        ])
  )

export const addTextView = (h: H, model: AddTextModel) => {
  const { problem, step } = model
  const adding = step._tag === "Adding"
  const giving = step._tag === "Giving"
  return Dialog(
    h,
    { key: "add-text", open: true, title: "Add a text", locked: adding, onClose: AddTextMessage.PressedClose() },
    Stack(h, { gap: 4 }).children(
      giving
        ? Giving(h, model)
        : step._tag === "Reading"
          ? Stack(h, { gap: 3 })
              .attr("role", "status")
              .children(Span(h, { tone: "quiet" }).children("Reading what it is"), Skeleton(h, { height: 120 }))
          : Checking(h, model),
      problem !== null && Text(h).attr("role", "alert").children(problem)
    ),
    [
      giving
        ? Pressable(h, { label: "Cancel", onPress: AddTextMessage.PressedClose() }).key("cancel")
        : Pressable(h, { label: "Back", disabled: adding, onPress: AddTextMessage.PressedBack() }).key("back"),
      giving
        ? Pressable(h, { label: "Next", emphasis: "primary", onPress: AddTextMessage.PressedNext() }).key("next")
        : Pressable(h, {
            label: adding ? "Adding" : "Add text",
            emphasis: "primary",
            disabled: step._tag !== "Checking",
            onPress: AddTextMessage.PressedAdd()
          }).key("add")
    ]
  )
}

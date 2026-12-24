/**
 * Adding a text to a course. The owner gives the words, and everything else is worked out from them: what it is, from
 * its opening, and how it's cited, from the marks in it. They're asked only for what the text doesn't say.
 */
import { ApiClient } from "@tutor/core/client"
import { CourseId } from "@tutor/domain"
import { Effect, Layer, Record, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html, HtmlFiles } from "effect/ui/html"
import { AddSource, DescribeText } from "./api.ts"
import { AddTextMessage, AddTextModel, Step } from "./addText.model.ts"
import { addTextView } from "./addText.view.ts"
import {
  detailsFrom,
  fileAccept,
  fileRefusal,
  guessSplitter,
  openingOf,
  pageRefusal,
  previewSplit,
  textProblem,
  withDropped
} from "./texts.logic.ts"
import { storedText } from "@tutor/core/corpus/markings"

const AddTextEvents = UiSchema.TaggedEnum({ Closed: {} })

/** Why the server didn't add it, from its status. */
export const addFailureWords = (status: number): string => {
  switch (status) {
    case 0:
      return "The tutor couldn't be reached. Nothing was added. Try again."
    case 403:
      return "Only the course's owner can add a text to it."
    case 413:
      return "It's too long to add at once. Add a part of it."
    default:
      return "It wasn't added. Try again in a minute."
  }
}

/** Reads a dropped or chosen file as text. A new file stops the one before it. */
const ReadTextFile = Command.make(
  "ReadStudioTextFile",
  { args: { file: Schema.instanceOf(File) }, mode: "switch" },
  ({ file }) =>
    HtmlFiles.readAsText(file).pipe(
      Effect.match({
        onSuccess: (text) => AddTextMessage.ReadFile({ name: file.name, text }),
        onFailure: () => AddTextMessage.FailedRead({ name: file.name })
      })
    )
)

const empty = { title: "", translator: "", edition: "", licence: "" }

/** The words are in, so it works out the rest: what they're marked with here, and what they are from the model. */
const reading = (courseId: CourseId, text: string, file: string | null) => {
  const opening = openingOf(text)
  if (opening === null) return null
  const splitter = guessSplitter(text)
  const next = {
    step: Step.Reading(),
    text,
    file,
    splitter,
    preview: previewSplit(splitter, text),
    correcting: false,
    problem: null
  }
  const describe = DescribeText.make({
    courseId,
    opening,
    ...(file === null ? {} : { fileName: file.slice(0, 200) })
  }).pipe(
    Command.match({
      onSuccess: (details) => AddTextMessage.Described({ details }),
      onFailure: () => AddTextMessage.Described({ details: null })
    })
  )
  return { next, describe }
}

export const AddTextNoDeps = Html.component({
  name: "AddText",
  props: Schema.Struct({ courseId: CourseId }),
  model: AddTextModel,
  message: AddTextMessage,
  events: AddTextEvents
}).make({
  init: () => ({
    step: Step.Giving(),
    text: "",
    file: null,
    details: empty,
    splitter: "heading" as const,
    preview: { units: [], warnings: [] },
    missing: { title: false, licence: false },
    correcting: false,
    problem: null
  }),
  update: {
    Typed: ($, { value }) => $.evolve({ text: value, file: null, problem: null }),
    DroppedText: ($, { value }) => $.evolve({ text: withDropped($.model.text, value), file: null, problem: null }),
    DroppedPage: ($) => $.evolve({ problem: pageRefusal(null) }),
    PressedChooseFile: ($) =>
      $.run(HtmlFiles.pick(({ files }) => AddTextMessage.GotFiles({ files }), { accept: fileAccept })),
    GotFiles: ($, { files }) => {
      const [file] = files
      if (file === undefined) return $.model
      const reason = fileRefusal(file)
      return reason === null
        ? $.evolve({ problem: null }).run(ReadTextFile.make({ file }))
        : $.evolve({ problem: reason })
    },
    ReadFile: ($, { name, text }) => {
      const read = reading($.props.courseId, text, name)
      return read === null
        ? $.evolve({ problem: `"${name}" has no words in it.` })
        : $.evolve(read.next).run(read.describe)
    },
    FailedRead: ($, { name }) => $.evolve({ problem: `"${name}" couldn't be read. Try again, or paste its text.` }),
    PressedNext: ($) => {
      const read = reading($.props.courseId, $.model.text, $.model.file)
      return read === null ? $.evolve({ problem: "Paste a text first." }) : $.evolve(read.next).run(read.describe)
    },
    Described: ($, { details: read }) => {
      if ($.model.step._tag !== "Reading") return $.model
      const details = detailsFrom(read, $.model.file)
      return $.evolve({
        step: Step.Checking(),
        details,
        missing: { title: details.title === "", licence: details.licence === "" }
      })
    },
    Changed: ($, { field: name, value }) => $.evolve({ details: { ...$.model.details, [name]: value }, problem: null }),
    PickedSplitter: ($, { value }) =>
      $.evolve({ splitter: value, preview: previewSplit(value, $.model.text), problem: null }),
    PressedCorrect: ($) => $.evolve({ correcting: true, missing: { title: false, licence: false } }),
    PressedBack: ($) => $.evolve({ step: Step.Giving(), problem: null }),
    PressedAdd: ($) => {
      const { details, preview, splitter, step, text } = $.model
      if (step._tag !== "Checking") return $.model
      const { problems, referenceScheme, text: stored } = storedText(splitter, text)
      const problem = textProblem(text, details, preview, problems)
      if (problem !== null) return $.evolve({ problem })
      const { edition, licence, title, translator } = details
      return $.evolve({ step: Step.Adding(), problem: null }).run(
        AddSource.make({
          courseId: $.props.courseId,
          title: title.trim(),
          licence: licence.trim(),
          referenceScheme,
          text: stored,
          // What's left blank isn't sent, so the server keeps none.
          ...Record.filter({ edition: edition.trim(), translator: translator.trim() }, (words) => words !== "")
        }).pipe(
          Command.match({
            onSuccess: () => AddTextMessage.Added(),
            onFailure: ({ status }) => AddTextMessage.FailedAdd({ status })
          })
        )
      )
    },
    Added: ($) => $.emit(AddTextEvents.Closed()),
    FailedAdd: ($, { status }) => $.evolve({ step: Step.Checking(), problem: addFailureWords(status) }),
    PressedClose: ($) => $.emit(AddTextEvents.Closed())
  },
  view: addTextView
})

export const AddText = AddTextNoDeps.pipe(
  Component.provide(Layer.mergeAll(AddSource.layer, DescribeText.layer).pipe(Layer.provide(ApiClient.layer)))
)

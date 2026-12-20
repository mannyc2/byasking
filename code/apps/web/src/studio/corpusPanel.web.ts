/**
 * The course's texts: the ones it has, a pasted one split as the server will split it, and a box to test a citation
 * against them. The preview, its warnings and the stored text are worked out here, before anything is sent.
 */
import { CourseId } from "@tutor/domain"
import { Effect, Layer, Schema } from "effect"
import { Command, Component } from "effect/ui"
import { Html, HtmlFiles } from "effect/ui/html"
import { notThereYet } from "../services/http.ts"
import { StudioApi } from "./api.ts"
import { checkLocally } from "./citations.logic.ts"
import {
  fileAccept,
  fileRefusal,
  guessSplitter,
  pageRefusal,
  previewSplit,
  storedText,
  titleFromFile,
  withDropped
} from "./corpusPanel.logic.ts"
import { AddState, CheckState, CorpusMessage, CorpusModel, emptyCorpus, FileState } from "./corpusPanel.model.ts"
import { corpusView } from "./corpusPanel.view.ts"
import { StudioSources } from "./reads.ts"
import { AddStudioSource, CheckCitation } from "./writes.ts"

const ReadSourcesAgain = Command.make("ReadStudioSourcesAgain", { args: { courseId: CourseId } }, ({ courseId }) =>
  Effect.as(StudioSources.invalidate({ courseId }), Component.noop)
)

/** Reads a dropped or chosen file as text. A new file read stops the one before it. */
const ReadTextFile = Command.make(
  "ReadStudioTextFile",
  { args: { file: Schema.instanceOf(File) }, mode: "switch" },
  ({ file }) =>
    HtmlFiles.readAsText(file).pipe(
      Effect.match({
        onSuccess: (text) => CorpusMessage.ReadFile({ name: file.name, text }),
        onFailure: () => CorpusMessage.FailedRead({ name: file.name })
      })
    )
)

/** The text box with new words in it: the way of marking them is guessed again, unless the owner picked one. */
const withText = (model: CorpusModel, text: string): Partial<CorpusModel> => ({
  text,
  splitter: model.chosen ? model.splitter : guessSplitter(text),
  adding: AddState.Idle()
})

/** Why the pasted text can't be added as it is, or null when it can. */
const missing = (model: CorpusModel, units: number, problems: ReadonlyArray<string>): string | null => {
  if (model.text.trim() === "") return "Paste a text first."
  if (units === 0) return "Nothing in it could be cited. Pick how it is marked, or add the marks."
  if (problems.length > 0) return `${problems.join(" ")} Fix the numbering so citations point at the right place.`
  if (model.title.trim() === "") return "Give it a title: citations name it."
  if (/[[\]]/.test(model.title)) return "A title can't have square brackets: they would end the citation that names it."
  if (model.licence.trim() === "") return "Say what licence lets you share it."
  return null
}

export const StudioCorpusPanelNoDeps = Html.component({
  name: "StudioCorpusPanel",
  props: Schema.Struct({ courseId: CourseId }),
  model: CorpusModel,
  message: CorpusMessage,
  queries: { sources: { query: StudioSources, args: ({ props }) => ({ courseId: props.courseId }) } }
}).make({
  init: () => emptyCorpus,
  update: {
    TypedText: ($, { value }) => $.evolve(withText($.model, value)),
    DroppedText: ($, { value }) => $.evolve(withText($.model, withDropped($.model.text, value))),
    DroppedPage: ($) => $.evolve({ file: FileState.Refused({ reason: pageRefusal(null) }) }),
    PressedChooseFile: ($) =>
      $.run(HtmlFiles.pick(({ files }) => CorpusMessage.GotFiles({ files }), { accept: fileAccept })),
    GotFiles: ($, { files }) => {
      const [file] = files
      if (file === undefined) return $.model
      const reason = fileRefusal(file)
      if (reason !== null) return $.evolve({ file: FileState.Refused({ reason }) })
      return $.evolve({ file: FileState.Reading({ name: file.name }) }).run(ReadTextFile.make({ file }))
    },
    ReadFile: ($, { name, text }) =>
      $.evolve({
        ...withText($.model, text),
        title: $.model.title.trim() === "" ? titleFromFile(name) : $.model.title,
        file: FileState.Read({ name })
      }),
    FailedRead: ($, { name }) =>
      $.evolve({ file: FileState.Refused({ reason: `"${name}" couldn't be read. Try again, or paste its text.` }) }),
    PickedSplitter: ($, { value }) => $.evolve({ splitter: value, chosen: true }),
    TypedTitle: ($, { value }) => $.evolve({ title: value }),
    TypedLicence: ($, { value }) => $.evolve({ licence: value }),
    TypedEdition: ($, { value }) => $.evolve({ edition: value }),
    TypedTranslator: ($, { value }) => $.evolve({ translator: value }),
    PressedAdd: ($) => {
      const { edition, licence, splitter, text, title, translator } = $.model
      if ($.model.adding._tag === "Adding") return $.model
      const stored = storedText(splitter, text)
      const reason = missing($.model, previewSplit(splitter, text).units.length, stored.problems)
      if (reason !== null) return $.evolve({ adding: AddState.Refused({ reason }) })
      const source = { title: title.trim(), licence: licence.trim(), edition, translator }
      const { referenceScheme, text: upload } = stored
      return $.evolve({ adding: AddState.Adding() }).run(
        AddStudioSource.make({ courseId: $.props.courseId, ...source, referenceScheme, text: upload }).pipe(
          Command.match({
            onSuccess: ({ reused, source: added }) => CorpusMessage.AddedSource({ title: added.title, reused }),
            onFailure: ({ status }) => CorpusMessage.FailedAdd({ status })
          })
        )
      )
    },
    AddedSource: ($, { reused, title }) => $.evolve({ adding: AddState.Added({ title, reused }) }),
    FailedAdd: ($, { status }) =>
      $.evolve({ adding: notThereYet(status) ? AddState.Unavailable() : AddState.Failed({ status }) }),
    TypedBeat: ($, { value }) => $.evolve({ beat: value, check: CheckState.Idle() }),
    PressedCheck: ($) =>
      $.model.beat.trim() === ""
        ? $.model
        : $.evolve({ check: CheckState.Checking() }).run(
            CheckCitation.make({ courseId: $.props.courseId, text: $.model.beat }).pipe(
              Command.match({
                onSuccess: (answer) => CorpusMessage.CheckedBeat({ answer }),
                onFailure: ({ status }) => CorpusMessage.FailedCheck({ status })
              })
            )
          ),
    CheckedBeat: ($, { answer }) =>
      $.evolve({
        check:
          answer._tag === "Passed"
            ? CheckState.Passed({ refs: answer.refs, here: false })
            : CheckState.Refused({ problems: answer.problems.map(({ message }) => message), here: false })
      }),
    // A server without the check: the page checks against the text it is previewing.
    FailedCheck: ($, { status }) => {
      if (!notThereYet(status)) return $.evolve({ check: CheckState.Failed({ status }) })
      const { beat, splitter, text, title } = $.model
      const local = checkLocally(beat, title.trim(), previewSplit(splitter, text).units)
      return $.evolve({
        check:
          local._tag === "Passed"
            ? CheckState.Passed({ refs: local.refs, here: true })
            : CheckState.Refused({ problems: local.problems.map(({ message }) => message), here: true })
      })
    },
    PressedRetrySources: ($) => $.run(ReadSourcesAgain.make({ courseId: $.props.courseId }))
  },
  view: (h, model) => corpusView(h, model, previewSplit(model.splitter, model.text), h.queries.sources)
})

export const StudioCorpusPanel = StudioCorpusPanelNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(AddStudioSource.layer, CheckCitation.layer, StudioSources.layer).pipe(Layer.provide(StudioApi.layer))
  )
)

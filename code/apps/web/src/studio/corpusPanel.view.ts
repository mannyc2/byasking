/** The texts panel's view: the course's texts, a pasted one split as it would be stored, and a citation to test. */
import type { SourceView } from "@tutor/core/ports/CorpusSearch"
import { ChoiceGroup, Heading, Notice, Pressable, Row, Span, Stack, Text, TextField } from "@tutor/design-system/web"
import { SourceState } from "@tutor/ui/corpus/logic"
import { SourceList } from "@tutor/ui/corpus/web"
import { DataList, ErrorState, Section } from "@tutor/ui/web"
import { AsyncResult } from "effect/reactivity"
import type { Html } from "effect/ui/html"
import { notThereYet } from "../services/http.ts"
import { statusOf } from "../pages/parts.ts"
import { firstWords, lengthWords, type Preview, splitterChoices } from "./corpusPanel.logic.ts"
import {
  addFailureWords,
  AddState,
  CheckState,
  CorpusMessage,
  type CorpusModel,
  FileState
} from "./corpusPanel.model.ts"

type H = Html.H<CorpusMessage>

/** As many units as the preview lists. The rest are counted. */
const SHOWN = 60

const sourceState = ({ status }: SourceView): SourceState =>
  status === "ready"
    ? SourceState.Ready()
    : status === "failed"
      ? SourceState.Failed({ reason: "The server couldn't split it into passages." })
      : SourceState.Ingesting({ step: "indexing", progress: 0.5 })

export const sourcesView = (
  h: H,
  sources: AsyncResult.AsyncResult<{ readonly sources: ReadonlyArray<SourceView> }, unknown>
) =>
  AsyncResult.match(sources, {
    onInitial: () => SourceList(h, { key: "sources", loading: true, sources: [] }),
    onFailure: ({ cause, waiting }) => {
      const status = statusOf(cause)
      return notThereYet(status)
        ? Text(h, { tone: "quiet" }).children("This server can't list a course's texts yet.")
        : ErrorState(h, {
            cause: status === 403 ? "missing" : "failed",
            what: "this course's texts",
            onRetry: CorpusMessage.PressedRetrySources(),
            retrying: waiting
          })
    },
    onSuccess: ({ value }) =>
      SourceList(h, {
        key: "sources",
        sources: value.sources.map((source) => ({
          key: source.sourceId,
          title: source.title,
          state: sourceState(source),
          edition: source.edition,
          translator: source.translator === "" ? undefined : source.translator,
          licence: source.licence
        }))
      })
  })

const previewView = (h: H, preview: Preview) =>
  Stack(h, { gap: 3 }).children(
    Heading(h, 3).children("Preview"),
    preview.units.length > 0 &&
      Text(h, { tone: "quiet" }).children(
        preview.units.length === 1 ? "It splits into one passage." : `It splits into ${preview.units.length} passages.`
      ),
    preview.warnings.map((warning, i) => Notice(h, { text: warning }).key(`warning-${i}`)),
    preview.units.length > 0 &&
      DataList(
        h,
        { label: "Passages", compact: true },
        preview.units.slice(0, SHOWN).map(({ code, label, ref, text }) => ({
          key: ref,
          title: label,
          detail: code ? "Code, kept line for line." : firstWords(text),
          ends: [
            ...(label === ref ? [] : [Span(h, { role: "small", tone: "muted" }).children(ref)]),
            Span(h, { role: "small", numeric: true }).children(lengthWords(text))
          ]
        }))
      ),
    preview.units.length > SHOWN &&
      Text(h, { tone: "quiet" }).children(`${preview.units.length - SHOWN} more not listed.`)
  )

const addNotice = (h: H, adding: AddState) =>
  AddState.match(adding, {
    Idle: () => null,
    Adding: () => Text(h, { tone: "quiet" }).attr("role", "status").children("Adding the text."),
    Added: ({ reused, title }) =>
      Notice(h, {
        text: reused
          ? `"${title}" was in the catalogue already, so the course uses that copy.`
          : `"${title}" was added.`,
        detail: "It shows in the list above while the tutor makes it searchable."
      }),
    Refused: ({ reason }) => Notice(h, { text: reason, detail: "Nothing was sent." }),
    Unavailable: () => Notice(h, { text: "This server can't take texts from the studio yet." }),
    Failed: ({ status }) => Notice(h, { text: addFailureWords(status) })
  })

const fileNotice = (h: H, file: FileState) =>
  FileState.match(file, {
    Idle: () => null,
    Reading: ({ name }) => Text(h, { tone: "quiet" }).attr("role", "status").children(`Reading "${name}".`),
    Read: ({ name }) => Text(h, { tone: "quiet" }).attr("role", "status").children(`Read "${name}" into the box.`),
    Refused: ({ reason }) => Notice(h, { text: reason, detail: "The text box is as it was." })
  })

/** The text box, which a file or some text can be dropped on. Choosing a file does the same without a pointer. */
const textBox = (h: H, model: CorpusModel) =>
  Stack(h, { gap: 2 })
    .dropTarget({ accepts: ["Files", "text/plain", "text/html"], dropEffect: "copy" })
    .on("drop", ({ data, files }) => {
      if (files.length > 0) return CorpusMessage.GotFiles({ files })
      // A page's markup is never taken: only its plain words, when the drag carries them.
      const dropped = data["text/plain"]
      if (dropped !== undefined)
        return dropped.trim() === "" ? undefined : CorpusMessage.DroppedText({ value: dropped })
      return data["text/html"] === undefined ? undefined : CorpusMessage.DroppedPage()
    })
    .children(
      Text(h, { tone: "quiet" }).children(
        "Paste the text, drop a file on the box, or choose one. Plain text files up to 2 MB: .txt, .md or .json."
      ),
      TextField(h, {
        key: "text",
        label: "Text",
        multiline: true,
        value: model.text,
        onUpdate: (value) => CorpusMessage.TypedText({ value })
      }),
      Row(h, { gap: 3, wrap: true }).children(
        Pressable(h, {
          label: "Choose a file",
          disabled: model.file._tag === "Reading",
          onPress: CorpusMessage.PressedChooseFile()
        })
      ),
      fileNotice(h, model.file)
    )

export const addView = (h: H, model: CorpusModel, preview: Preview) =>
  Stack(h, { gap: 4 }).children(
    textBox(h, model),
    ChoiceGroup(h, {
      key: "splitter",
      label: "How it is marked",
      value: model.splitter,
      choices: splitterChoices,
      onPick: (value) => CorpusMessage.PickedSplitter({ value })
    }),
    model.text.trim() !== "" && previewView(h, preview),
    TextField(h, {
      key: "title",
      label: "Title",
      hint: "What citations call it, as Meno in [[Meno 80d]].",
      value: model.title,
      onUpdate: (value) => CorpusMessage.TypedTitle({ value })
    }),
    TextField(h, {
      key: "licence",
      label: "Licence",
      hint: "Public domain, or the licence that lets you share it.",
      value: model.licence,
      onUpdate: (value) => CorpusMessage.TypedLicence({ value })
    }),
    Row(h, { gap: 3, wrap: true, align: "start" }).children(
      TextField(h, {
        key: "edition",
        label: "Edition",
        value: model.edition,
        onUpdate: (value) => CorpusMessage.TypedEdition({ value })
      }),
      TextField(h, {
        key: "translator",
        label: "Translator",
        value: model.translator,
        onUpdate: (value) => CorpusMessage.TypedTranslator({ value })
      })
    ),
    Pressable(h, {
      label: "Add text",
      emphasis: "primary",
      disabled: model.adding._tag === "Adding",
      onPress: CorpusMessage.PressedAdd()
    }),
    addNotice(h, model.adding)
  )

const checkResult = (h: H, check: CheckState) => {
  const by = (here: boolean) =>
    here ? "Checked here, against the text previewed above." : "Checked by the server, against the course's texts."
  return CheckState.match(check, {
    Idle: () => null,
    Checking: () => Text(h, { tone: "quiet" }).attr("role", "status").children("Checking."),
    Passed: ({ here, refs }) =>
      Stack(h, { gap: 2 }).children(
        Text(h).children(
          refs.length === 0 ? "It cites nothing, so there is nothing to check." : "Every citation holds."
        ),
        refs.map((ref) => Text(h).key(ref).children(ref)),
        Text(h, { tone: "quiet" }).children(by(here))
      ),
    Refused: ({ here, problems }) =>
      Stack(h, { gap: 2 }).children(
        problems.map((problem, i) => Text(h).key(`problem-${i}`).children(problem)),
        Text(h, { tone: "quiet" }).children(by(here))
      ),
    Failed: ({ status }) =>
      Text(h).children(status === 0 ? "The tutor couldn't be reached. Try again." : "The check didn't run. Try again.")
  })
}

export const checkView = (h: H, model: CorpusModel) =>
  Stack(h, { gap: 3 }).children(
    TextField(h, {
      key: "beat",
      label: "Something the tutor might say",
      multiline: true,
      hint: "Cite as [[Meno 80d]], and quote word for word.",
      value: model.beat,
      onUpdate: (value) => CorpusMessage.TypedBeat({ value })
    }),
    Row(h, { gap: 2 }).children(
      Pressable(h, {
        label: "Check citations",
        disabled: model.check._tag === "Checking",
        onPress: CorpusMessage.PressedCheck()
      })
    ),
    checkResult(h, model.check)
  )

export const corpusView = (h: H, model: CorpusModel, preview: Preview, sources: Parameters<typeof sourcesView>[1]) =>
  Stack(h, { gap: 8 }).children(
    Section(h, { title: "Texts in this course" }, sourcesView(h, sources)),
    Section(h, { title: "Add a text" }, addView(h, model, preview)),
    Section(h, { title: "Test a citation" }, checkView(h, model))
  )

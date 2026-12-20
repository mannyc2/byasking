import { TestDevice } from "@effect/ui-native/testing"
import * as Native from "@effect/ui-native/Native"
import { describe, expect, it } from "@effect/vitest"
import { DateTime, Effect, Layer, Result, Schema } from "effect"
import { UiSchema, type View } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, Play, TestHost } from "effect/ui/testing"
import * as corpus from "../src/corpus.logic.ts"
import * as corpusNative from "../src/corpus.native.ts"
import * as corpusWeb from "../src/corpus.web.ts"
import * as native from "../src/native.ts"

const {
  AddSourceState,
  PassageNoteState,
  PassageState,
  ReaderState,
  ReportCourseState,
  ShareCourseState,
  SourceState,
  StartCourseState
} = corpus

/** Jowett's Meno, cut short, with the marks a catalogue text carries. */
const MENO = `A note on the text.
[80d] Meno: And how will you enquire, Socrates,
into that which you do not know?

[80e] Socrates: You argue that a man cannot enquire either about that which he knows, or about that which he does
not know [12]; for if he knows, he has no need to enquire.

[82b] Socrates: Tell me, boy, do you know that a figure like this is a square?

Boy: I do. [82c] Socrates: A square may be of any size?

Boy: Certainly.`

const units = corpus.splitByStephanus(MENO)
const at = (ref: string): corpus.RefUnit => units.find((unit) => unit.ref === ref) ?? { ref, text: "" }
/** The words a span covers, read back from the text. */
const read = ({ end, ref, start }: corpus.RefSpan) => at(ref).text.slice(start, end)

describe("the corpus entry points", () => {
  it("name the same components on the web and on iOS, and none that the main ones have", () => {
    expect(Object.keys(corpusNative).sort()).toEqual(Object.keys(corpusWeb).sort())
    expect(Object.keys(corpusWeb)).toHaveLength(13)
    expect(Object.keys(corpusNative).filter((name) => name in native)).toEqual([])
  })
})

describe("splitting a source", () => {
  it("cuts the Meno at its Stephanus marks, also inside a line", () => {
    expect(units.map(({ ref }) => ref)).toEqual(["80d", "80e", "82b", "82c"])
    expect(at("80d").text).toBe("Meno: And how will you enquire, Socrates, into that which you do not know?")
    expect(at("82b").text).toBe("Socrates: Tell me, boy, do you know that a figure like this is a square?\nBoy: I do.")
  })

  it("leaves a footnote's number in the text, and what comes before the first mark out", () => {
    expect(at("80e").text).toContain("not know [12]; for if")
    expect(units.some(({ text }) => text.includes("A note on the text"))).toBe(false)
  })

  it("reads a page mark and then its letters", () => {
    const loeb = corpus.splitByStephanus("[70] Can you tell me [b] whether virtue [c] can be taught [71] or not")
    expect(loeb.map(({ ref }) => ref)).toEqual(["70a", "70b", "70c", "71a"])
    expect(corpus.splitByStephanus("Nothing here is marked [b].")).toEqual([])
  })

  it("numbers the paragraphs under each heading", () => {
    const guide = corpus.splitByHeading("Start\n\n# One\nFirst\n\nSecond\n\n## Deeper\n\nThird\n\n# Two\n\nFourth")
    expect(guide).toEqual([
      { ref: "1", text: "Start" },
      { ref: "1.1", text: "First", heading: "One" },
      { ref: "1.2", text: "Second", heading: "One" },
      { ref: "1.1.1", text: "Third", heading: "Deeper" },
      { ref: "2.1", text: "Fourth", heading: "Two" }
    ])
  })

  it("never gives two paragraphs one reference, even when headings skip levels", () => {
    const refs = corpus.splitByHeading("### a\n\nx\n\n## b\n\nx\n\n#### c\n\nx\n\n# d\n\nx").map(({ ref }) => ref)
    expect(new Set(refs).size).toBe(4)
  })

  it("groups units into contents", () => {
    const titles = (from: ReadonlyArray<corpus.RefUnit>) =>
      corpus.sectionsOf(from).map(({ title, ...range }) => [title, corpus.rangeWords(range)])
    expect(titles(units)).toEqual([
      ["Page 80", "80d to 80e"],
      ["Page 82", "82b to 82c"]
    ])
    expect(titles(corpus.splitByHeading("Before\n\n# One\n\nx\n\ny"))).toEqual([
      ["Beginning", "1"],
      ["One", "1.1 to 1.2"]
    ])
  })
})

describe("citations", () => {
  it("are read with where they stand in the words", () => {
    const words = "He isn't told [[Meno 82b]], nor later [[Meno 82B-c]]."
    const found = corpus.parseCitationRefs(words)
    expect(found.map(({ from, source, to }) => [source, from, to])).toEqual([
      ["Meno", "82b", "82b"],
      ["Meno", "82b", "82c"]
    ])
    expect(found.map(({ end, start }) => words.slice(start, end))).toEqual(found.map(({ raw }) => raw))
  })

  it("take titles of several words, ranges over pages, and numbered texts", () => {
    const places = corpus
      .parseCitationRefs("[[Nicomachean Ethics 2.1.3]] [[Republic 514a–515b]] [[Guide 2.3-5]] [[Meno 82]]")
      .map(({ from, source, to }) => `${source}: ${from}, ${to}`)
    expect(places).toEqual([
      "Nicomachean Ethics: 2.1.3, 2.1.3",
      "Republic: 514a, 515b",
      "Guide: 2.3, 2.5",
      "Meno: 82, 82"
    ])
  })

  it("that name no place are reported, so a beat can be refused", () => {
    expect(corpus.malformedCitations("[[Meno]] and [[82b]] and [[Meno 82z]] and [[Meno 82b]]")).toEqual([
      "[[Meno]]",
      "[[82b]]",
      "[[Meno 82z]]"
    ])
    expect(corpus.parseCitationRefs("[[Meno]]")).toEqual([])
  })

  it("resolve to units, or to none", () => {
    const refs = (from: string, to: string) => corpus.unitsIn(units, { from, to }).map(({ ref }) => ref)
    expect(refs("80e", "82b")).toEqual(["80e", "82b"])
    expect(refs("82", "82")).toEqual(["82b", "82c"])
    expect([refs("99a", "99a"), refs("82b", "99a"), refs("82c", "80d"), refs("8", "8")]).toEqual([[], [], [], []])
  })

  it("find what a learner means by what they typed", () => {
    const typed = ["82B", " Meno 82b ", "82", "", "99z"]
    expect(typed.map((words) => corpus.findRef(units, words))).toEqual(["82b", "82b", "82b", undefined, undefined])
  })
})

describe("a quoted excerpt", () => {
  const check = (quote: string, from: string, to = from) => corpus.validateQuotedExcerpt(units, { from, to }, quote)
  const reason = (result: ReturnType<typeof check>) =>
    Result.isFailure(result) ? result.failure.reason : "it was accepted"
  const words = (result: ReturnType<typeof check>) => Result.getOrThrow(result).map(read)

  it("is found where it stands, word for word", () => {
    expect(words(check("a figure like this is a square", "82b"))).toEqual(["a figure like this is a square"])
    expect(Result.getOrThrow(check("Boy: I do.", "82b"))[0]?.start).toBe(at("82b").text.indexOf("Boy"))
  })

  it("may differ in quotation marks, capitals, spacing and a closing comma", () => {
    expect(words(check("“tell me,  boy,”", "82b"))).toEqual(["Tell me, boy"])
  })

  it("may leave words out, but not change their order", () => {
    expect(words(check("Tell me, boy … is a square?", "82b"))).toEqual(["Tell me, boy", "is a square?"])
    expect(reason(check("is a square … Tell me, boy", "82b"))).toBe("not-in-passage")
  })

  it("may run from one unit into the next when both are cited", () => {
    expect(words(check("I do. Socrates: A square", "82b", "82c"))).toEqual(["I do.", "Socrates: A square"])
    expect(reason(check("I do. Socrates: A square", "82b"))).toBe("not-in-passage")
  })

  it("is refused when it's invented, altered, or from somewhere else", () => {
    for (const quote of [
      "Virtue is knowledge",
      "a figure like this is a circle",
      "he has no need to enquire",
      "figure like this is a squ"
    ]) {
      expect(reason(check(quote, "82b"))).toBe("not-in-passage")
    }
  })

  it("is refused with words that say what to do", () => {
    const refused = check("Virtue is knowledge", "82b", "82c")
    expect(Result.isFailure(refused) ? refused.failure.message : "").toMatch(/aren't in 82b to 82c\. Quote the text/)
    expect(reason(check("a square", "99a"))).toBe("no-such-passage")
    expect(["", " “…” ", "..."].map((quote) => reason(check(quote, "82b")))).toEqual(["empty", "empty", "empty"])
  })
})

describe("Passage", () => {
  const { Reading, Selected, Selecting } = PassageState

  it("picks one unit, then up to another in either direction, then starts again", () => {
    const one = corpus.pressUnit(Selecting(), "80e", units)
    expect(one).toEqual(Selected({ startRef: "80e", endRef: "80e" }))
    expect(corpus.pressUnit(one, "82c", units)).toEqual(Selected({ startRef: "80e", endRef: "82c" }))
    const back = corpus.pressUnit(one, "80d", units)
    expect(back).toEqual(Selected({ startRef: "80d", endRef: "80e" }))
    expect(corpus.pressUnit(back, "82b", units)).toEqual(Selected({ startRef: "82b", endRef: "82b" }))
    expect(corpus.pressUnit(one, "80e", units)).toEqual(Selecting())
    expect([corpus.selectedRange(Reading()), corpus.selectedRange(back)]).toEqual([
      undefined,
      { from: "80d", to: "80e" }
    ])
  })

  it("cuts a unit where marks start and end, and loses none of its text", () => {
    const unit = at("82b")
    const highlight = corpus.spanIn(unit, "boy, do you know")
    const attention = { state: "attention" } as const
    const cut = corpus.segmentsOf(unit, {
      highlights: highlight === undefined ? [] : [highlight],
      phrases: [
        { ref: "82b", words: "do you know that", signal: attention },
        { ref: "82b", words: "not in the text", signal: { link: "link1" } },
        { ref: "82c", words: "square", signal: { link: "link1" } }
      ]
    })
    expect(cut.map(({ text }) => text).join("")).toBe(unit.text)
    expect(cut.filter(({ signals }) => signals.length > 0)).toEqual([
      { text: "boy, ", signals: [{ state: "own" }] },
      { text: "do you know", signals: [{ state: "own" }, attention] },
      { text: " that", signals: [attention] }
    ])
    expect(corpus.segmentsOf(unit, { highlights: [corpus.wholeUnit(unit)] })).toHaveLength(1)
  })

  it("rings a selection once, and puts what can be done under its last unit", () => {
    const lines = corpus.passageLines({
      key: "p",
      source: "Meno",
      units,
      state: Selected({ startRef: "80e", endRef: "82b" }),
      actions: [{ label: "Highlight", onPress: "highlight" }]
    })
    expect(lines.map(({ selected }) => selected)).toEqual([
      undefined,
      { first: true, last: false },
      { first: false, last: true },
      undefined
    ])
    expect(lines.map(({ actions }) => actions.length)).toEqual([0, 0, 1, 0])
  })
})

describe("what the rest of the components say", () => {
  const now = DateTime.makeZonedUnsafe("2026-12-19T10:20:00Z", { timeZone: "Europe/Athens" })

  it("PassageNote saves only words, with neither button primary", () => {
    const quiet = {
      onUpdate: () => "",
      onSave: "",
      onCancel: "",
      menu: { open: false, onToggle: () => "", onPick: () => "" }
    }
    const note = { key: "n", ref: "82b", state: PassageNoteState.Saved({ text: "x" }), ...quiet }
    const editor = (draft: string) => corpus.noteEditor(note, draft).actions
    expect([editor("  ")[0]?.disabled, editor("He counts")[0]?.disabled]).toEqual([true, false])
    expect(editor("x").map(({ emphasis }) => emphasis)).not.toContain("primary")
    expect(corpus.noteMenu(note).made).toBe("learner")
  })

  it("SourcesSheet stays beside the page only as a side sheet, and has no reader for a text it can't show", () => {
    const sheet = (form: "sideSheet" | "bottomSheet", state: corpus.SourcesSheetState, shared: boolean) =>
      corpus.sourcesSheet({
        key: "s",
        form,
        state,
        title: "Meno 82b",
        details: { edition: "Perseus" },
        passage: shared ? { key: "p", source: "Meno", units } : undefined,
        reader: "/read",
        onClose: "close"
      })
    expect([sheet("sideSheet", "open", true), sheet("bottomSheet", "loading", true)].map((o) => o.sheet)).toEqual([
      { key: "s", title: "Meno 82b", onClose: "close", beside: true, open: true },
      { key: "s", title: "Meno 82b", onClose: "close", beside: false, open: true }
    ])
    expect(sheet("sideSheet", "closed", true).sheet.open).toBe(false)
    expect([sheet("sideSheet", "open", true), sheet("sideSheet", "open", false)].map((o) => o.reader?.label)).toEqual([
      "Open in reader",
      undefined
    ])
  })

  it("Reader says where a jump leads, or where the text starts and ends", () => {
    expect(corpus.jumpTo(units, "82B")).toEqual(Result.succeed("82b"))
    expect(corpus.jumpTo(units, "99z")).toEqual(Result.fail("There's no 99z in this text. It runs from 80d to 82c."))
    expect(corpus.jumpTo([], " ")).toEqual(Result.fail("Type a reference."))
  })

  it("Reader marks the section it's in, and on iOS opens there with a way back", () => {
    const reader = (ref?: string) => ({
      state: ref === undefined ? ReaderState.Ready() : ReaderState.AtReference({ ref }),
      hrefOf: (place: string) => `/read/${place}`,
      text: { units }
    })
    expect(corpus.contentsOf(reader("82c")).map(({ current, href }) => [href, current])).toEqual([
      ["/read/80d", false],
      ["/read/82b", true]
    ])
    expect(corpus.openedAt(reader("82c"))).toEqual({ units: [at("82b"), at("82c")], earlier: "/read/80d" })
    expect([corpus.openedAt(reader()), corpus.openedAt(reader("80e"))]).toEqual([{ units }, { units }])
  })

  it("SourceList puts each status in words, and leaves out facts it doesn't have", () => {
    const details = [
      SourceState.Ready(),
      SourceState.Ingesting({ step: "indexing", progress: 0.9 }),
      SourceState.Failed({ reason: "It's empty." }),
      SourceState.NotShared()
    ].map(corpus.sourceDetail)
    expect(details).toEqual([undefined, undefined, "Not added. It's empty.", expect.stringContaining("not its text")])
    expect(corpus.sourceFacts({ edition: "Your upload" })).toEqual([{ label: "Edition", value: "Your upload" }])
    expect(corpus.sourceMeter("Meno", { step: "indexing", progress: 0.9 }).words).toBe("Making it searchable")
  })

  it("AddSource says each step as it's reached, and gives every ending one thing to do", () => {
    const add = (state: corpus.AddSourceState, value = "Meno") => ({
      key: "a",
      state,
      input: "search" as const,
      value,
      title: "Meno",
      onInput: () => "input",
      onUpdate: () => "update",
      onFind: "find",
      onAdd: "add",
      onAgain: "again",
      onRetry: "retry",
      onDone: "done"
    })
    expect(corpus.ingestList("Meno", "splitting").steps.map(({ state }) => state)).toEqual(["done", "current", "later"])
    const { Failed, Guessed, Idle, Ingesting, Ready, Reused, Searching } = AddSourceState
    const endings = [Ready(), Reused(), Failed({ reason: "It's empty." }), Idle()].map(
      (state) => corpus.sourceOutcome(add(state))?.action.onPress
    )
    expect(endings).toEqual(["done", "done", "retry", undefined])
    const said = [Idle(), Searching(), Guessed(), Ingesting({ step: "reading", progress: 0 }), Ready()]
    expect(said.map((state) => corpus.addingWords(add(state)))).toEqual([
      "",
      "Looking for it",
      "The tutor found it",
      "Taking it in",
      "Meno is ready. The tutor can teach from it and cite it."
    ])
    const submits = [add(Idle()), add(Idle(), " "), add(Searching())].map((o) =>
      corpus.sourceField(o, "search").field.onSubmit?.()
    )
    expect(submits).toEqual(["find", undefined, undefined])
  })

  it("SavedBeats puts pinned ones first and keeps the order otherwise", () => {
    const beats = [1, 2, 3, 4].map((n) => ({ n, pinned: n % 2 === 0 }))
    expect(corpus.inOrder(beats).map(({ n }) => n)).toEqual([2, 4, 1, 3])
    const facts = corpus.beatFacts({ skill: "Recollection", savedAt: DateTime.subtract(now, { days: 1 }) }, now)
    expect(facts.map(({ value }) => value)).toEqual(["Recollection", "Yesterday"])
  })

  const share = (state: corpus.ShareCourseState, uploads: ReadonlyArray<string> = []) => ({
    key: "s",
    course: "Meno",
    state,
    link: "https://tutor.example.com/c/meno",
    copied: false,
    uploads,
    mayShare: false,
    confirming: false,
    onPick: (visibility: corpus.Visibility) => visibility,
    onCopy: "copy",
    onRights: () => "rights",
    onPublish: "ask",
    onConfirm: "publish",
    onClose: "close"
  })

  it("ShareCourse offers Publish only when there's something to publish", () => {
    const { Checking, LinkOnly, NeedsRightsAnswer, Private, Public, Publishing, Rejected } = ShareCourseState
    const states = [
      Private(),
      LinkOnly(),
      NeedsRightsAnswer(),
      Publishing(),
      Checking(),
      Public(),
      Rejected({ reason: "It's empty." })
    ]
    expect(states.map((state) => corpus.publishButton(share(state))?.label)).toEqual([
      undefined,
      undefined,
      "Publish",
      "Publishing",
      undefined,
      undefined,
      "Publish again"
    ])
    expect(states.map(corpus.visibilityOf)).toEqual(["private", "link", ...Array<string>(5).fill("public")])
    expect(corpus.shareLink(share(Private()))).toBeUndefined()
    expect(corpus.shareWords(Rejected({ reason: "It's empty." }))).toBe("It wasn't listed. It's empty.")
  })

  it("ShareCourse asks about uploads by name, and never with a danger button", () => {
    const { LinkOnly, NeedsRightsAnswer, Private } = ShareCourseState
    expect(corpus.rightsBox(share(NeedsRightsAnswer()))).toBeUndefined()
    expect(corpus.rightsBox(share(Private(), ["Notes"]))).toBeUndefined()
    expect(corpus.rightsBox(share(LinkOnly(), ["Notes", "Slides", "Essay"]))?.label).toBe(
      "I have the right to share Notes, Slides and Essay"
    )
    const { actions } = corpus.publishDialog(share(NeedsRightsAnswer()))
    expect(actions.map(({ emphasis, label }) => [label, emphasis])).toEqual([
      ["Cancel", undefined],
      ["Publish", "primary"]
    ])
  })

  it("VersionNotice and CourseCard have no button louder than the lesson", () => {
    const actions = corpus.versionActions({ changes: [], onSwitch: "switch", onLater: "later" })
    expect(actions.map(({ emphasis, label }) => [label, emphasis])).toEqual([
      ["Switch to newer version", undefined],
      ["Later", "bare"]
    ])
    const card = { title: "Meno", description: "", skills: 12, sources: 2, visibility: "link", href: "/c" } as const
    expect(corpus.courseFacts({ ...card, owner: "Ada" }).map(({ value }) => value)).toEqual([
      "Ada",
      "12",
      "2",
      "Link only"
    ])
    expect(corpus.courseFacts(card)).toHaveLength(3)
  })

  it("CourseBrowser counts in words, and uses tiles for three at most", () => {
    const say = (count: number, query: string) => corpus.resultWords({ state: "ready", count, query })
    expect([say(14, "virtue"), say(1, " virtue "), say(1, ""), say(0, "")]).toEqual([
      "14 public courses match virtue",
      "1 public course matches virtue",
      "1 public course",
      "0 public courses"
    ])
    const course = {
      key: "a",
      title: "",
      description: "",
      skills: 0,
      sources: 0,
      visibility: "public",
      href: ""
    } as const
    expect([3, 4].map((n) => corpus.cardLayout({ courses: Array(n).fill(course) }))).toEqual(["tile", "row"])
  })

  it("ReportCourse needs a reason, and then says what happens next", () => {
    const report = (state: corpus.ReportCourseState, reason: corpus.ReportReason | null) =>
      corpus.reportCourse({
        key: "r",
        open: true,
        course: "Meno",
        state,
        reason,
        details: "",
        onReason: () => "reason",
        onDetails: () => "details",
        onSend: "send",
        onClose: "close"
      })
    const { Failed, Idle, Sending, Sent } = ReportCourseState
    const send = [report(Idle(), null), report(Idle(), "spam"), report(Sending(), "spam")].map(
      ({ actions }) => actions[1]
    )
    expect(send.map((action) => [action?.label, action?.disabled])).toEqual([
      ["Send report", true],
      ["Send report", false],
      ["Sending", true]
    ])
    expect(report(Sent(), "spam")).toMatchObject({ sent: true, actions: [{ label: "Close" }] })
    expect(report(Failed({ reason: "No." }), "spam").error).toBe("No.")
  })

  it("StartCourse starts on a goal or a shared course, without waiting for a guess", () => {
    const { Creating, Empty, Failed, Guessed } = StartCourseState
    const can = (state: corpus.StartCourseState, goal: string, source: "blank" | "fromSharedLink" = "blank") =>
      corpus.canStart({ state, goal, source })
    expect([can(Empty(), " "), can(Empty(), "Meno"), can(Guessed(), "Meno"), can(Creating(), "Meno")]).toEqual([
      false,
      true,
      true,
      false
    ])
    expect(can(Empty(), "", "fromSharedLink")).toBe(true)
    expect(corpus.startError(Failed({ reason: "Try again." }))).toBe("The course didn't start. Try again.")
  })
})

/** What was sent, in order, by a view drawn on its own. */
const Log = Schema.Array(Schema.String)
const Sent = UiSchema.TaggedEnum({ Sent: { what: Schema.String } })
type Sent = typeof Sent.Type
const sent = (what: string): Sent => Sent.Sent({ what })
const named = (name: string) => HtmlLocator.role("button", { name })

const onWeb = (draw: (h: Html.H<Sent>) => View.Content<Sent, never>) =>
  HtmlPlay.make(
    Html.component({ name: "Web", model: Log, message: Sent }).make({
      init: () => [],
      update: ($, { what }) => [...$.model, what],
      view: draw
    }),
    {}
  )

const onPhone = (draw: (h: Native.Tags<Sent>) => View.Content<Sent, never>) =>
  Play.make(
    Native.component({ name: "Phone", model: Log, message: Sent }).make({
      init: () => [],
      update: ($, { what }) => [...$.model, what],
      view: draw
    }),
    {}
  )

const called = (name: string) =>
  Locator.make(`view named ${JSON.stringify(name)}`, (root) =>
    Locator.elements(root).filter((node) => node.props?.["accessibilityLabel"] === name)
  )
const press = { x: 0, y: 0 }
const TestLive = Layer.merge(TestHost.layer(), TestDevice.layer("ios"))

const passage = {
  key: "passage",
  source: "Meno",
  units,
  state: PassageState.Selected({ startRef: "82b", endRef: "82c" }),
  highlights: [corpus.wholeUnit(at("80d"))],
  phrases: [{ ref: "82b", words: "a square", signal: { state: "attention" } as const }],
  notes: [
    {
      key: "note",
      ref: "82c",
      state: PassageNoteState.Saved({ text: "He agrees too fast." }),
      onUpdate: sent,
      onSave: sent("save"),
      onCancel: sent("cancel"),
      menu: { open: true, onToggle: () => sent("toggle"), onPick: sent }
    }
  ],
  onPress: sent,
  actions: [{ label: "Highlight", onPress: sent("highlight") }]
}

describe("on the web", () => {
  it.effect("a passage is pressed by its references, and says what's picked and marked", () =>
    Effect.gen(function* () {
      const play = yield* onWeb((h) => corpusWeb.Passage(h, passage))
      yield* play.expect(named("Select 82b")).toHaveAttributes({ "aria-pressed": "true" })
      yield* play.expect(named("Select 80e")).toHaveAttributes({ "aria-pressed": "false" })
      yield* play.click(named("Select 80e"))
      yield* play.click(named("Highlight"))
      yield* play.click(HtmlLocator.role("menuitem", { name: "Remove" }))
      expect(play.root.model()).toEqual(expect.arrayContaining(["80e", "highlight", "remove"]))
      const marks = (state: string) => Locator.attr("data-state", state).pipe(Locator.and(Locator.tag("mark")))
      yield* play.expect(marks("own")).toHaveText(at("80d").text)
      yield* play.expect(marks("attention")).toHaveText("a square")
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("a passage with nothing to press has no buttons", () =>
    Effect.gen(function* () {
      const play = yield* onWeb((h) => corpusWeb.Passage(h, { key: "p", source: "Meno", units }))
      yield* play.expect(Locator.tag("button")).toBeAbsent()
      yield* play.expect(Locator.text("82b")).toExist()
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("a note is typed and saved, and can't be saved empty", () =>
    Effect.gen(function* () {
      const [note] = passage.notes
      if (note === undefined) return
      const editing = (draft: string) =>
        onWeb((h) => corpusWeb.PassageNote(h, { ...note, state: PassageNoteState.Editing({ draft }) }))
      const play = yield* editing("He counts")
      yield* play.type(HtmlLocator.label("Your note on 82c"), "He counts it")
      yield* play.click(named("Save note"))
      expect(play.root.model()).toEqual(["He counts it", "save"])
      yield* (yield* editing("")).expect(named("Save note")).toHaveAttributes({ "aria-disabled": "true" })
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("the reader jumps on Return, and marks where it is", () =>
    Effect.gen(function* () {
      const play = yield* onWeb((h) =>
        corpusWeb.Reader(h, {
          key: "reader",
          layout: "full",
          state: ReaderState.AtReference({ ref: "82c" }),
          title: "Meno",
          text: { units, onPress: sent },
          hrefOf: (ref) => `/read/${ref}`,
          contents: { open: false, onToggle: () => sent("contents") },
          jump: { value: "82c", onUpdate: sent, onSubmit: sent("jump") }
        })
      )
      yield* play.expect(HtmlLocator.role("link", { name: "Page 82" })).toHaveAttributes({ "aria-current": "page" })
      yield* play.expect(named("Select 82c")).toHaveAttributes({ "aria-current": "location" })
      yield* play.expect(Locator.text("At 82c")).toExist()
      const field = HtmlLocator.label("Jump to a reference, e.g. 82b")
      yield* play.submit(field)
      expect(play.root.model()).toEqual(["jump"])
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("the browser announces that nothing matched", () =>
    Effect.gen(function* () {
      const play = yield* onWeb((h) =>
        corpusWeb.CourseBrowser(h, {
          key: "browser",
          state: "empty",
          query: "beekeeping",
          count: 0,
          courses: [],
          onQuery: sent,
          start: { label: "Start a course", onPress: sent("start") }
        })
      )
      yield* play.expect(Locator.attr("aria-live", "polite")).toHaveText("No public courses match beekeeping")
      yield* play.type(HtmlLocator.label("Find a course"), "bees")
      yield* play.click(named("Start a course"))
      expect(play.root.model()).toEqual(["bees", "start"])
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )
})

describe("on iOS", () => {
  it.effect("a passage is pressed anywhere in a unit while one is picked, and says what it holds", () =>
    Effect.gen(function* () {
      const play = yield* onPhone((h) => corpusNative.Passage(h, passage))
      yield* play.fire(called(`Select 80e. ${at("80e").text}`), "press", press)
      yield* play.fire(called("Highlight"), "press", press)
      expect(play.root.model()).toEqual(["80e", "highlight"])
      yield* play.expect(called("Your note on 82c: He agrees too fast.")).toExist()
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("only the reference is pressed while reading, so the text can be scrolled", () =>
    Effect.gen(function* () {
      const play = yield* onPhone((h) => corpusNative.Passage(h, { ...passage, state: PassageState.Reading() }))
      yield* play.fire(called("Select 82b"), "press", press)
      expect(play.root.model()).toEqual(["82b"])
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("a file is asked for with a button, since there's nowhere to drop one", () =>
    Effect.gen(function* () {
      const play = yield* onPhone((h) =>
        corpusNative.AddSource(h, {
          key: "add",
          state: AddSourceState.Idle(),
          input: "upload",
          value: "",
          onInput: sent,
          onUpdate: sent,
          onFind: sent("find"),
          onAdd: sent("add"),
          onAgain: sent("again"),
          onRetry: sent("retry"),
          onDone: sent("done"),
          onChooseFile: sent("choose")
        })
      )
      yield* play.fire(called("Choose a file"), "press", press)
      expect(play.root.model()).toEqual(["choose"])
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )

  it.effect("a report is picked, written and sent", () =>
    Effect.gen(function* () {
      const play = yield* onPhone((h) =>
        corpusNative.ReportCourse(h, {
          key: "report",
          open: true,
          course: "Meno",
          state: ReportCourseState.Idle(),
          reason: "spam",
          details: "",
          onReason: sent,
          onDetails: sent,
          onSend: sent("send"),
          onClose: sent("close")
        })
      )
      yield* play.fire(called("Tell us more, if it helps"), "input", { value: "It's an advert" })
      yield* play.fire(called("Send report"), "press", press)
      expect(play.root.model()).toEqual(["It's an advert", "send"])
    }).pipe(Effect.scoped, Effect.provide(TestLive))
  )
})

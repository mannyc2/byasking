import { describe, expect, it } from "@effect/vitest"
import { Result } from "effect"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import * as corpus from "../src/corpus.logic.ts"
import * as corpusNative from "../src/corpus.native.ts"
import * as corpusWeb from "../src/corpus.web.ts"
import * as native from "../src/native.ts"
import { button, itOnPhone, itOnWeb, named, onPhone, onWeb, send, touch } from "./support/hosts.ts"

const { PassageNoteState, PassageState, ReaderState, ShareCourseState, StartCourseState } = corpus

/** Jowett's Meno, cut short. */
const units: ReadonlyArray<corpus.RefUnit> = [
  { ref: "80d", text: "Meno: And how will you enquire, Socrates, into that which you do not know?" },
  {
    ref: "80e",
    text: "Socrates: You argue that a man cannot enquire either about that which he knows, or about that which he does not know; for if he knows, he has no need to enquire."
  },
  { ref: "82b", text: "Socrates: Tell me, boy, do you know that a figure like this is a square?\nBoy: I do." },
  { ref: "82c", text: "Socrates: A square may be of any size?\nBoy: Certainly." }
]
const at = (ref: string): corpus.RefUnit => units.find((unit) => unit.ref === ref) ?? { ref, text: "" }

describe("the corpus entry points", () => {
  it("name the same components on the web and on iOS, and none that the main ones have", () => {
    expect(Object.keys(corpusNative).sort()).toEqual(Object.keys(corpusWeb).sort())
    expect(Object.keys(corpusWeb)).toHaveLength(9)
    expect(Object.keys(corpusNative).filter((name) => name in native)).toEqual([])
  })
})

describe("references", () => {
  it("group into contents", () => {
    const titles = (from: ReadonlyArray<corpus.RefUnit>) =>
      corpus.sectionsOf(from).map(({ title, ...range }) => [title, corpus.rangeWords(range)])
    expect(titles(units)).toEqual([
      ["Page 80", "80d to 80e"],
      ["Page 82", "82b to 82c"]
    ])
    const one = { text: "x", heading: "One" }
    expect(
      titles([
        { ref: "1", text: "Before" },
        { ref: "1.1", ...one },
        { ref: "1.2", ...one }
      ])
    ).toEqual([
      ["Beginning", "1"],
      ["One", "1.1 to 1.2"]
    ])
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

describe("words in a unit", () => {
  /** The words a span covers, read back from the text. */
  const found = (words: string) => {
    const unit = at("82b")
    const span = corpus.spanIn(unit, words)
    return span && unit.text.slice(span.start, span.end)
  }

  it("are found where they stand, word for word", () => {
    expect(found("a figure like this is a square")).toBe("a figure like this is a square")
    expect(corpus.spanIn(at("82b"), "Boy: I do.")?.start).toBe(at("82b").text.indexOf("Boy"))
  })

  it("may differ in quotation marks, capitals, spacing and a closing comma", () => {
    expect(found("“tell me,  boy,”")).toBe("Tell me, boy")
  })

  it("may leave words out, but not change their order", () => {
    expect(found("Tell me, boy … is a square?")).toBe("Tell me, boy")
    expect(found("is a square … Tell me, boy")).toBeUndefined()
  })

  it("aren't found when they're altered, cut inside a word, or empty", () => {
    for (const words of ["a figure like this is a circle", "figure like this is a squ", "", " “…” ", "..."]) {
      expect(found(words)).toBeUndefined()
    }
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

  it("a source leaves out the facts it doesn't have", () => {
    expect(corpus.sourceFacts({ edition: "Your upload" })).toEqual([{ label: "Edition", value: "Your upload" }])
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

  it("CourseCard counts its skills and sources, and leaves out facts it doesn't have", () => {
    const card = { title: "Meno", description: "", skills: 12, sources: 2, visibility: "link", href: "/c" } as const
    expect(corpus.courseMeta({ ...card, owner: "Ada" }).map(({ words }) => words)).toEqual([
      "Ada",
      "12 skills",
      "2 sources",
      "Link only"
    ])
    expect(corpus.courseMeta(card)).toHaveLength(3)
  })

  it("CourseBrowser counts in words, and uses covers until there are more than a shelf holds", () => {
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
    expect([12, 13].map((n) => corpus.cardLayout({ courses: Array(n).fill(course) }))).toEqual(["tile", "row"])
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
      onUpdate: send,
      onSave: send("save"),
      onCancel: send("cancel"),
      menu: { open: true, onToggle: () => send("toggle"), onPick: send }
    }
  ],
  onPress: send,
  actions: [{ label: "Highlight", onPress: send("highlight") }]
}

describe("on the web", () => {
  itOnWeb("a passage is pressed by its references, and says what's picked and marked", function* () {
    const play = yield* onWeb((h) => corpusWeb.Passage(h, passage))
    yield* play.expect(button("Select 82b")).toHaveAttributes({ "aria-pressed": "true" })
    yield* play.expect(button("Select 80e")).toHaveAttributes({ "aria-pressed": "false" })
    yield* play.click(button("Select 80e"))
    yield* play.click(button("Highlight"))
    yield* play.click(HtmlLocator.role("menuitem", { name: "Remove" }))
    expect(play.root.model()).toEqual(expect.arrayContaining(["80e", "highlight", "remove"]))
    const marks = (state: string) => Locator.attr("data-state", state).pipe(Locator.and(Locator.tag("mark")))
    yield* play.expect(marks("own")).toHaveText(at("80d").text)
    yield* play.expect(marks("attention")).toHaveText("a square")
  })

  itOnWeb("a passage with nothing to press has no buttons", function* () {
    const play = yield* onWeb((h) => corpusWeb.Passage(h, { key: "p", source: "Meno", units }))
    yield* play.expect(Locator.tag("button")).toBeAbsent()
    yield* play.expect(Locator.text("82b")).toExist()
  })

  itOnWeb("a note is typed and saved, and can't be saved empty", function* () {
    const [note] = passage.notes
    if (note === undefined) return
    const editing = (draft: string) =>
      onWeb((h) => corpusWeb.PassageNote(h, { ...note, state: PassageNoteState.Editing({ draft }) }))
    const play = yield* editing("He counts")
    yield* play.type(HtmlLocator.label("Your note on 82c"), "He counts it")
    yield* play.click(button("Save note"))
    expect(play.root.model()).toEqual(["He counts it", "save"])
    yield* (yield* editing("")).expect(button("Save note")).toHaveAttributes({ "aria-disabled": "true" })
  })

  itOnWeb("the reader jumps on Return, and marks where it is", function* () {
    const play = yield* onWeb((h) =>
      corpusWeb.Reader(h, {
        key: "reader",
        layout: "full",
        state: ReaderState.AtReference({ ref: "82c" }),
        title: "Meno",
        text: { units, onPress: send },
        hrefOf: (ref) => `/read/${ref}`,
        contents: { open: false, onToggle: () => send("contents") },
        jump: { value: "82c", onUpdate: send, onSubmit: send("jump") }
      })
    )
    yield* play.expect(HtmlLocator.role("link", { name: "Page 82" })).toHaveAttributes({ "aria-current": "page" })
    yield* play.expect(button("Select 82c")).toHaveAttributes({ "aria-current": "location" })
    yield* play.expect(Locator.text("At 82c")).toExist()
    const field = HtmlLocator.label("Jump to a reference, e.g. 82b")
    yield* play.submit(field)
    expect(play.root.model()).toEqual(["jump"])
  })

  itOnWeb("the browser announces that nothing matched", function* () {
    const search = { key: "browser", query: "beekeeping", onQuery: send }
    const play = yield* onWeb((h) =>
      h.div.children(
        corpusWeb.CourseSearch(h, search),
        corpusWeb.CourseBrowser(h, {
          ...search,
          state: "empty",
          count: 0,
          courses: [],
          start: { label: "Start a course", onPress: send("start") }
        })
      )
    )
    yield* play.expect(Locator.attr("aria-live", "polite")).toHaveText("No public courses match beekeeping")
    yield* play.type(HtmlLocator.label("Find a course"), "bees")
    yield* play.click(button("Start a course"))
    expect(play.root.model()).toEqual(["bees", "start"])
  })
})

describe("on iOS", () => {
  itOnPhone("a passage is pressed anywhere in a unit while one is picked, and says what it holds", function* () {
    const play = yield* onPhone((h) => corpusNative.Passage(h, passage))
    yield* play.fire(named(`Select 80e. ${at("80e").text}`), "press", touch)
    yield* play.fire(named("Highlight"), "press", touch)
    expect(play.root.model()).toEqual(["80e", "highlight"])
    yield* play.expect(named("Your note on 82c: He agrees too fast.")).toExist()
  })

  itOnPhone("only the reference is pressed while reading, so the text can be scrolled", function* () {
    const play = yield* onPhone((h) => corpusNative.Passage(h, { ...passage, state: PassageState.Reading() }))
    yield* play.fire(named("Select 82b"), "press", touch)
    expect(play.root.model()).toEqual(["82b"])
  })
})

import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { Level, type Outcome } from "@tutor/domain"
import { DateTime } from "effect"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import * as logic from "../src/dashboard.logic.ts"
import * as dashboardNative from "../src/dashboard.native.ts"
import { mapDrawing, plainEdges } from "../src/skill-map/skill-map.layout.web.ts"
import * as dashboardWeb from "../src/dashboard.web.ts"
import * as sharedLogic from "../src/logic.ts"
import * as sharedNative from "../src/native.ts"
import * as sharedWeb from "../src/web.ts"
import { type Sent, button, itOnPhone, itOnWeb, named, onPhone, onWeb, send, touch } from "./support/hosts.ts"
import { now } from "./support/lesson.ts"
import { mapOptions, skill } from "./support/skills.ts"

const at = (hours: number) => DateTime.add(now, { hours })

describe("the dashboard's components", () => {
  it("have the same names on the web and on iOS", () => {
    expect(Object.keys(dashboardNative).sort()).toEqual(Object.keys(dashboardWeb).sort())
  })

  it("share no name with the components already there, so the barrels can merge", () => {
    const overlap = (mine: object, theirs: object) => Object.keys(mine).filter((name) => name in theirs)
    expect(overlap(logic, sharedLogic)).toEqual([])
    expect(overlap(dashboardWeb, sharedWeb)).toEqual([])
    expect(overlap(dashboardNative, sharedNative)).toEqual([])
  })
})

describe("Nav", () => {
  it("draws a count only when something waits, and keeps it short", () => {
    expect([logic.shownCount({ count: 0 }), logic.shownCount({}), logic.shownCount({ count: 4 })]).toEqual([
      undefined,
      undefined,
      4
    ])
    expect([logic.countText(7), logic.countText(140)]).toEqual(["7", "99+"])
  })

  it("says the count after the label, in words", () => {
    expect(logic.navItemName({ label: "Today", count: 140, counted: "due" })).toBe("Today, 140 due")
    expect(logic.navItemName({ label: "Courses" })).toBe("Courses")
  })
})

describe("AppShell", () => {
  const parts = (layout: logic.ShellLayout, state: logic.ShellState) => logic.shellParts({ layout, state })
  const signedIn: logic.ShellState = { _tag: "SignedIn" }

  it("puts the nav down the side on the web, and in a tab bar on a phone", () => {
    expect(parts("web", signedIn)).toMatchObject({ nav: true, orientation: "vertical", skip: true, status: true })
    expect(parts("phone", signedIn)).toMatchObject({ nav: true, orientation: "tabBar", skip: false })
  })

  it("hides everything in a session, and the nav when nobody is signed in", () => {
    expect(parts("session", signedIn)).toMatchObject({ nav: false, status: false, skip: false })
    const out = parts("web", { _tag: "SignedOut", signIn: { label: "Sign in", href: "/sign-in" } })
    expect(out).toMatchObject({ nav: false, skip: false, signIn: { label: "Sign in" } })
    expect(parts("web", { _tag: "Offline" })).toMatchObject({ nav: true, offline: true })
  })

  it("draws a signed-out visitor's frame until the server says who this is, with no link in yet", () => {
    const unknown = parts("web", { _tag: "Unknown" })
    expect(unknown).toMatchObject({ plain: true, nav: false, status: false, skip: false, signIn: undefined })
    expect(parts("web", { _tag: "SignedOut", signIn: { label: "Sign in", href: "/sign-in" } }).plain).toBe(true)
    expect(parts("web", signedIn).plain).toBe(false)
  })
})

describe("AccountMenu", () => {
  it("offers settings and signing out", () => {
    const menu = logic.accountMenu({
      key: "account",
      name: "Ada",
      email: "ada@example.com",
      open: false,
      onToggle: String,
      onPick: String
    })
    expect(menu.items.map(({ label }) => label)).toEqual(["Settings", "Sign out"])
    expect(menu.onPick("sign-out")).toBe("sign-out")
  })
})

describe("LiveStatus", () => {
  it("offers Try again only offline, and only once at a time", () => {
    expect(logic.liveRetry({ state: "live", onRetry: "retry" })).toBeUndefined()
    expect(logic.liveRetry({ state: "offline" })).toBeUndefined()
    expect(logic.liveRetry({ state: "offline", onRetry: "retry" })).toMatchObject({
      label: "Try again",
      onPress: "retry"
    })
    expect(logic.liveRetry({ state: "offline", onRetry: "retry", retrying: true })).toMatchObject({ disabled: true })
    expect(logic.liveWords("connecting")).toBe("Connecting")
  })
})

const filter = (key: string, value: string, count: number): logic.Filter<string> => ({
  key,
  label: key,
  value,
  all: "all",
  choices: Array.from({ length: count }, (_, i) => ({ value: i === 0 ? "all" : `${key}${i}`, label: `Choice ${i}` })),
  onPick: (picked) => `${key}=${picked}`
})

describe("FilterBar", () => {
  it("sets a few short choices side by side, and lists more of them or longer ones", () => {
    const long = { value: "meno", label: "Plato's Meno: Virtue, Enquiry and Recollection" }
    const controls = [filter("a", "all", 4), filter("a", "all", 5), { choices: [long] }].map(logic.filterControl)
    expect(controls).toEqual(["choice", "list", "list"])
  })

  it("offers Clear only while a filter is on, and counts them", () => {
    const none = [filter("course", "all", 3), filter("agent", "all", 6)]
    const one = [filter("course", "course1", 3), filter("agent", "all", 6)]
    expect(logic.clearFilters({ filters: none, onClear: "clear" })).toBeUndefined()
    expect(logic.clearFilters({ filters: one, onClear: "clear" })).toMatchObject({ label: "Clear filters" })
    expect([logic.filterSummary(none), logic.filterSummary(one), logic.filterCount(one)]).toEqual([
      "No filters on",
      "1 filter on",
      "1 on"
    ])
  })
})

describe("CourseHeader", () => {
  const header = (viewer: logic.CourseViewer) => ({ title: "Meno", viewer, onStart: "start", onEdit: "edit" }) as const

  it("has one primary at most, and only the owner can edit", () => {
    const primaries = (viewer: logic.CourseViewer) =>
      logic.courseActions(header(viewer)).filter(({ emphasis }) => emphasis === "primary").length
    expect(["owner", "learner", "visitor"].map((viewer) => primaries(viewer as logic.CourseViewer))).toEqual([1, 1, 1])
    expect(logic.courseActions(header("owner")).map(({ label }) => label)).toEqual(["Edit", "Start a session"])
    expect(logic.courseActions(header("visitor")).map(({ label }) => label)).toEqual(["Start this course"])
  })
})

describe("SkillMap", () => {
  it("dashes the learner's own and never fills it, so a due one of theirs marks its words", () => {
    expect(logic.skillSignal({ state: "due", own: true })).toEqual({ state: "own" })
    expect(logic.stateMark({ state: "due", own: true })).toEqual({ state: "attention" })
    expect(logic.skillSignal({ state: "due" })).toEqual({ state: "attention" })
    expect(logic.skillSignal({ state: "mastered" })).toEqual({ state: "agree" })
    expect(logic.skillSignal({ state: "locked" })).toBeUndefined()
  })

  it("says what each skill needs, and links only while looking", () => {
    const o = {
      skills: [skill("Recollection", "due"), skill("Virtue", "mastered"), skill("Knowledge", "locked")],
      edges: [
        { from: "Recollection", to: "Knowledge" },
        { from: "Virtue", to: "Knowledge" }
      ]
    }
    expect(logic.needsWords(o, "Knowledge")).toBe("Needs Recollection and Virtue")
    expect(logic.needsWords(o, "Virtue")).toBeUndefined()
    expect(logic.skillHref("view", skill("Virtue", "mastered"))).toBe("/skills/Virtue")
    expect(logic.skillHref("editing", skill("Virtue", "mastered"))).toBeUndefined()
    expect(logic.skillHref("view", skill("Knowledge", "locked"))).toBeUndefined()
  })

  it("offers each skill's menu only while editing", () => {
    const menu = { open: null, onToggle: () => "toggle", onPick: () => "pick" }
    const options = (mode: logic.SkillMapMode) => ({ key: "map", label: "", mode, now, skills: [], edges: [], menu })
    expect(logic.skillMenu(options("view"), skill("Virtue", "in_progress"))).toBeUndefined()
    expect(logic.skillMenu(options("editing"), skill("Virtue", "in_progress", true))).toMatchObject({ made: "learner" })
  })
})

describe("SkillMap, tracing a chain", () => {
  // a and x come before c by way of b; d builds on c; y stands apart.
  const edges = [
    { from: "a", to: "b" },
    { from: "b", to: "c" },
    { from: "x", to: "c" },
    { from: "c", to: "d" }
  ]
  const skills = ["a", "b", "c", "d", "x", "y"].map((key) => ({ ...skill(key.toUpperCase(), "in_progress"), key }))
  const traced = (
    key: string | null,
    over: Partial<logic.SkillMapOptions<Sent>> = {}
  ): logic.SkillMapOptions<Sent> => ({
    key: "map",
    label: "The chain",
    layout: "graph",
    now,
    skills,
    edges,
    trace: { skill: key, onTrace: (picked) => send(`trace ${picked}`) },
    ...over
  })

  it("follows the edges all the way up and all the way down", () => {
    const { downstream, upstream } = logic.chainOf(edges, "c")
    expect([...upstream].sort()).toEqual(["a", "b", "x"])
    expect([...downstream]).toEqual(["d"])
  })

  it("gives each skill its place in the chain, only on the graph while looking", () => {
    expect(Object.fromEntries(logic.traceRoles(traced("b")))).toEqual({
      a: "upstream",
      b: "active",
      c: "downstream",
      d: "downstream",
      x: "apart",
      y: "apart"
    })
    expect(logic.traceRoles(traced(null)).size).toBe(0)
    expect(logic.traceRoles(traced("b", { layout: "outline" })).size).toBe(0)
    expect(logic.traceRoles(traced("b", { mode: "editing" })).size).toBe(0)
    // A skill a filter took off the map traces nothing.
    expect(logic.traceRoles(traced("gone")).size).toBe(0)
  })

  it("says the chain in a sentence, naming a few and counting more", () => {
    expect(logic.traceWords(traced(null))).toBe("")
    expect(logic.traceWords(traced("b"))).toBe("B builds on A. It opens C and D.")
    expect(logic.traceWords(traced("y"))).toBe("Y stands on its own.")
    expect(logic.traceWords(traced("a"))).toBe("A opens B, C and D.")
    const fan = [...edges, { from: "y", to: "d" }]
    expect(logic.traceWords(traced("d", { edges: fan }))).toBe("D builds on 5 skills.")
  })

  itOnWeb("on the web, steps back what's apart from the traced skill and says its chain", function* () {
    const play = yield* onWeb((h) => dashboardWeb.SkillMap(h, traced("b")))
    const roleOf = (role: string) =>
      Locator.make(`a ${role} skill`, (root) =>
        Locator.elements(root).filter((node) => node.attrs?.["data-trace"] === role)
      )
    yield* play.expect(roleOf("active")).toHaveCount(1)
    yield* play.expect(roleOf("upstream")).toHaveCount(1)
    yield* play.expect(roleOf("downstream")).toHaveCount(2)
    yield* play.expect(roleOf("apart")).toHaveCount(2)
    yield* play.expect(Locator.text("B builds on A. It opens C and D.")).toExist()
  })
})

describe("LevelLadder", () => {
  it("runs top first, marks only where the learner is, and puts the checklist under the next rung", () => {
    const o = {
      skill: "Recollection",
      level: Level.make(2),
      target: Level.make(4),
      next: [{ words: "A check", met: false }]
    }
    const rungs = logic.ladderRungs(o)
    expect(rungs.map(({ name }) => name)).toEqual(["Level 5", "Level 4", "Level 3", "Level 2", "Level 1", "Level 0"])
    expect(rungs.map((rung) => logic.rungSignal(rung)?.state ?? null)).toEqual([
      null,
      null,
      null,
      "attention",
      null,
      null
    ])
    expect(rungs.map((rung) => logic.rungNote(rung) ?? null)).toEqual([
      null,
      "Your target",
      null,
      "You're here",
      null,
      null
    ])
    expect(rungs.map((rung) => logic.ladderMissing(o, rung)?.to ?? null)).toEqual([null, null, 3, null, null, null])
    expect(rungs.filter((rung) => logic.showsMeaning({ size: "compact" }, rung))).toHaveLength(1)
  })
})

describe("RaiseLevel", () => {
  const options = (state: logic.RaiseLevelState, level = 2) =>
    ({ skill: "Recollection", level: Level.make(level), state, onRequest: "ask", onReload: "reload" }) as const

  it("asks once, and has nothing to ask at the top", () => {
    expect(logic.raiseButton(options({ _tag: "Idle" }))).toMatchObject({ label: logic.RAISE_LABEL, onPress: "ask" })
    expect(logic.raiseButton(options({ _tag: "Requesting" }))).toMatchObject({ disabled: true })
    expect(logic.raiseButton(options({ _tag: "Idle" }, 5))).toBeUndefined()
    expect(logic.raiseButton(options({ _tag: "Stale" }))).toMatchObject({ onPress: "reload" })
  })

  it("says what happened", () => {
    const missing = { to: Level.make(3), requirements: [{ words: "A check on a later day", met: false }] }
    expect(logic.raiseAnnouncement(options({ _tag: "Refused", missing }))).toBe(
      "Not raised. One thing is missing for level 3."
    )
    expect(logic.raiseWords(options({ _tag: "Raised", to: Level.make(3) }))).toBe("Raised to level 3, uses it unaided.")
  })
})

describe("RetentionCurve", () => {
  const points = [
    { day: -2, recall: 1 },
    { day: 0, recall: 0.8 },
    { day: 6, recall: 0.62 },
    { day: 10, recall: 0.5 }
  ]
  const friday = DateTime.add(now, { days: 6 })
  const ready = { skill: "Recollection", now, state: { _tag: "Ready", points, next: friday } } as const

  it("reads the curve between its points", () => {
    expect([logic.recallAt(points, -1), logic.recallAt(points, 3), logic.recallAt(points, 40)]).toEqual([
      0.9, 0.71, 0.5
    ])
  })

  it("says what the curve means in plain words", () => {
    expect(logic.retentionSummary(ready)).toBe("You'll probably recall this today. The next review is Friday.")
    expect(logic.retentionSummary({ now, state: { _tag: "Empty" } })).toBe(logic.RETENTION_EMPTY)
    const overdue = { ...ready, state: { _tag: "Ready", points, next: at(-2) } } as const
    expect(logic.retentionSummary(overdue)).toBe("You'll probably recall this today. It's due for review now.")
    expect(logic.retentionNumbers(overdue)).toBe(
      "The chance of recall now is about 80 percent. The reviews keep it above 90 percent."
    )
  })

  it("draws the target, now and the next review in full, and only the line as a spark", () => {
    expect(logic.retentionPlot(ready)).toMatchObject({
      target: { at: 0.9, label: "90%" },
      now: { at: 0, label: "Now" },
      marks: [{ form: "dot" }, { x: 6, form: "ring" }],
      ticks: [{ label: "Friday" }]
    })
    const spark = logic.retentionPlot({ ...ready, size: "spark" })
    expect([spark?.target, spark?.now, spark?.ticks, spark?.height]).toEqual([undefined, undefined, undefined, 40])
    expect(logic.retentionPlot({ ...ready, state: { _tag: "Empty" } })).toBeUndefined()
  })
})

const check = (key: string, status: logic.CheckStatus, outcome: "correct" | "partial" | "wrong" = "wrong") =>
  ({ key, question: `Question ${key}`, outcome, by: "claude_code", at: at(-2), status }) as const

const controls = {
  key: "checks",
  now,
  menuOpen: null,
  detailsOpen: null,
  onMenu: (key: string, open: boolean) => `menu ${key} ${open}`,
  onPick: (key: string, action: logic.CheckAction) => `${action} ${key}`,
  onDetails: (key: string, open: boolean) => `details ${key} ${open}`
}

describe("a check whose grade the learner changed", () => {
  const check = (key: string, outcome: logic.EvidenceCheck["outcome"], voided = false): logic.EvidenceCheck => ({
    key,
    question: "A review question",
    outcome,
    by: "other",
    at: at(-2),
    status: voided ? { _tag: "Voided", reason: "Removed" } : { _tag: "Recorded" }
  })
  const own = { to: "wrong", at: DateTime.toUtc(at(0)) } as const
  const shown = (checks: ReadonlyArray<logic.EvidenceCheck>, regraded: logic.Regraded) =>
    logic.withRegraded(checks, regraded).map(({ key, outcome, status }) => [key, outcome, status._tag])

  it("keeps its one row, with the agent's grade beside the learner's, though the server records it again", () => {
    const changed = logic.regrade({}, "first", "second", own)
    expect(logic.currentId(changed, "first")).toBe("second")
    expect(logic.currentId(changed, "other")).toBe("other")
    // Before the record is read again, and after.
    expect(shown([check("first", "correct")], changed)).toEqual([["first", "correct", "Corrected"]])
    const after = [check("second", "wrong"), check("first", "correct", true), check("other", "partial")]
    expect(shown(after, changed)).toEqual([
      ["first", "correct", "Corrected"],
      ["other", "partial", "Recorded"]
    ])
  })

  it("goes back to the agent's grade on Undo, and shows as removed once the newest record is", () => {
    const undone = logic.regrade(logic.regrade({}, "first", "second", own), "first", "third", null)
    expect(logic.currentId(undone, "first")).toBe("third")
    const record = [check("second", "wrong", true), check("first", "correct", true)]
    expect(shown([check("third", "correct"), ...record], undone)).toEqual([["first", "correct", "Recorded"]])
    expect(shown([check("third", "correct", true), ...record], undone)).toEqual([["first", "correct", "Voided"]])
  })

  it("keeps its id when the learner's grade is the one it had", () => {
    const same = logic.regrade({}, "first", "first", { ...own, to: "correct" })
    expect(logic.currentId(same, "first")).toBe("first")
    expect(shown([check("first", "correct")], same)).toEqual([["first", "correct", "Corrected"]])
  })
})

describe("EvidenceList", () => {
  it("draws the grade that counts in its signal's form, the learner's own dashed beside the agent's", () => {
    expect(logic.checkLook(check("a", { _tag: "Recorded" }, "correct")).grade.signal).toEqual({ state: "agree" })
    expect(logic.checkLook(check("a", { _tag: "Recorded" }, "partial")).grade.signal).toBeUndefined()
    const corrected = logic.checkLook(check("a", { _tag: "Corrected", to: "correct", at: at(-1) }))
    expect(corrected).toMatchObject({
      grade: { words: "Correct", signal: { state: "own" } },
      original: "Claude Code said wrong"
    })
    expect(logic.checkLook(check("a", { _tag: "Voided", reason: "Asked twice" }))).toMatchObject({
      grade: { words: "Removed" },
      voided: "Asked twice",
      menu: false
    })
  })

  it("changes or removes a grade from its menu, and only asks first when it can't be undone", () => {
    const menu = logic.checkMenu(controls, check("a", { _tag: "Recorded" }))
    expect(menu.items.map(({ label }) => label)).toEqual(["Change this grade", "Remove this grade"])
    expect(menu.onPick("remove")).toBe("remove a")
    const dialog = logic.voidDialog(controls, { check: "a", working: true, onConfirm: "yes", onClose: "no" })
    expect(dialog).toMatchObject({ recovery: "You can't undo this.", working: "Removing", onConfirm: "yes" })
  })
})

describe("Misconceptions", () => {
  it("strikes an open idea through, and underlines a cleared one's status", () => {
    expect(logic.misconceptionSignal("open")).toEqual({ text: { state: "conflict" } })
    expect(logic.misconceptionSignal("resolved")).toEqual({ status: { state: "agree" } })
    const items = (...statuses: ReadonlyArray<"open" | "resolved">) => statuses.map((status) => ({ status }))
    expect(logic.misconceptionsSummary(items("open", "open", "resolved"))).toBe("2 still come up, and 1 is cleared up.")
    expect(logic.misconceptionsSummary(items("resolved"))).toBe("1 is cleared up.")
  })
})

describe("CorrectGrade", () => {
  const original = { outcome: "wrong", by: "claude_code", at: at(-2) } as const
  const draft = (outcome: "correct" | "wrong" | null) => ({ outcome, reason: "" })
  const canSave = (state: logic.CorrectGradeState) => logic.canSaveGrade({ original, state })

  it("saves only a new grade, once", () => {
    expect(canSave({ _tag: "Editing", draft: draft(null) })).toBe(false)
    expect(canSave({ _tag: "Editing", draft: draft("wrong") })).toBe(false)
    expect(canSave({ _tag: "Editing", draft: draft("correct") })).toBe(true)
    expect(canSave({ _tag: "Failed", draft: draft("correct"), error: "Couldn't save" })).toBe(true)
    expect(canSave({ _tag: "Saving", draft: draft("correct") })).toBe(false)
  })

  it("holds still while saving, and says what changed", () => {
    const options = (state: logic.CorrectGradeState) => ({
      key: "grade",
      now,
      original,
      state,
      onEdit: "edit",
      onPick: String,
      onReason: String,
      onSave: "save",
      onCancel: "cancel",
      onUndo: "undo"
    })
    const saving = logic.gradeForm(options({ _tag: "Saving", draft: draft("correct") }), draft("correct"))
    expect([saving.save.label, saving.save.disabled, saving.cancel.disabled, saving.reason.disabled]).toEqual([
      "Saving",
      true,
      true,
      true
    ])
    expect(logic.gradeAnnouncement({ original, state: { _tag: "Corrected", to: "correct", at: now } })).toBe(
      "Changed to correct. Your level is worked out again."
    )
    expect(logic.gradeAnnouncement({ original, state: { _tag: "Undone" } })).toBe("Back to the tutor's grade, wrong.")
  })
})

describe("HistoryList", () => {
  const session = (key: string, hours: number): logic.HistorySession => ({
    key,
    course: "Meno",
    agent: "cursor",
    at: at(hours),
    minutes: 25,
    skills: []
  })

  it("groups by the learner's day, newest first", () => {
    const days = logic.historyDays([session("old", -30), session("first", -3), session("new", -1)], now)
    expect(days.map(({ days, sessions }) => [days, sessions.map(({ key }) => key)])).toEqual([
      [0, ["new", "first"]],
      [-1, ["old"]]
    ])
  })

  it("says how a skill went, with a count only when there's more than one answer", () => {
    const words = (outcomes: ReadonlyArray<Outcome>, removed = 0) =>
      logic.skillGrades({ outcomes, removed }).map((grade) => grade.words)
    expect(words(["partial"])).toEqual(["Partly right"])
    expect(words(["wrong", "correct", "correct"])).toEqual(["2 correct", "1 wrong"])
    expect(words(["correct"], 1)).toEqual(["1 correct", "1 removed"])
    expect(words([], 1)).toEqual(["Removed"])
  })

  it("says a session in a line, and offers to clear filters that hide everything", () => {
    expect(logic.sessionWords({ agent: "cursor", minutes: 25 })).toBe("Cursor taught for 25 minutes")
    expect(logic.historyEmpty({ state: { _tag: "Empty", filtered: true }, onClearFilters: "clear" })).toMatchObject({
      action: { label: "Clear filters", onPress: "clear" }
    })
    expect(logic.historyEmpty({ state: { _tag: "Empty", filtered: false } }).action).toBeUndefined()
  })
})

// ---- drawn: on a simulated page and a simulated iPhone, keeping what each sends ----

/** The system's own segments, which are one control. */
const segments = Locator.make("segments", (root) =>
  Locator.elements(root).filter((node) => node.props?.["segments"] !== undefined)
)
/** What screen readers hear as it changes. */
const live = Locator.make("live region", (root) =>
  Locator.elements(root).filter((node) => node.attrs?.["aria-live"] !== undefined)
)
/** Disabled buttons stay focusable, so they say so rather than drop out. */
const disabled = { "aria-disabled": "true" }

describe("SkillMap, drawn", () => {
  itOnWeb("links each skill but a locked one, and marks the learner's own", function* () {
    const play = yield* onWeb((h) => dashboardWeb.SkillMap(h, { ...map("view"), layout: "graph" }))
    yield* play.expect(HtmlLocator.role("link", { name: "Virtue" })).toHaveAttributes({ href: "/skills/Virtue" })
    yield* play.expect(HtmlLocator.role("link", { name: "Knowledge" })).toBeAbsent()
    const own = Locator.make("the learner's own skill", (root) =>
      Locator.elements(root).filter((node) => node.attrs?.["data-state"] === "own")
    )
    yield* play.expect(own).toExist()
    // The lines show it, so only screen readers hear it.
    yield* play.expect(Locator.text("Needs Virtue")).toExist()
  })

  it("gives every skill a card of its own size, and a line for every edge", () => {
    const skills = ["Recollection", "Virtue", "Take up a question before its terms are defined, as Socrates does next"]
    const cards = skills.map((name) => ({ key: name, name, badge: false }))
    const [first = "", second = "", last = ""] = skills
    const drawing = mapDrawing(cards, [
      { from: first, to: last },
      { from: second, to: last }
    ])
    expect(cards.map(({ key }) => drawing?.places.get(key)?.height)).toEqual([64, 64, 83])
    expect(drawing?.places.get(last)?.y).toBeGreaterThan(64 + (drawing?.places.get(first)?.y ?? 0))
    expect(drawing?.lines).toHaveLength(2)
    expect(drawing?.lines[0]?.line).toMatch(/^M[\d. ]+C[\d. ]+/)
  })

  it("leaves out a line that the ones between already say, so a chain stands straight", () => {
    const edge = (path: string) => ({ from: path.charAt(0), to: path.charAt(1) })
    const chain = ["ab", "bc", "cd"].map(edge)
    expect(plainEdges([...chain, edge("ad"), edge("bd")])).toEqual(chain)
    // Two ways round are both there to see, and so is a pair that needs each other.
    const both = ["ab", "ac", "bd", "cd"].map(edge)
    expect(plainEdges(both)).toEqual(both)
    expect(plainEdges(["ab", "ba"].map(edge))).toHaveLength(2)
  })

  it("draws a map that spreads out with narrower, taller cards, so more of it is in view", () => {
    const names = ["Read the definitions and common notions", "Construct a triangle", "Prove two sides equal", "Bisect"]
    const cards = names.map((name) => ({ key: name, name, badge: false }))
    const [root = "", ...rest] = names
    const wide = mapDrawing(
      cards,
      rest.map((to) => ({ from: root, to }))
    )
    expect(wide?.places.get(root)).toMatchObject({ width: 208, height: 83 })
    expect(wide?.width).toBeLessThan(3 * 208 + 120)
    const chain = mapDrawing(
      cards,
      rest.map((to, i) => ({ from: names[i] ?? "", to }))
    )
    expect(chain?.places.get(root)?.width).toBe(288)
  })

  itOnWeb("picks out one state's skills from the key, and all of them again", function* () {
    const focus = (on: logic.SkillGroup | null) => ({
      on,
      onFocus: (next: logic.SkillGroup | null) => send(`${next}`)
    })
    const play = yield* onWeb((h) => dashboardWeb.SkillMap(h, { ...map("view"), focus: focus(null) }))
    yield* play.click(button("1 learned"))
    expect(play.root.model()).toEqual(["learned"])
    const picked = yield* onWeb((h) => dashboardWeb.SkillMap(h, { ...map("view"), focus: focus("learned") }))
    yield* picked.expect(HtmlLocator.role("link", { name: "Virtue" })).toExist()
    yield* picked.expect(HtmlLocator.role("link", { name: "Recollection" })).toBeAbsent()
    yield* picked.click(button("1 learned"))
    expect(picked.root.model()).toEqual(["null"])
  })

  itOnWeb("opens a skill's editor from its card", function* () {
    const editor = { ...map("editing"), layout: "graph", onEdit: (key: string) => send(`edit ${key}`) } as const
    const play = yield* onWeb((h) => dashboardWeb.SkillMap(h, editor))
    // Whoever makes a course sees its order, not how far they've come in it.
    yield* play.expect(HtmlLocator.role("img", { name: /^Virtue/ })).toBeAbsent()
    yield* play.expect(Locator.text("2", { exact: true })).toExist()
    yield* play.click(button("Edit Virtue"))
    expect(play.root.model()).toEqual(["edit Virtue"])
    const rows = yield* onWeb((h) => dashboardWeb.SkillMap(h, { ...editor, layout: "outline" }))
    yield* rows.click(button("Edit Knowledge"))
    expect(rows.root.model()).toEqual(["edit Knowledge"])
  })

  itOnWeb("says what a proposal's dashes mean, and lets nothing be pressed until it's decided", function* () {
    const { menu: _, ...plain } = map("editing")
    const proposal = { ...plain, layout: "graph", proposed: true } as const
    const play = yield* onWeb((h) => dashboardWeb.SkillMap(h, proposal))
    yield* play.expect(Locator.text("Dashed skills are new or changed.", { exact: false })).toExist()
    yield* play.expect(Locator.text("Proposed, not saved yet", { exact: false })).toExist()
    yield* play.expect(button(/./)).toBeAbsent()
  })

  itOnWeb("says what each needs in rows, and opens a skill's menu while editing", function* () {
    const play = yield* onWeb((h) => dashboardWeb.SkillMap(h, map("editing")))
    yield* play.expect(Locator.text("Needs Virtue")).toExist()
    yield* play.expect(HtmlLocator.role("link", { name: "Virtue" })).toBeAbsent()
    yield* play.click(button("Actions for Virtue"))
    expect(play.root.model()).toEqual(["menu Virtue true"])
  })

  itOnPhone("on iOS, reads the state and the learner's own in one go, and opens a menu", function* () {
    const play = yield* onPhone((h) => dashboardNative.SkillMap(h, map("editing")))
    yield* play.expect(named("Due for review, Added or changed by you")).toExist()
    yield* play.fire(named("Actions for Recollection"), "press", touch)
    expect(play.root.model()).toEqual(["menu Recollection true"])
  })
})

const map = (mode: logic.SkillMapMode) =>
  mapOptions({
    layout: "outline",
    mode,
    menu: {
      open: null,
      onToggle: (key, open) => send(`menu ${key} ${open}`),
      onPick: (key, action) => send(`${action} ${key}`)
    }
  })

const raise = (state: logic.RaiseLevelState): logic.RaiseLevelOptions<Sent> => ({
  skill: "Recollection",
  level: Level.make(2),
  state,
  onRequest: send("raise"),
  onReload: send("reload")
})
const missing = { to: Level.make(3), requirements: [{ words: "A check on a later day", met: false }] }

describe("RaiseLevel, drawn", () => {
  itOnWeb("asks, and shows what's missing when the tutor says no", function* () {
    const idle = yield* onWeb((h) => dashboardWeb.RaiseLevel(h, raise({ _tag: "Idle" })))
    yield* idle.click(button(logic.RAISE_LABEL))
    expect(idle.root.model()).toEqual(["raise"])
    const refused = yield* onWeb((h) => dashboardWeb.RaiseLevel(h, raise({ _tag: "Refused", missing })))
    yield* refused.expect(Locator.text("A check on a later day")).toExist()
    yield* refused.expect(live).toHaveText("Not raised. One thing is missing for level 3.")
    const asking = yield* onWeb((h) => dashboardWeb.RaiseLevel(h, raise({ _tag: "Requesting" })))
    yield* asking.expect(button("Asking the tutor")).toHaveAttributes(disabled)
  })

  itOnPhone("on iOS, asks and has VoiceOver say the answer", function* () {
    const device = yield* TestDevice.TestDevice
    const idle = yield* onPhone((h) => dashboardNative.RaiseLevel(h, raise({ _tag: "Idle" })))
    yield* idle.fire(named(logic.RAISE_LABEL), "press", touch)
    expect(idle.root.model()).toEqual(["raise"])
    yield* onPhone((h) => dashboardNative.RaiseLevel(h, raise({ _tag: "Raised", to: Level.make(3) })))
    expect(device.log()).toContainEqual({ _tag: "Announce", announcement: "Raised to level 3, uses it unaided." })
  })
})

const grade = (state: logic.CorrectGradeState): logic.CorrectGradeOptions<Sent> => ({
  key: "grade",
  now,
  original: { outcome: "wrong", by: "claude_code", at: at(-2) },
  state,
  onEdit: send("edit"),
  onPick: (outcome) => send(`pick ${outcome}`),
  onReason: (reason) => send(`reason ${reason}`),
  onSave: send("save"),
  onCancel: send("cancel"),
  onUndo: send("undo")
})
const editing = (outcome: "correct" | null): logic.CorrectGradeState => ({
  _tag: "Editing",
  draft: { outcome, reason: "" }
})

describe("CorrectGrade, drawn", () => {
  itOnWeb("opens, picks a grade and saves only a new one", function* () {
    const idle = yield* onWeb((h) => dashboardWeb.CorrectGrade(h, grade({ _tag: "Idle" })))
    yield* idle.expect(Locator.text("Claude Code graded this wrong.")).toExist()
    yield* idle.click(button("Change this grade"))
    const blank = yield* onWeb((h) => dashboardWeb.CorrectGrade(h, grade(editing(null))))
    yield* blank.expect(button("Save the change")).toHaveAttributes(disabled)
    yield* blank.click(HtmlLocator.role("radio", { name: /^Correct/ }))
    const picked = yield* onWeb((h) => dashboardWeb.CorrectGrade(h, grade(editing("correct"))))
    yield* picked.click(button("Save the change"))
    expect([idle.root.model(), blank.root.model(), picked.root.model()]).toEqual([["edit"], ["pick correct"], ["save"]])
  })

  itOnWeb("shows the learner's grade beside the agent's, with Undo", function* () {
    const play = yield* onWeb((h) => dashboardWeb.CorrectGrade(h, grade({ _tag: "Corrected", to: "correct", at: now })))
    yield* play.expect(Locator.text("Claude Code said wrong")).toExist()
    yield* play.expect(live).toHaveText("Changed to correct. Your level is worked out again.")
    yield* play.click(button("Undo"))
    expect(play.root.model()).toEqual(["undo"])
  })

  itOnPhone("on iOS, picks a grade and undoes the change", function* () {
    const blank = yield* onPhone((h) => dashboardNative.CorrectGrade(h, grade(editing(null))))
    yield* blank.fire(segments, "change", { index: 0 })
    const done = yield* onPhone((h) =>
      dashboardNative.CorrectGrade(h, grade({ _tag: "Corrected", to: "correct", at: now }))
    )
    yield* done.fire(named("Undo"), "press", touch)
    expect([blank.root.model(), done.root.model()]).toEqual([["pick correct"], ["undo"]])
  })
})

const bar = (course: string, layout: "row" | "sheet" = "row"): logic.FilterBarOptions<Sent> => ({
  key: "history",
  label: "Filter your history",
  layout,
  filters: [
    { ...filter("course", course, 3), onPick: (value) => send(`course ${value}`) },
    { ...filter("agent", "all", 6), onPick: (value) => send(`agent ${value}`) }
  ],
  onClear: send("clear"),
  sheet: { open: false, onToggle: (open) => send(`sheet ${open}`) }
})

describe("FilterBar, drawn", () => {
  itOnWeb("offers Clear only while a filter is on, and picks from either field", function* () {
    const none = yield* onWeb((h) => dashboardWeb.FilterBar(h, bar("all")))
    yield* none.expect(button("Clear filters")).toBeAbsent()
    yield* none.expect(HtmlLocator.role("group", { name: "Filter your history" })).toExist()
    yield* none.fire(HtmlLocator.role("combobox", { name: "course" }), "change", { value: "course1" })
    const one = yield* onWeb((h) => dashboardWeb.FilterBar(h, bar("course1")))
    yield* one.click(button("Clear filters"))
    expect([none.root.model(), one.root.model()]).toEqual([["course course1"], ["clear"]])
  })

  itOnPhone("on iOS, puts them behind one button on a phone, with how many are on beside it", function* () {
    const play = yield* onPhone((h) => dashboardNative.FilterBar(h, bar("course1", "sheet")))
    yield* play.expect(Locator.text("1 on")).toExist()
    yield* play.fire(named("Filters"), "press", touch)
    expect(play.root.model()).toEqual(["sheet true"])
  })

  itOnPhone("on iOS, lists a long filter's choices and clears", function* () {
    const play = yield* onPhone((h) => dashboardNative.FilterBar(h, bar("course1")))
    yield* play.fire(named("Choice 4"), "press", touch)
    yield* play.fire(named("Clear filters"), "press", touch)
    expect(play.root.model()).toEqual(["agent agent4", "clear"])
  })
})

const shell = (layout: logic.ShellLayout, state: logic.ShellState): logic.AppShellOptions<Sent> => ({
  layout,
  state,
  nav: {
    label: "Main",
    items: [
      { key: "today", label: "Today", icon: "check", current: true, count: 4, counted: "due", onPress: send("today") },
      { key: "history", label: "History", icon: "replay", onPress: send("history") }
    ]
  }
})
describe("AppShell, drawn", () => {
  itOnWeb("on the web, skips to the page, and marks where the learner is", function* () {
    const play = yield* onWeb((h) =>
      dashboardWeb.AppShell(h, shell("web", { _tag: "SignedIn" }), { main: h.p.children("The page") })
    )
    yield* play.expect(HtmlLocator.role("link", { name: "Skip to the page" })).toHaveAttributes({ href: "#main" })
    yield* play.expect(HtmlLocator.role("main")).toHaveAttributes({ id: "main" })
    yield* play.expect(HtmlLocator.role("navigation", { name: "Main" })).toExist()
    yield* play.expect(button(/^Today/)).toHaveAttributes({ "aria-current": "page" })
    yield* play.click(button(/^History/))
    expect(play.root.model()).toEqual(["history"])
  })

  itOnWeb("has no nav for someone signed out, and says when the page is offline", function* () {
    const out = yield* onWeb((h) =>
      dashboardWeb.AppShell(h, shell("web", { _tag: "SignedOut", signIn: { label: "Sign in", href: "/sign-in" } }), {
        main: h.p.children("The page")
      })
    )
    yield* out.expect(HtmlLocator.role("navigation")).toBeAbsent()
    yield* out.expect(HtmlLocator.role("link", { name: "Sign in" })).toHaveAttributes({ href: "/sign-in" })
    const offline = yield* onWeb((h) =>
      dashboardWeb.AppShell(h, shell("phone", { _tag: "Offline" }), { main: h.p.children("The page") })
    )
    yield* offline.expect(Locator.text("You're offline.")).toExist()
    yield* offline.expect(HtmlLocator.role("link", { name: "Skip to the page" })).toBeAbsent()
  })

  itOnPhone("on iOS, has a tab bar that says each count", function* () {
    const play = yield* onPhone((h) =>
      dashboardNative.AppShell(h, shell("phone", { _tag: "Offline" }), { main: h.text.children("The page") })
    )
    yield* play.expect(Locator.text("You're offline.")).toExist()
    yield* play.fire(named("Today, 4 due"), "press", touch)
    expect(play.root.model()).toEqual(["today"])
  })
})

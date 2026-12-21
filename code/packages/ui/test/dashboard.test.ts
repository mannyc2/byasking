import { Native } from "@effect/ui-native"
import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { Level } from "@tutor/domain"
import { DateTime, Effect, Layer, Schema } from "effect"
import { Route, Router, UiSchema, type View } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, Play, TestHost } from "effect/ui/testing"
import * as logic from "../src/dashboard.logic.ts"
import * as dashboardNative from "../src/dashboard.native.ts"
import * as dashboardWeb from "../src/dashboard.web.ts"
import * as sharedLogic from "../src/logic.ts"
import * as sharedNative from "../src/native.ts"
import * as sharedWeb from "../src/web.ts"

const now = DateTime.makeZonedUnsafe("2026-12-19T10:20:00Z", { timeZone: "Europe/Athens" })
const at = (hours: number) => DateTime.add(now, { hours })
const send = (what: string) => what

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
})

describe("AccountMenu", () => {
  it("offers settings and signing out", () => {
    const menu = logic.accountMenu({
      key: "account",
      name: "Ada",
      email: "ada@example.com",
      open: false,
      onToggle: String,
      onPick: send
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
  it("sets a few choices side by side and puts more in a menu", () => {
    expect([logic.filterControl(filter("a", "all", 4)), logic.filterControl(filter("a", "all", 5))]).toEqual([
      "choice",
      "select"
    ])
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
  const header = (viewer: logic.CourseViewer) =>
    ({ title: "Meno", viewer, owner: "Ada", visibility: "link", version: 3, onStart: "start", onEdit: "edit" }) as const

  it("has one primary at most, and only the owner can edit", () => {
    const primaries = (viewer: logic.CourseViewer) =>
      logic.courseActions(header(viewer)).filter(({ emphasis }) => emphasis === "primary").length
    expect(["owner", "learner", "visitor"].map((viewer) => primaries(viewer as logic.CourseViewer))).toEqual([1, 1, 1])
    expect(logic.courseActions(header("owner")).map(({ label }) => label)).toEqual(["Edit the map", "Start a session"])
    expect(logic.courseActions(header("visitor")).map(({ label }) => label)).toEqual(["Start this course"])
  })

  it("tells the owner they made it", () => {
    expect(logic.courseFacts(header("owner")).map(({ value }) => value)).toEqual(["You", "Anyone with the link", "3"])
    expect(logic.courseFacts(header("learner"))[0]?.value).toBe("Ada")
  })
})

const skill = (key: string, state: logic.SkillState, own = false): logic.MapSkill => ({
  key,
  name: key,
  href: `/skills/${key}`,
  state,
  level: Level.make(2),
  due: null,
  own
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
    trace: { skill: key, onTrace: (picked) => said(`trace ${picked}`) },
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
    expect(logic.traceWords(traced(null))).toBe(logic.TRACE_HINT)
    expect(logic.traceWords(traced("b"))).toBe("B builds on A. It opens C and D.")
    expect(logic.traceWords(traced("y"))).toBe("Y stands on its own.")
    expect(logic.traceWords(traced("a"))).toBe("A opens B, C and D.")
    const fan = [...edges, { from: "y", to: "d" }]
    expect(logic.traceWords(traced("d", { edges: fan }))).toBe("D builds on 5 skills.")
  })

  it.effect("on the web, steps back what's apart from the traced skill and says its chain", () =>
    Effect.gen(function* () {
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
    }).pipe(Effect.scoped, inBrowser)
  )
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
  const session = (key: string, hours: number): logic.HistoryEntry => ({
    _tag: "Session",
    session: { key, course: "Meno", agent: "cursor", at: at(hours), minutes: 25, skills: 1, replay: `/s/${key}` }
  })

  it("groups by the learner's day, newest first", () => {
    const entries = [
      session("old", -30),
      session("new", -1),
      { _tag: "Check", check: check("c", { _tag: "Recorded" }) } as const
    ]
    const days = logic.historyDays(entries, now)
    expect(days.map(({ days }) => days)).toEqual([0, -1])
    expect(days[0]?.entries.map((entry) => (entry._tag === "Check" ? entry.check.key : entry.session.key))).toEqual([
      "new",
      "c"
    ])
  })

  it("says a session in a line, and offers to clear filters that hide everything", () => {
    expect(logic.sessionWords({ agent: "cursor", minutes: 25, skills: 1 })).toBe("Cursor taught 1 skill in 25 minutes")
    expect(logic.historyEmpty({ state: { _tag: "Empty", filtered: true }, onClearFilters: "clear" })).toMatchObject({
      action: { label: "Clear filters", onPress: "clear" }
    })
    expect(logic.historyEmpty({ state: { _tag: "Empty", filtered: false } }).action).toBeUndefined()
  })
})

// ---- drawn: on a simulated page and a simulated iPhone, keeping what each sends ----

const Sent = UiSchema.TaggedEnum({ Sent: { what: Schema.String } })
type Sent = typeof Sent.Type
const said = (what: string): Sent => Sent.Sent({ what })
const shown = { name: "Shown", model: Schema.Array(Schema.String), message: Sent } as const

const onWeb = (view: (h: Html.H<Sent>) => View.Content<Sent, never>) =>
  HtmlPlay.make(
    Html.component(shown).make({
      init: () => [],
      update: ($, message) => [...$.model, message.what],
      view: (h) => h.div.children(view(h))
    }),
    {}
  )

const onIos = (view: (h: Native.H<Sent>) => Native.NoTextInput<Sent, Router.Router>) =>
  Play.make(
    Native.component(shown).make({
      init: () => [],
      update: ($, message) => [...$.model, message.what],
      view: (h) => h.view.children(view(h))
    }),
    {}
  )

const inBrowser = Effect.provide(TestHost.layer())
const Anywhere = Route.union({ Any: Route.make("/*") })
const onPhone = Effect.provide(
  Router.memory({ routes: Anywhere, url: "/" }).pipe(
    Layer.provideMerge(Layer.merge(TestHost.layer(), TestDevice.layer("ios")))
  )
)

const button = (name: string | RegExp) => HtmlLocator.role("button", { name })
/** The iOS view VoiceOver calls `name`. */
const named = (name: string) =>
  Locator.make(`view named ${JSON.stringify(name)}`, (root) =>
    Locator.elements(root).filter((node) => node.props?.["accessibilityLabel"] === name)
  )
const press = { x: 0, y: 0 }
/** What screen readers hear as it changes. */
const live = Locator.make("live region", (root) =>
  Locator.elements(root).filter((node) => node.attrs?.["aria-live"] !== undefined)
)
/** Disabled buttons stay focusable, so they say so rather than drop out. */
const disabled = { "aria-disabled": "true" }

const map = (mode: logic.SkillMapMode): logic.SkillMapOptions<Sent> => ({
  key: "map",
  label: "The skills of Meno",
  layout: "outline",
  mode,
  now,
  skills: [skill("Recollection", "due", true), skill("Virtue", "mastered"), skill("Knowledge", "locked")],
  edges: [{ from: "Virtue", to: "Knowledge" }],
  menu: {
    open: null,
    onToggle: (key, open) => said(`menu ${key} ${open}`),
    onPick: (key, action) => said(`${action} ${key}`)
  }
})

describe("SkillMap, drawn", () => {
  it.effect("links each skill but a locked one, and marks the learner's own", () =>
    Effect.gen(function* () {
      const play = yield* onWeb((h) => dashboardWeb.SkillMap(h, { ...map("view"), layout: "graph" }))
      yield* play.expect(HtmlLocator.role("link", { name: "Virtue" })).toHaveAttributes({ href: "/skills/Virtue" })
      yield* play.expect(HtmlLocator.role("link", { name: "Knowledge" })).toBeAbsent()
      const own = Locator.make("the learner's own skill", (root) =>
        Locator.elements(root).filter((node) => node.attrs?.["data-state"] === "own")
      )
      yield* play.expect(own).toExist()
      yield* play.expect(Locator.text("Needs Virtue")).toBeAbsent()
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("says what each needs in rows, and opens a skill's menu while editing", () =>
    Effect.gen(function* () {
      const play = yield* onWeb((h) => dashboardWeb.SkillMap(h, map("editing")))
      yield* play.expect(Locator.text("Needs Virtue")).toExist()
      yield* play.expect(HtmlLocator.role("link", { name: "Virtue" })).toBeAbsent()
      yield* play.click(button("Actions for Virtue"))
      expect(play.root.model()).toEqual(["menu Virtue true"])
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("on iOS, reads the state and the learner's own in one go, and opens a menu", () =>
    Effect.gen(function* () {
      const play = yield* onIos((h) => dashboardNative.SkillMap(h, map("editing")))
      yield* play.expect(named("Due for review, Added or changed by you")).toExist()
      yield* play.fire(named("Actions for Recollection"), "press", press)
      expect(play.root.model()).toEqual(["menu Recollection true"])
    }).pipe(Effect.scoped, onPhone)
  )
})

const raise = (state: logic.RaiseLevelState): logic.RaiseLevelOptions<Sent> => ({
  skill: "Recollection",
  level: Level.make(2),
  state,
  onRequest: said("raise"),
  onReload: said("reload")
})
const missing = { to: Level.make(3), requirements: [{ words: "A check on a later day", met: false }] }

describe("RaiseLevel, drawn", () => {
  it.effect("asks, and shows what's missing when the tutor says no", () =>
    Effect.gen(function* () {
      const idle = yield* onWeb((h) => dashboardWeb.RaiseLevel(h, raise({ _tag: "Idle" })))
      yield* idle.click(button(logic.RAISE_LABEL))
      expect(idle.root.model()).toEqual(["raise"])
      const refused = yield* onWeb((h) => dashboardWeb.RaiseLevel(h, raise({ _tag: "Refused", missing })))
      yield* refused.expect(Locator.text("A check on a later day")).toExist()
      yield* refused.expect(live).toHaveText("Not raised. One thing is missing for level 3.")
      const asking = yield* onWeb((h) => dashboardWeb.RaiseLevel(h, raise({ _tag: "Requesting" })))
      yield* asking.expect(button("Asking the tutor")).toHaveAttributes(disabled)
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("on iOS, asks and has VoiceOver say the answer", () =>
    Effect.gen(function* () {
      const device = yield* TestDevice.TestDevice
      const idle = yield* onIos((h) => dashboardNative.RaiseLevel(h, raise({ _tag: "Idle" })))
      yield* idle.fire(named(logic.RAISE_LABEL), "press", press)
      expect(idle.root.model()).toEqual(["raise"])
      yield* onIos((h) => dashboardNative.RaiseLevel(h, raise({ _tag: "Raised", to: Level.make(3) })))
      expect(device.log()).toContainEqual({ _tag: "Announce", announcement: "Raised to level 3, uses it unaided." })
    }).pipe(Effect.scoped, onPhone)
  )
})

const grade = (state: logic.CorrectGradeState): logic.CorrectGradeOptions<Sent> => ({
  key: "grade",
  now,
  original: { outcome: "wrong", by: "claude_code", at: at(-2) },
  state,
  onEdit: said("edit"),
  onPick: (outcome) => said(`pick ${outcome}`),
  onReason: (reason) => said(`reason ${reason}`),
  onSave: said("save"),
  onCancel: said("cancel"),
  onUndo: said("undo")
})
const editing = (outcome: "correct" | null): logic.CorrectGradeState => ({
  _tag: "Editing",
  draft: { outcome, reason: "" }
})

describe("CorrectGrade, drawn", () => {
  it.effect("opens, picks a grade and saves only a new one", () =>
    Effect.gen(function* () {
      const idle = yield* onWeb((h) => dashboardWeb.CorrectGrade(h, grade({ _tag: "Idle" })))
      yield* idle.expect(Locator.text("Claude Code graded this wrong.")).toExist()
      yield* idle.click(button("Change this grade"))
      const blank = yield* onWeb((h) => dashboardWeb.CorrectGrade(h, grade(editing(null))))
      yield* blank.expect(button("Save the change")).toHaveAttributes(disabled)
      yield* blank.click(HtmlLocator.role("radio", { name: /^Correct/ }))
      const picked = yield* onWeb((h) => dashboardWeb.CorrectGrade(h, grade(editing("correct"))))
      yield* picked.click(button("Save the change"))
      expect([idle.root.model(), blank.root.model(), picked.root.model()]).toEqual([
        ["edit"],
        ["pick correct"],
        ["save"]
      ])
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("shows the learner's grade beside the agent's, with Undo", () =>
    Effect.gen(function* () {
      const play = yield* onWeb((h) =>
        dashboardWeb.CorrectGrade(h, grade({ _tag: "Corrected", to: "correct", at: now }))
      )
      yield* play.expect(Locator.text("Claude Code said wrong")).toExist()
      yield* play.expect(live).toHaveText("Changed to correct. Your level is worked out again.")
      yield* play.click(button("Undo"))
      expect(play.root.model()).toEqual(["undo"])
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("on iOS, picks a grade and undoes the change", () =>
    Effect.gen(function* () {
      const blank = yield* onIos((h) => dashboardNative.CorrectGrade(h, grade(editing(null))))
      yield* blank.fire(named("Correct"), "press", press)
      const done = yield* onIos((h) =>
        dashboardNative.CorrectGrade(h, grade({ _tag: "Corrected", to: "correct", at: now }))
      )
      yield* done.fire(named("Undo"), "press", press)
      expect([blank.root.model(), done.root.model()]).toEqual([["pick correct"], ["undo"]])
    }).pipe(Effect.scoped, onPhone)
  )
})

const bar = (course: string, layout: "row" | "sheet" = "row"): logic.FilterBarOptions<Sent> => ({
  key: "history",
  label: "Filter your history",
  layout,
  filters: [
    { ...filter("course", course, 3), onPick: (value) => said(`course ${value}`) },
    { ...filter("agent", "all", 6), onPick: (value) => said(`agent ${value}`) }
  ],
  onClear: said("clear"),
  sheet: { open: false, onToggle: (open) => said(`sheet ${open}`) }
})

describe("FilterBar, drawn", () => {
  it.effect("offers Clear only while a filter is on, and picks from either field", () =>
    Effect.gen(function* () {
      const none = yield* onWeb((h) => dashboardWeb.FilterBar(h, bar("all")))
      yield* none.expect(button("Clear filters")).toBeAbsent()
      yield* none.expect(HtmlLocator.role("group", { name: "Filter your history" })).toExist()
      yield* none.click(HtmlLocator.role("radio", { name: "Choice 1" }))
      const one = yield* onWeb((h) => dashboardWeb.FilterBar(h, bar("course1")))
      yield* one.click(button("Clear filters"))
      expect([none.root.model(), one.root.model()]).toEqual([["course course1"], ["clear"]])
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("puts them behind one button on a phone, with how many are on beside it", () =>
    Effect.gen(function* () {
      const play = yield* onWeb((h) => dashboardWeb.FilterBar(h, bar("course1", "sheet")))
      yield* play.expect(Locator.text("1 on")).toExist()
      yield* play.click(button("Filters"))
      expect(play.root.model()).toEqual(["sheet true"])
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("on iOS, lists a long filter's choices and clears", () =>
    Effect.gen(function* () {
      const play = yield* onIos((h) => dashboardNative.FilterBar(h, bar("course1")))
      yield* play.fire(named("Choice 4"), "press", press)
      yield* play.fire(named("Clear filters"), "press", press)
      expect(play.root.model()).toEqual(["agent agent4", "clear"])
    }).pipe(Effect.scoped, onPhone)
  )
})

const shell = (layout: logic.ShellLayout, state: logic.ShellState): logic.AppShellOptions<Sent> => ({
  layout,
  state,
  nav: {
    label: "Main",
    items: [
      { key: "today", label: "Today", icon: "check", current: true, count: 4, counted: "due", onPress: said("today") },
      { key: "history", label: "History", icon: "replay", onPress: said("history") }
    ]
  }
})
describe("AppShell, drawn", () => {
  it.effect("on the web, skips to the page, and marks where the learner is", () =>
    Effect.gen(function* () {
      const play = yield* onWeb((h) =>
        dashboardWeb.AppShell(h, shell("web", { _tag: "SignedIn" }), { main: h.p.children("The page") })
      )
      yield* play.expect(HtmlLocator.role("link", { name: "Skip to the page" })).toHaveAttributes({ href: "#main" })
      yield* play.expect(HtmlLocator.role("main")).toHaveAttributes({ id: "main" })
      yield* play.expect(HtmlLocator.role("navigation", { name: "Main" })).toExist()
      yield* play.expect(button(/^Today/)).toHaveAttributes({ "aria-current": "page" })
      yield* play.click(button(/^History/))
      expect(play.root.model()).toEqual(["history"])
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("has no nav for someone signed out, and says when the page is offline", () =>
    Effect.gen(function* () {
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
    }).pipe(Effect.scoped, inBrowser)
  )

  it.effect("on iOS, has a tab bar that says each count", () =>
    Effect.gen(function* () {
      const play = yield* onIos((h) =>
        dashboardNative.AppShell(h, shell("phone", { _tag: "Offline" }), { main: h.text.children("The page") })
      )
      yield* play.expect(Locator.text("You're offline.")).toExist()
      yield* play.fire(named("Today, 4 due"), "press", press)
      expect(play.root.model()).toEqual(["today"])
    }).pipe(Effect.scoped, onPhone)
  )
})

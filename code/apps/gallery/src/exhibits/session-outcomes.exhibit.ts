/** What comes of a session: a level that moves, the summary, and the final check. */
import { Level } from "@tutor/domain"
import type {
  FinalCheckOptions,
  LevelChangeOptions,
  LevelNews,
  SessionSummaryContent,
  SessionSummaryOptions
} from "@tutor/ui/session-stage/logic"
import * as Ios from "@tutor/ui/session-stage/native"
import { FinalCheck, LevelChange, SessionSummary } from "@tutor/ui/session-stage/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"
import { inTime, now } from "./samples.ts"

/** A menu whose state is the exhibit's `menu` variant. */
const menuSample = (ctx: Ctx) => {
  const show = (open: boolean) => ctx.pick("menu", open ? "open" : "closed")
  return { open: ctx.variants["menu"] === "open", onToggle: show, onPick: () => show(false) }
}

const menuAxis = axis("menu", "Menu", { closed: "Closed", open: "Open" })

const news: Record<string, LevelNews> = {
  raised: { skill: "Recollection", change: "raised", from: Level.make(2), to: Level.make(3) },
  lowered: { skill: "Recollection", change: "lowered", from: Level.make(3), to: Level.make(2) },
  refused: {
    skill: "Recollection",
    change: "refused",
    from: Level.make(2),
    missing: {
      to: Level.make(3),
      requirements: [
        { words: "Two correct answers with no hints", met: true },
        { words: "A correct answer on another day", met: false }
      ]
    }
  }
}

export const levelChangeSample = (ctx: Ctx): LevelChangeOptions<Sync> => ({
  key: ctx.key("level"),
  news: news[ctx.variants["change"] ?? "raised"] ?? null,
  state: ctx.state === "settled" ? "settled" : "shown",
  menu: menuSample(ctx)
})

export const levelChangeExhibit = defineExhibit({
  id: "level-change",
  title: "Level change",
  group: "Session",
  summary: "A level that moved, or that can't move yet and what it still needs. It's said once, with no fanfare.",
  code: [
    'LevelChange(h, { key: "level", news: { skill: "Recollection", change: "raised", from, to }, state: "shown" })'
  ],
  variants: [axis("change", "Change", { raised: "Raised", lowered: "Lowered", refused: "Refused" }), menuAxis],
  states: {
    shown: ["Shown", "With what the level means, or what's missing."],
    settled: ["Settled", "One line, for the beats after it."]
  },
  defaultViewport: "mcp",
  ...drawn(LevelChange<Sync>, Ios.LevelChange, levelChangeSample)
})

const summary: SessionSummaryContent = {
  covered: ["Meno's paradox", "Recollection"],
  struggled: ["Telling true opinion from knowledge"],
  next: "You start with the boy and the square.",
  levels: [{ skill: "Recollection", from: Level.make(2), to: Level.make(3) }],
  reviews: [
    { skill: "Meno's paradox", at: inTime({ days: 1 }) },
    { skill: "Recollection", at: inTime({ days: 4 }) }
  ],
  checks: 6,
  minutes: 24
}

const stoppedEarly: SessionSummaryContent = {
  covered: [],
  struggled: [],
  levels: [],
  reviews: [],
  checks: 0,
  minutes: 1
}

export const summarySample = (ctx: Ctx, size = "full"): SessionSummaryOptions<Sync> => {
  const shared = {
    key: ctx.key("summary"),
    summary: ctx.state === "stopped" ? stoppedEarly : summary,
    made: { by: "claude_code", at: inTime({ minutes: -2 }), now, from: "Meno 80a to 86c" },
    menu: menuSample(ctx)
  } as const
  return size === "short"
    ? { ...shared, size: "short", href: "/sessions/meno" }
    : { ...shared, size: "full", onDone: ctx.stay }
}

export const sessionSummaryExhibit = defineExhibit({
  id: "session-summary",
  title: "Session summary",
  group: "Session",
  summary: "What the session came to: at its end in full, and as a short row on Today and in the history.",
  code: ['SessionSummary(h, { key: "summary", size: "full", summary, made, onDone })'],
  variants: [axis("size", "Size", { full: "Full", short: "Short" }), menuAxis],
  states: {
    whole: ["Whole session", "Everything there is to say."],
    stopped: ["Stopped early", "Parts with nothing in them are left out."]
  },
  defaultViewport: "desktop",
  ...drawn(SessionSummary<Sync>, Ios.SessionSummary, (ctx) => summarySample(ctx, ctx.variants["size"]))
})

const finalSample = (ctx: Ctx): FinalCheckOptions<Sync> => {
  const course = "Plato's Meno"
  if (ctx.state === "passed") return { course, stage: "passed", again: { at: inTime({ days: 30 }), now } }
  if (ctx.state === "mastered") return { course, stage: "mastered" }
  return { course, stage: "offered", questions: 8, onStart: ctx.stay }
}

export const finalCheckExhibit = defineExhibit({
  id: "final-check",
  title: "Final check",
  group: "Session",
  summary: "The check at the end of a course, and the later one that shows whether it stayed.",
  code: ['FinalCheck(h, { course: "Plato\'s Meno", stage: "offered", questions: 8, onStart })'],
  states: {
    offered: ["Offered", "Says what it is before it starts."],
    passed: ["Passed", "With the day of the second check."],
    mastered: ["Mastered", "The word is marked, and nothing else changes."]
  },
  defaultViewport: "desktop",
  ...drawn(FinalCheck<Sync>, Ios.FinalCheck, finalSample)
})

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
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"
import { SESSION_SURFACES } from "./cont-session-samples.exhibit.ts"
import { inTime, now } from "./samples.ts"

/** A menu whose state is the exhibit's `menu` variant. */
const menuSample = <M>(ctx: RenderContext<M>) => {
  const show = (open: boolean) => ctx.onSync({ variants: { ...ctx.variants, menu: open ? "open" : "closed" } })
  return { open: variantValue(ctx.variants, "menu", "closed") === "open", onToggle: show, onPick: () => show(false) }
}

const menuAxis = {
  key: "menu",
  label: "Menu",
  defaultValue: "closed",
  options: [
    { value: "closed", label: "Closed" },
    { value: "open", label: "Open" }
  ]
}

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

export const levelChangeSample = <M>(ctx: RenderContext<M>): LevelChangeOptions<M> => ({
  key: `level:${ctx.instance}`,
  news: news[variantValue(ctx.variants, "change", "raised")] ?? null,
  state: ctx.state === "settled" ? "settled" : "shown",
  menu: menuSample(ctx)
})

export const levelChangeExhibit = defineExhibit({
  id: "level-change",
  title: "Level change",
  group: "Session",
  kind: "component",
  summary: "A level that moved, or that can't move yet and what it still needs. It's said once, with no fanfare.",
  code: [
    'LevelChange(h, { key: "level", news: { skill: "Recollection", change: "raised", from, to }, state: "shown" })'
  ],
  variants: [
    {
      key: "change",
      label: "Change",
      defaultValue: "raised",
      options: [
        { value: "raised", label: "Raised" },
        { value: "lowered", label: "Lowered" },
        { value: "refused", label: "Refused" }
      ]
    },
    menuAxis
  ],
  states: [
    { id: "shown", label: "Shown", description: "With what the level means, or what's missing." },
    { id: "settled", label: "Settled", description: "One line, for the beats after it." }
  ],
  surfaces: SESSION_SURFACES,
  defaultViewport: "mcp",
  renderWeb: (h, ctx) => LevelChange(h, levelChangeSample(ctx)),
  renderNative: (h, ctx) => Ios.LevelChange(h, levelChangeSample(ctx))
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

export const summarySample = <M>(ctx: RenderContext<M>, size = "full"): SessionSummaryOptions<M> => {
  const shared = {
    key: `summary:${ctx.instance}`,
    summary: ctx.state === "stopped" ? stoppedEarly : summary,
    made: { by: "claude_code", at: inTime({ minutes: -2 }), now, from: "Meno 80a to 86c" },
    menu: menuSample(ctx)
  } as const
  return size === "short"
    ? { ...shared, size: "short", href: "/sessions/meno" }
    : { ...shared, size: "full", onDone: ctx.onSync({}) }
}

export const sessionSummaryExhibit = defineExhibit({
  id: "session-summary",
  title: "Session summary",
  group: "Session",
  kind: "component",
  summary: "What the session came to: at its end in full, and as a short row on Today and in the history.",
  code: ['SessionSummary(h, { key: "summary", size: "full", summary, made, onDone })'],
  variants: [
    {
      key: "size",
      label: "Size",
      defaultValue: "full",
      options: [
        { value: "full", label: "Full" },
        { value: "short", label: "Short" }
      ]
    },
    menuAxis
  ],
  states: [
    { id: "whole", label: "Whole session", description: "Everything there is to say." },
    { id: "stopped", label: "Stopped early", description: "Parts with nothing in them are left out." }
  ],
  surfaces: SESSION_SURFACES,
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => SessionSummary(h, summarySample(ctx, variantValue(ctx.variants, "size", "full"))),
  renderNative: (h, ctx) => Ios.SessionSummary(h, summarySample(ctx, variantValue(ctx.variants, "size", "full")))
})

const finalSample = <M>(ctx: RenderContext<M>): FinalCheckOptions<M> => {
  const course = "Plato's Meno"
  switch (ctx.state) {
    case "passed":
      return { course, stage: "passed", again: { at: inTime({ days: 30 }), now } }
    case "mastered":
      return { course, stage: "mastered" }
    default:
      return { course, stage: "offered", questions: 8, onStart: ctx.onSync({}) }
  }
}

export const finalCheckExhibit = defineExhibit({
  id: "final-check",
  title: "Final check",
  group: "Session",
  kind: "component",
  summary: "The check at the end of a course, and the later one that shows whether it stayed.",
  code: ['FinalCheck(h, { course: "Plato\'s Meno", stage: "offered", questions: 8, onStart })'],
  variants: [],
  states: [
    { id: "offered", label: "Offered", description: "Says what it is before it starts." },
    { id: "passed", label: "Passed", description: "With the day of the second check." },
    { id: "mastered", label: "Mastered", description: "The word is marked, and nothing else changes." }
  ],
  surfaces: SESSION_SURFACES,
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => FinalCheck(h, finalSample(ctx)),
  renderNative: (h, ctx) => Ios.FinalCheck(h, finalSample(ctx))
})

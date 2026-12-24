import { Level } from "@tutor/domain"
import type { SkillState } from "@tutor/ui/dashboard/logic"
import * as IosDashboard from "@tutor/ui/dashboard/native"
import { SkillStrip } from "@tutor/ui/dashboard/web"
import * as IosUi from "@tutor/ui/native"
import { CheckList, LevelRing, Meta, Stats, StatusLine } from "@tutor/ui/web"
import { axis, defineExhibit, type Sync } from "../core/define.ts"
import { composed, drawn } from "../core/draw.ts"

export const levelRingExhibit = defineExhibit({
  id: "level-ring",
  title: "LevelRing",
  group: "Components",
  summary: "A level as a medallion: its number in a ring of five parts, filled as far as the learner has come.",
  code: ['LevelRing(h, { skill: "Recollection", level: 2, target: 4 })'],
  variants: [axis("size", "Size", { regular: "Regular", small: "Small", large: "Large" })],
  states: {
    started: ["Level 2", "Read out with the skill and what the level means."],
    target: ["With a target", "The part to reach is outlined until it's filled."],
    full: ["Level 5", "Every part is filled. Nothing else happens."],
    new: ["Level 0", "Nothing shown yet."],
    locked: ["Locked", "A lock in place of the number, and words for it."]
  },
  defaultViewport: "phone",
  ...composed(({ draw, Row }, ctx) =>
    Row({ gap: 3 }).children(
      draw(LevelRing<Sync>, IosUi.LevelRing, {
        skill: "Recollection",
        level: Level.make(ctx.state === "full" ? 5 : ctx.state === "new" || ctx.state === "locked" ? 0 : 2),
        target: ctx.state === "target" ? Level.make(4) : undefined,
        locked: ctx.state === "locked",
        size: ctx.option("size", ["regular", "small", "large"])
      })
    )
  )
})

const names = ["Square", "Doubling", "Diagonal", "Recollection", "Paradox", "Aporia", "Definition", "Virtue"]

const standing: Readonly<Record<string, ReadonlyArray<SkillState>>> = {
  going: ["mastered", "at_target", "due", "due", "in_progress", "locked", "locked", "locked"],
  new: ["in_progress", "locked", "locked", "locked", "locked", "locked", "locked", "locked"],
  finished: ["mastered", "mastered", "mastered", "at_target", "mastered", "at_target", "mastered", "mastered"]
}

export const skillStripExhibit = defineExhibit({
  id: "skill-strip",
  title: "SkillStrip",
  group: "Components",
  summary: "A whole course in one line: a tile for each skill, in the order they're taught.",
  code: ['SkillStrip(h, { label: "Skills in Plato\'s Meno", skills })'],
  variants: [axis("counts", "Counts under it", { shown: "Shown", hidden: "Left to screen readers" })],
  states: {
    going: ["Going", "How many of each is under it in words, so no tile rests on its colour."],
    new: ["Just started", "One tile is open."],
    finished: ["Finished", "All of them are filled, and that's the whole celebration."]
  },
  defaultViewport: "phone",
  ...drawn(SkillStrip<Sync>, IosDashboard.SkillStrip, (ctx) => ({
    label: "Skills in Plato's Meno",
    skills: names.map((name, i) => ({ key: name, name, state: standing[ctx.state]?.[i] ?? "locked" })),
    hideKey: ctx.option("counts", ["shown", "hidden"]) === "hidden"
  }))
})

export const statsExhibit = defineExhibit({
  id: "stats",
  title: "Stats",
  group: "Components",
  summary: "Numbers worth reading from across the room, and what each counts.",
  code: ['Stats(h, [{ value: "12", label: "reviews due" }])'],
  states: {
    three: ["Three", "They wrap on a phone. A word can be a value too."],
    one: ["One", "Read out in one go: 12 reviews due."]
  },
  defaultViewport: "tablet",
  ...drawn(Stats<Sync>, IosUi.Stats, (ctx) =>
    ctx.state === "one"
      ? [{ value: "12", label: "reviews due" }]
      : [
          { value: "12", label: "reviews due" },
          { value: "3 of 8", label: "skills learned" },
          { value: "Tomorrow", label: "next review" }
        ]
  )
})

export const metaExhibit = defineExhibit({
  id: "meta",
  title: "Meta",
  group: "Components",
  summary: "A few small facts on one line, each with its icon, and nothing written between them.",
  code: ['Meta(h, [{ label: "Made by", words: "Ada Lovelace", icon: "user" }, { words: "8 skills" }])'],
  states: {
    few: ["Two facts", "A label says what one is about, for screen readers only."],
    many: ["Four facts", "They wrap where a phone has no room, whole facts at a time."]
  },
  defaultViewport: "phone",
  ...drawn(Meta<Sync>, IosUi.Meta, (ctx) => [
    { label: "Made by", words: "Ada Lovelace", icon: "user" as const },
    { words: "8 skills", icon: "courses" as const },
    ...(ctx.state === "many"
      ? ([
          { words: "Anyone with the link", icon: "globe" },
          { label: "Changed", words: "3 days ago", icon: "clock" }
        ] as const)
      : [])
  ])
})

export const checkListExhibit = defineExhibit({
  id: "check-list",
  title: "CheckList",
  group: "Components",
  summary: "What's in something, or what it can do: a line each, led by an icon.",
  code: ['CheckList(h, { items: ["Every course", "Your own key"] })'],
  states: {
    included: ["What's in it", "Checks, unless the lines bring their own icons."],
    losses: ["What goes", "What a delete takes with it, before it's confirmed."]
  },
  defaultViewport: "phone",
  ...drawn(CheckList<Sync>, IosUi.CheckList, (ctx) =>
    ctx.state === "losses"
      ? {
          items: ["Your 12 levels and their history", "The 3 beats you saved"],
          icons: ["close", "close"] as const
        }
      : { items: ["Every course, check, level and review", "Claude Code, claude.ai, the terminal and the iPhone app"] }
  )
})

export const statusLineExhibit = defineExhibit({
  id: "status-line",
  title: "StatusLine",
  group: "Components",
  summary: "How something went, in a sentence beside it: a form that wasn't saved, a link that was sent.",
  code: ['StatusLine(h, { words: "The change wasn\'t saved." })', 'StatusLine(h, { words: "Sent.", tone: "news" })'],
  states: {
    problem: ["A problem", "Read out at once. Its icon says it, not its colour."],
    news: ["News", "Waits for a pause in what's being read."]
  },
  defaultViewport: "phone",
  ...drawn(StatusLine<Sync>, IosUi.StatusLine, (ctx) =>
    ctx.state === "news"
      ? ({ words: "Sent. The link works for 15 minutes.", tone: "news" } as const)
      : ({ words: "The change wasn't saved. Check your connection and try again." } as const)
  )
})

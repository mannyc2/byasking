import { type StartCourseOptions, StartCourseState } from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { StartCourse } from "@tutor/ui/corpus/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"
import { menoCourse } from "./cont-corpus-course-card.exhibit.ts"

const states: Readonly<Record<string, StartCourseState>> = {
  empty: StartCourseState.Empty(),
  guessed: StartCourseState.Guessed(),
  creating: StartCourseState.Creating(),
  failed: StartCourseState.Failed({ reason: "The tutor couldn't be reached. Try again in a minute." })
}
const start = (ctx: Ctx): StartCourseOptions<Sync> => {
  const shared = ctx.variants["source"] === "fromSharedLink"
  const placement = {
    key: `start:${ctx.instance}:placement`,
    lead: "I'll begin with",
    value: ctx.variants["placement"] ?? "short",
    readings: [
      { value: "short", words: "a few questions to see what you know" },
      { value: "none", words: "the first skill, with no questions" }
    ],
    onChange: (value: string) => ctx.pick("placement", value)
  }
  const edition = {
    key: `start:${ctx.instance}:edition`,
    lead: "I'll teach from",
    value: ctx.variants["edition"] ?? "jowett",
    readings: [
      { value: "jowett", words: "Jowett's translation of the Meno" },
      { value: "lamb", words: "Lamb's translation, beside the Greek" }
    ],
    onChange: (value: string) => ctx.pick("edition", value)
  }
  return {
    key: ctx.key("start"),
    source: shared ? "fromSharedLink" : "blank",
    state: states[ctx.state] ?? StartCourseState.Empty(),
    goal: ctx.state === "empty" ? "" : "Plato's Meno",
    guesses: shared ? [placement] : [edition, placement],
    ...(shared ? { shared: menoCourse } : {}),
    onGoal: (goal) => ctx.to(goal === "" ? "empty" : "guessed"),
    onStart: ctx.to("creating")
  }
}

export const startCourseExhibit = defineExhibit({
  id: "start-course",
  title: "StartCourse",
  group: "Screens",
  summary: "One question, the tutor's guesses at the rest, and one button.",
  code: ["StartCourse(h, { key, source, state, goal, guesses, shared, onGoal, onStart })"],
  variants: [
    axis("source", "From", { blank: "Nothing", fromSharedLink: "A shared link" }),
    axis("edition", "Edition", { jowett: "Jowett", lamb: "Lamb" }),
    axis("placement", "Where to begin", { short: "A few questions", none: "The first skill" })
  ],
  states: {
    empty: ["Empty", "Only the question."],
    guessed: ["Guessed", "What it would use and where it would begin, each with Change."],
    creating: ["Starting", "The field keeps its words."],
    failed: ["Failed", "Why, with everything still filled in."]
  },
  mcp: false,
  defaultViewport: "phone",
  ...drawn(StartCourse<Sync>, IosCorpus.StartCourse, start)
})

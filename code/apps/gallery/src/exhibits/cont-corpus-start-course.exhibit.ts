import { type StartCourseOptions, StartCourseState } from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { StartCourse } from "@tutor/ui/corpus/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"
import { menoCourse } from "./cont-corpus-course-card.exhibit.ts"

const states = {
  empty: StartCourseState.Empty(),
  guessed: StartCourseState.Guessed(),
  creating: StartCourseState.Creating(),
  failed: StartCourseState.Failed({ reason: "The tutor couldn't be reached. Try again in a minute." })
}
const isState = (state: string): state is keyof typeof states => state in states

const start = <M>(ctx: RenderContext<M>): StartCourseOptions<M> => {
  const shared = variantValue(ctx.variants, "source", "blank") === "fromSharedLink"
  const changed = (variant: Record<string, string>) => ctx.onSync({ variants: { ...ctx.variants, ...variant } })
  const placement = {
    key: `start:${ctx.instance}:placement`,
    lead: "I'll begin with",
    value: variantValue(ctx.variants, "placement", "short"),
    readings: [
      { value: "short", words: "a few questions to see what you know" },
      { value: "none", words: "the first skill, with no questions" }
    ],
    onChange: (value: string) => changed({ placement: value })
  }
  const edition = {
    key: `start:${ctx.instance}:edition`,
    lead: "I'll teach from",
    value: variantValue(ctx.variants, "edition", "jowett"),
    readings: [
      { value: "jowett", words: "Jowett's translation of the Meno" },
      { value: "lamb", words: "Lamb's translation, beside the Greek" }
    ],
    onChange: (value: string) => changed({ edition: value })
  }
  return {
    key: `start:${ctx.instance}`,
    source: shared ? "fromSharedLink" : "blank",
    state: isState(ctx.state) ? states[ctx.state] : states.empty,
    goal: ctx.state === "empty" ? "" : "Plato's Meno",
    guesses: shared ? [placement] : [edition, placement],
    ...(shared ? { shared: menoCourse } : {}),
    onGoal: (goal) => ctx.onSync({ state: goal === "" ? "empty" : "guessed" }),
    onStart: ctx.onSync({ state: "creating" })
  }
}

export const startCourseExhibit = defineExhibit({
  id: "start-course",
  title: "StartCourse",
  group: "Screens",
  kind: "screen",
  summary: "One question, the tutor's guesses at the rest, and one button.",
  code: ["StartCourse(h, { key, source, state, goal, guesses, shared, onGoal, onStart })"],
  variants: [
    {
      key: "source",
      label: "From",
      defaultValue: "blank",
      options: [
        { value: "blank", label: "Nothing" },
        { value: "fromSharedLink", label: "A shared link" }
      ]
    },
    {
      key: "edition",
      label: "Edition",
      defaultValue: "jowett",
      options: [
        { value: "jowett", label: "Jowett" },
        { value: "lamb", label: "Lamb" }
      ]
    },
    {
      key: "placement",
      label: "Where to begin",
      defaultValue: "short",
      options: [
        { value: "short", label: "A few questions" },
        { value: "none", label: "The first skill" }
      ]
    }
  ],
  states: [
    { id: "empty", label: "Empty", description: "Only the question." },
    { id: "guessed", label: "Guessed", description: "What it would use and where it would begin, each with Change." },
    { id: "creating", label: "Starting", description: "The field keeps its words." },
    { id: "failed", label: "Failed", description: "Why, with everything still filled in." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "phone",
  renderWeb: (h, ctx) => StartCourse(h, start(ctx)),
  renderNative: (h, ctx) => IosCorpus.StartCourse(h, start(ctx))
})

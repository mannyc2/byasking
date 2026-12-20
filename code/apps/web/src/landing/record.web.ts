/** The lesson's record beside the stage: the level it moves, and once it's done, what the tutor would keep. */
import { levelMeanings } from "@tutor/domain"
import { Facts, Heading, NavLink, Pressable, Row, Stack, Text } from "@tutor/design-system/web"
import { LevelMeter, LiveDot } from "@tutor/ui/web"
import type { Html } from "effect/ui/html"
import { LEVEL_AFTER, LEVEL_BEFORE, type Outcome, reviewWords, SKILL } from "./sandbox.logic.ts"

export interface RecordOptions<M> {
  readonly outcome: Outcome | undefined
  /** The Meno course in the catalogue, ready to start: by way of sign-in for a visitor, which leaves the app. */
  readonly course: { readonly label: string; readonly href: string; readonly external: boolean }
  readonly onStartOver: M
}

const ratedWords: Readonly<Record<Outcome["rating"], string>> = {
  again: "Again",
  hard: "Hard, since it took another question",
  good: "Good, at the first try",
  easy: "Easy"
}

/** The days ahead, with today and the day FSRS-6 sets for the first review. Its words are in the facts above it. */
const Schedule = <M>(h: Html.H<M>, days: number) =>
  h.div
    .class("l-schedule")
    .attrs({ "aria-hidden": "true", "data-days": String(days) })
    .children(
      h.div.class("l-schedule-track").children(
        Array.from({ length: 8 }, (_, day) =>
          h.span
            .key(`${day}`)
            .class("l-schedule-day")
            .attr("data-mark", day === 0 ? "today" : day === days ? "review" : undefined)
        )
      ),
      h.div.class("l-schedule-words").children(
        h.span.children("Today"),
        h.span
          .class("l-schedule-review")
          .style({ "--at": String(days / 7) })
          .children("Review"),
        h.span.children("A week")
      )
    )

const kept = <M>(h: Html.H<M>, outcome: Outcome, o: RecordOptions<M>) =>
  Stack(h, { gap: 4 }).children(
    Heading(h, 3).children("What the tutor would keep"),
    Schedule(h, outcome.reviewDays),
    Facts(h, { layout: "rows" }, [
      { label: "The check", value: outcome.prompted ? "Correct, after being asked again" : "Correct" },
      { label: "How the server rates it", value: ratedWords[outcome.rating] },
      { label: "Your level", value: `Level ${LEVEL_AFTER}: ${levelMeanings[LEVEL_AFTER]}` },
      { label: "Next review", value: reviewWords(outcome.reviewDays) }
    ]),
    Text(h, { role: "small", tone: "quiet" }).children(
      "FSRS-6 sets the review for when you would still recall it 9 times in 10. Nothing here was saved. ",
      "In the course, every check, level and review lands in your own store."
    ),
    Row(h, { gap: 3, wrap: true }).children(
      NavLink(h, { label: o.course.label, href: o.course.href, emphasis: "plain" }).attr(
        "rel",
        o.course.external ? "external" : undefined
      ),
      Pressable(h, { label: "Start over", emphasis: "bare", onPress: o.onStartOver })
    )
  )

/** The level always, at the level the lesson has reached. The rest once the diagonal is found. */
export const LessonRecord = <M>(h: Html.H<M>, o: RecordOptions<M>) =>
  Stack(h, { gap: 6 })
    .class("l-record")
    .attrs({ role: "region", "aria-label": "Your record", "data-done": o.outcome === undefined ? undefined : "" })
    .children(
      h.div
        .class("l-record-head")
        .children(
          Text(h, { role: "label" }).children("Live mastery record"),
          LiveDot(h, { words: o.outcome === undefined ? "Listening" : "Updated" })
        ),
      LevelMeter(h, {
        skill: SKILL,
        level: o.outcome === undefined ? LEVEL_BEFORE : LEVEL_AFTER,
        target: LEVEL_AFTER,
        size: "full"
      }),
      o.outcome === undefined
        ? Text(h, { role: "small", tone: "quiet" }).children(
            "Answer on the stage. The level moves only on what you show, as it does for a signed-in learner."
          )
        : kept(h, o.outcome, o)
    )

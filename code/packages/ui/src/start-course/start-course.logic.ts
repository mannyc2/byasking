/** From nothing to a first session: one question, and the tutor's guesses at the rest. */
import type { PressableOptions, TextFieldOptions } from "@tutor/design-system/options"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import type { CourseCardOptions } from "../course-card/course-card.logic.ts"
import type { StatedGuessOptions } from "../stated-guess/stated-guess.logic.ts"

export const StartCourseState = UiSchema.TaggedEnum({
  Empty: {},
  /** The tutor has said how it would go about it. */
  Guessed: {},
  Creating: {},
  /** `reason` is a sentence. */
  Failed: { reason: Schema.String }
})
export type StartCourseState = typeof StartCourseState.Type

export interface StartCourseOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** `fromSharedLink` starts someone else's course, so there's nothing to ask. */
  readonly source: "blank" | "fromSharedLink"
  readonly state: StartCourseState
  readonly goal: string
  /** The page's own heading asks the question, so the field's label is only for screen readers. */
  readonly asked?: boolean
  /** One each for what it would use and where it would begin. */
  readonly guesses?: ReadonlyArray<StatedGuessOptions<M>>
  readonly shared?: Omit<CourseCardOptions, "layout"> | undefined
  readonly onGoal: (goal: string) => M
  readonly onStart: M
}

const isCreating = (state: StartCourseState) => StartCourseState.is("Creating")(state)

export const GOAL_QUESTION = "What do you want to learn?"

export const goalField = <M>(o: StartCourseOptions<M>): TextFieldOptions<M> => ({
  key: `${o.key}:goal`,
  label: GOAL_QUESTION,
  ...(o.asked === true ? { hideLabel: true } : { hint: "A subject, a book, or something you want to be able to do" }),
  value: o.goal,
  disabled: isCreating(o.state),
  onUpdate: o.onGoal,
  onSubmit: () => (canStart(o) ? o.onStart : undefined)
})

/** What the learner waits for: a plan made from their goal takes a while, and a copy hardly any time. */
const waitingFor = ({ source }: Pick<StartCourseOptions<unknown>, "source">) =>
  source === "blank" ? "Planning your course" : "Starting"

/** What a screen reader hears while the course is made. */
export const startNews = (o: Pick<StartCourseOptions<unknown>, "source" | "state">) =>
  isCreating(o.state) ? `${waitingFor(o)}.${o.source === "blank" ? " This takes a few seconds." : ""}` : ""

/** The guesses are only guesses, so nobody has to wait for them. */
export const canStart = ({
  goal,
  source,
  state
}: Pick<StartCourseOptions<unknown>, "goal" | "source" | "state">): boolean =>
  !isCreating(state) && (source === "fromSharedLink" || goal.trim() !== "")

export const startButton = <M>(o: StartCourseOptions<M>): PressableOptions<M> => ({
  label: isCreating(o.state) ? waitingFor(o) : "Start course",
  emphasis: "primary",
  icon: "arrow",
  iconAfter: true,
  disabled: !canStart(o),
  onPress: o.onStart
})

/** The guesses stay in view when starting failed, since nothing about them was wrong. */
export const shownGuesses = <M>({ guesses = [], state }: StartCourseOptions<M>): ReadonlyArray<StatedGuessOptions<M>> =>
  StartCourseState.is("Empty")(state) || isCreating(state) ? [] : guesses

export const startError = (state: StartCourseState): string | undefined =>
  StartCourseState.is("Failed")(state) ? `The course didn't start. ${state.reason}` : undefined

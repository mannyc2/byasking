import type { PressableOptions } from "@tutor/design-system/options"
import type { DueOptions } from "../due/due.logic.ts"
import type { Phrase } from "../caption/caption.logic.ts"

/**
 * The check at the end of a course. Passing it isn't the end: the same
 * things come up once more on a later day, and then the course is mastered.
 */
export type FinalCheckOptions<M> = { readonly course: string } & (
  | { readonly stage: "offered"; readonly questions: number; readonly onStart: M }
  | { readonly stage: "passed"; readonly again: DueOptions }
  | { readonly stage: "mastered" }
)

export const finalWords = <M>(
  o: FinalCheckOptions<M>
): { readonly title: ReadonlyArray<Phrase>; readonly body: string } => {
  switch (o.stage) {
    case "offered":
      return {
        title: [`You're ready for the final check on ${o.course}`],
        body: `It's ${o.questions === 1 ? "one question" : `${o.questions} questions`}, with no hints.`
      }
    case "passed":
      return {
        title: [`You passed the final check on ${o.course}`],
        body: "One more check on a later day shows whether it stayed with you."
      }
    case "mastered":
      return {
        title: ["You've ", { text: "mastered", signal: { state: "agree" } }, ` ${o.course}`],
        body: "You still knew it on a later day. Reviews go on, further and further apart."
      }
  }
}

/** Where the date of the later check goes. */
export const AGAIN_LABEL = "Next check"

export const startButton = <M>(o: FinalCheckOptions<M>): PressableOptions<M> | undefined =>
  o.stage === "offered"
    ? { label: "Start final check", emphasis: "primary", size: "large", onPress: o.onStart }
    : undefined

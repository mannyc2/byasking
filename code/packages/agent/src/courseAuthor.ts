/**
 * What our model is asked about courses: a plan for a new one from the learner's goal, and in the studio how to change a
 * skill map and what an added text says about itself. Each is a structured call that saves nothing, and no answer is
 * trusted: a plan and a proposal are held to the skill map's own rules, and a description keeps only what the text shows.
 */
import { Context, Effect, Layer, Result, type Schema } from "effect"
import type { Prompt } from "effect/ai"
import { type AuthorMessage, type DraftedCourse, TextDescription } from "@tutor/core/capabilities/authoring"
import { ModelUnavailable } from "@tutor/core/hosted/refusals"
import type { LearnerId } from "@tutor/domain"
import { type AuthorCalls, type AuthorRefusal, type AuthorTerms, makeAuthorModel } from "./authorModel.ts"
import { checkDraft, CourseDraft, DRAFT_SYSTEM, draftBrief } from "./courseDraft.ts"
import { type AuthoredMap, checkChanges, MAP_SYSTEM, mapBrief, type MapChange, MapDraft } from "./mapProposal.ts"
import type { Unusable } from "./structured.ts"
import { onlyShown, TEXT_SYSTEM, textBrief, type TextOpening } from "./textDescription.ts"

export interface MapRequest {
  readonly learnerId: LearnerId
  readonly map: AuthoredMap
  readonly message: string
  /** Oldest first. */
  readonly earlier: ReadonlyArray<AuthorMessage>
}

export interface DraftRequest {
  readonly learnerId: LearnerId
  /** What the learner wants to learn, in their words. */
  readonly goal: string
}

/** What to tell the author, and the changes to look at: valid as they stand, in their order. */
export interface ProposedChanges {
  readonly say: string
  readonly changes: ReadonlyArray<MapChange>
}

export interface TextRequest extends TextOpening {
  readonly learnerId: LearnerId
}

/** Said when two tries came to nothing: what happened, and what may work better. */
export const NO_PROPOSAL =
  "I couldn't work out a change that fits this map, so there is nothing to look at. Try asking for one skill at a time."

/** What was wrong with an answer that couldn't be read, for the model's second try. */
const UNUSABLE: Record<Unusable, string> = {
  refused: "it was empty",
  cut_off: "it was cut off before the end; answer more briefly",
  empty: "it was empty",
  invalid: "it wasn't in the form asked for"
}

/** The studio's questions count as talk with the tutor. A plan is counted apart, since everyone has a few free. */
const TALK: AuthorTerms = { use: "turn", source: "chat" }
const DRAFTING: AuthorTerms = { use: "draft", source: "course_draft" }

/** Asks, and once more when the answer can't be used, with what was wrong with it. Two bad answers are the last's problems. */
const twice = <A, I extends Record<string, unknown>, B>(
  { again, ask }: AuthorCalls,
  question: {
    readonly objectName: string
    readonly schema: Schema.Codec<A, I>
    readonly prompt: ReadonlyArray<Prompt.MessageEncoded>
  },
  check: (answer: A) => Result.Result<B, ReadonlyArray<string>>,
  putRight: string
) => {
  const attempt = (more: ReadonlyArray<Prompt.MessageEncoded>) =>
    Effect.map(ask({ ...question, prompt: [...question.prompt, ...more] }), (answer) =>
      Result.isFailure(answer) ? Result.fail([UNUSABLE[answer.failure]]) : check(answer.success)
    )
  return Effect.gen(function* () {
    const first = yield* attempt([])
    if (Result.isSuccess(first)) return first
    yield* again
    const problem = `That can't be used: ${first.failure.join("; ")}. ${putRight}`
    return yield* attempt([{ role: "user", content: problem }])
  })
}

/** A proposal has to say something, even when the model only drew. */
const spoken = (say: string, changes: ReadonlyArray<MapChange>): string => {
  const words = say.trim()
  if (words !== "") return words
  return changes.length > 0 ? "Here is what I'd change." : "I have no change to suggest for that."
}

/** Answers with a model the learner may use: their own key, their plan's, or what they have free. */
export class CourseAuthor extends Context.Service<
  CourseAuthor,
  {
    readonly draft: (request: DraftRequest) => Effect.Effect<DraftedCourse, AuthorRefusal>
    readonly propose: (request: MapRequest) => Effect.Effect<ProposedChanges, AuthorRefusal>
    readonly describe: (request: TextRequest) => Effect.Effect<TextDescription, AuthorRefusal>
  }
>()("@tutor/agent/courseAuthor") {
  static readonly layer = Layer.effect(
    CourseAuthor,
    Effect.gen(function* () {
      const run = yield* makeAuthorModel

      const draft = Effect.fn("CourseAuthor.draft")(({ goal, learnerId }: DraftRequest) =>
        run(learnerId, DRAFTING, (calls) =>
          twice(
            calls,
            {
              objectName: "course_draft",
              schema: CourseDraft,
              prompt: [
                { role: "system", content: DRAFT_SYSTEM },
                { role: "user", content: draftBrief(goal) }
              ]
            },
            checkDraft,
            "Answer the same goal again, with the whole course put right."
          ).pipe(
            Effect.flatMap(
              Result.match({
                onFailure: () =>
                  Effect.andThen(Effect.logWarning("No usable plan in two tries"), new ModelUnavailable()),
                onSuccess: Effect.succeed
              })
            )
          )
        )
      )

      const propose = Effect.fn("CourseAuthor.propose")(({ earlier, learnerId, map, message }: MapRequest) =>
        run(learnerId, TALK, (calls) =>
          twice(
            calls,
            {
              objectName: "map_proposal",
              schema: MapDraft,
              prompt: [
                { role: "system", content: MAP_SYSTEM },
                { role: "user", content: mapBrief(map, message, earlier) }
              ]
            },
            ({ changes: edits, say }) =>
              Result.map(checkChanges(map, edits), (changes) => ({ say: spoken(say, changes), changes })),
            "The map is as it was, with none of your changes in it. Answer the same message again, with the whole list of changes put right."
          ).pipe(Effect.map(Result.getOrElse((): ProposedChanges => ({ say: NO_PROPOSAL, changes: [] }))))
        )
      )

      const describe = Effect.fn("CourseAuthor.describe")(({ learnerId, ...text }: TextRequest) =>
        run(learnerId, TALK, ({ ask }) =>
          Effect.gen(function* () {
            const answer = yield* ask({
              objectName: "text_description",
              schema: TextDescription,
              prompt: [
                { role: "system", content: TEXT_SYSTEM },
                { role: "user", content: textBrief(text) }
              ]
            })
            if (Result.isFailure(answer)) return yield* new ModelUnavailable()
            return onlyShown(answer.success, text)
          })
        )
      )

      return CourseAuthor.of({ draft, propose, describe })
    })
  )
}

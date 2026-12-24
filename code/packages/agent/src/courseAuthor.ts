/**
 * What the studio asks our model: how to change a skill map, and what an added text says about itself. Each is a
 * structured call that saves nothing, and neither answer is trusted: a proposal is run through the map's own decider,
 * and a description keeps only what the text shows.
 */
import { Context, Effect, Layer, Result } from "effect"
import type { Prompt } from "effect/ai"
import { type AuthorMessage, TextDescription } from "@tutor/core/capabilities/authoring"
import { ModelUnavailable } from "@tutor/core/hosted/refusals"
import type { LearnerId } from "@tutor/domain"
import { type AuthorRefusal, makeAuthorModel } from "./authorModel.ts"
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

const askAgain = (problems: ReadonlyArray<string>) =>
  `That can't be used: ${problems.join("; ")}. The map is as it was, with none of your changes in it. Answer the same message again, with the whole list of changes put right.`

/** A proposal has to say something, even when the model only drew. */
const spoken = (say: string, changes: ReadonlyArray<MapChange>): string => {
  const words = say.trim()
  if (words !== "") return words
  return changes.length > 0 ? "Here is what I'd change." : "I have no change to suggest for that."
}

/** Answers the studio's questions with a model the author pays for: their own key, or their plan's. */
export class CourseAuthor extends Context.Service<
  CourseAuthor,
  {
    readonly propose: (request: MapRequest) => Effect.Effect<ProposedChanges, AuthorRefusal>
    readonly describe: (request: TextRequest) => Effect.Effect<TextDescription, AuthorRefusal>
  }
>()("@tutor/agent/courseAuthor") {
  static readonly layer = Layer.effect(
    CourseAuthor,
    Effect.gen(function* () {
      const run = yield* makeAuthorModel

      const propose = Effect.fn("CourseAuthor.propose")(({ earlier, learnerId, map, message }: MapRequest) =>
        run(learnerId, ({ again, ask }) => {
          const prompt: ReadonlyArray<Prompt.MessageEncoded> = [
            { role: "system", content: MAP_SYSTEM },
            { role: "user", content: mapBrief(map, message, earlier) }
          ]
          /** One try: the changes that can be applied, or what to tell the model about why they can't. */
          const attempt = (more: ReadonlyArray<Prompt.MessageEncoded>) =>
            Effect.map(
              ask({ objectName: "map_proposal", schema: MapDraft, prompt: [...prompt, ...more] }),
              (answer): Result.Result<ProposedChanges, ReadonlyArray<string>> =>
                Result.isFailure(answer)
                  ? Result.fail([UNUSABLE[answer.failure]])
                  : Result.map(checkChanges(map, answer.success.changes), (changes) => ({
                      say: spoken(answer.success.say, changes),
                      changes
                    }))
            )
          return Effect.gen(function* () {
            const first = yield* attempt([])
            if (Result.isSuccess(first)) return first.success
            yield* again
            const second = yield* attempt([{ role: "user", content: askAgain(first.failure) }])
            return Result.getOrElse(second, (): ProposedChanges => ({ say: NO_PROPOSAL, changes: [] }))
          })
        })
      )

      const describe = Effect.fn("CourseAuthor.describe")(({ learnerId, ...text }: TextRequest) =>
        run(learnerId, ({ ask }) =>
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

      return CourseAuthor.of({ propose, describe })
    })
  )
}

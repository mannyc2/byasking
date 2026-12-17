/**
 * Where a learner's correction of a guess goes. In the app this calls the
 * Api Worker through TutorClient; on every surface it's the same service, so
 * only the HTTP client under it differs (fetch on the web, NativeHttpClient
 * on iOS, the Node or Bun client in the terminal).
 */
import { Context, Effect, Layer } from "effect"
import { GuessError } from "#domain/Guess"

export class Guesses extends Context.Service<Guesses, {
  readonly correct: (args: { readonly guessId: string; readonly readingId: string }) => Effect.Effect<void, GuessError>
}>()("tutor/Guesses") {
  /** An in-memory stand-in for stories and the reference page. */
  static readonly layerMemory = (failWith?: string) =>
    Layer.succeed(this, {
      correct: () => failWith === undefined ? Effect.void : Effect.fail(new GuessError({ reason: failWith }))
    })
}

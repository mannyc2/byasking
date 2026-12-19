import { Context, Data, Effect, Layer, type Schema } from "effect"
import type { InputRequired } from "effect/ai/McpSchema"
import type { ElicitationUnsupported } from "@tutor/domain"

/** How a question to the learner ended. */
export type ElicitOutcome<A> = Data.TaggedEnum<{
  Accepted: { readonly value: A }
  Declined: {}
  Cancelled: {}
}>
interface ElicitOutcomeDefinition extends Data.TaggedEnum.WithGenerics<1> {
  readonly taggedEnum: ElicitOutcome<this["A"]>
}
export const ElicitOutcome = Data.taggedEnum<ElicitOutcomeDefinition>()

export interface Question {
  /** Names the question within its tool call. */
  readonly key: string
  readonly message: string
  /** What the answer applies to, such as the course to delete. An answer given for another state doesn't count. */
  readonly state?: string | undefined
}

export interface FormQuestion<A, E extends Record<string, unknown>> extends Question {
  readonly schema: Schema.Codec<A, E>
  /** The answer when the call comes from our own page, which has already asked. */
  readonly firstParty: A
}

export interface UrlQuestion extends Question {
  readonly url: string
}

/**
 * Asks the learner something in the middle of a call. Over stateless MCP the first round stops with `InputRequired`;
 * the client asks, then sends the same call again with the answer. So anything before a question runs twice, and has
 * to be safe to.
 */
export class ClientInteraction extends Context.Service<
  ClientInteraction,
  {
    readonly askForm: <A, E extends Record<string, unknown>>(
      question: FormQuestion<A, E>
    ) => Effect.Effect<ElicitOutcome<A>, InputRequired | ElicitationUnsupported>
    /** Sends the learner to a page. Secrets are only ever given there, never in a form the client can read. */
    readonly askUrl: (
      question: UrlQuestion
    ) => Effect.Effect<ElicitOutcome<void>, InputRequired | ElicitationUnsupported>
  }
>()("@tutor/core/ports/ClientInteraction") {
  /** For calls from our own signed-in pages: the click was the answer. */
  static readonly firstParty = Layer.succeed(ClientInteraction, {
    askForm: ({ firstParty }) => Effect.succeed(ElicitOutcome.Accepted({ value: firstParty })),
    askUrl: () => Effect.succeed(ElicitOutcome.Accepted({ value: undefined }))
  })
}

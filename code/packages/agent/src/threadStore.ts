/**
 * Where a hosted tutor's conversation is kept between turns: one thread per learner and course. It is a port: the
 * Worker keeps threads in the learner's own object, tests and local runs keep them in memory.
 */
import { Context, Effect, HashMap, Layer, Option, Ref } from "effect"
import type { CourseId, LearnerId } from "@tutor/domain"

/** Whose thread, about which course. */
export interface ThreadKey {
  readonly learnerId: LearnerId
  readonly courseId: CourseId
}

const keyOf = (key: ThreadKey) => `${key.learnerId}/${key.courseId}`

/** A thread is the chat's own export: its messages, tool calls and results, as JSON. */
export class ChatThreadStore extends Context.Service<
  ChatThreadStore,
  {
    readonly load: (key: ThreadKey) => Effect.Effect<Option.Option<string>>
    readonly save: (key: ThreadKey, thread: string) => Effect.Effect<void>
  }
>()("@tutor/agent/threadStore/ChatThreadStore") {
  /** Threads in memory, for tests and local runs. */
  static readonly memory = Layer.effect(
    ChatThreadStore,
    Effect.gen(function* () {
      const threads = yield* Ref.make(HashMap.empty<string, string>())
      return ChatThreadStore.of({
        load: (key) => Effect.map(Ref.get(threads), HashMap.get(keyOf(key))),
        save: (key, thread) => Ref.update(threads, HashMap.set(keyOf(key), thread))
      })
    })
  )
}

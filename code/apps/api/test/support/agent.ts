import { Effect } from "effect"
import { TokenEdgeVerifier } from "@tutor/auth"
import type { Agent } from "@tutor/domain"
import { connectorOf } from "./connector.ts"
import type { makeTestApp } from "./harness.ts"

export { ev } from "./connector.ts"

export const COURSE = {
  courseId: "logic",
  title: "Logic",
  skills: [{ id: "truth-tables", name: "Truth tables", prerequisites: [] }]
}

/** An agent talking to the app the way Claude does, and one with a token of its own. */
export const agentOf = ({ call, learnerFor, objectOf, runtime }: ReturnType<typeof makeTestApp>) => {
  /** A personal token for Claude Code: signed with the app's own key, and known to the learner's object. */
  const personalToken = async (
    user: "ada" | "bob",
    { agent = "claude_code", expiresInDays = 90 }: { readonly agent?: Agent; readonly expiresInDays?: number } = {}
  ) => {
    const learner = await learnerFor(user)
    const object = objectOf(learner.learnerId)
    return runtime.runPromise(
      Effect.gen(function* () {
        const { token, ...minted } = yield* (yield* TokenEdgeVerifier).mint(learner)
        const { tokenId } = yield* object.mintCredential({
          name: "Laptop",
          agent,
          scopes: ["tutor:read", "tutor:write"],
          expiresInDays,
          minted
        })
        return {
          token,
          tokenId,
          learnerId: learner.learnerId,
          revoke: () => runtime.runPromise(object.revokeCredential({ tokenId }))
        }
      })
    )
  }

  return { ...connectorOf(call), personalToken }
}

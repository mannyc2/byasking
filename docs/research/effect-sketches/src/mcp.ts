// Remote MCP server: Streamable HTTP on /mcp, bearer auth per request,
// write tools hidden from read-only tokens, SKILL.md served as an MCP skill + prompt.
import { NodeHttpServer } from "@effect/platform-node"
import { Effect, Layer, Option, Schema } from "effect"
import { McpProtocol, McpSchema, McpServer, Toolkit } from "effect/ai"
import { Digest } from "effect/crypto"
import { HttpRouter } from "effect/http"
import { SqlClient } from "effect/sql"
import { createServer } from "node:http"
import { LearnerId } from "./domain.ts"
import { CurrentLearner, GetDueReviews, RaiseLevel, RecordCheck, TutorToolsLive } from "./tools.ts"

class Unauthorized extends Schema.Error<Unauthorized>("Unauthorized")({
  ...McpSchema.McpErrorBase.fields,
  _tag: Schema.tag("Unauthorized"),
  code: Schema.tag(-32001)
}) {}

// Personal access tokens are stored as SHA-256 hashes; OAuth access tokens
// would be verified here instead with effect/jose (Jwt.verify + remote JWKS).
const Auth = McpServer.middleware<{ provides: CurrentLearner }>()(Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient
  const digest = yield* Digest.Digest
  return (effect, { headers }) => Effect.gen(function*() {
    const header = headers["authorization"] ?? ""
    if (!header.startsWith("Bearer ")) return yield* new Unauthorized({ message: "Missing bearer token" })
    const hash = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(header.slice(7)))
    const rows = yield* sql<{ learner_id: string; scopes: string }>`SELECT learner_id, scopes FROM clients WHERE token_hash = ${hash} AND revoked_at IS NULL`.pipe(
      Effect.catchTag("SqlError", () => Effect.fail(new Unauthorized({ message: "Auth unavailable" })))
    )
    const row = Option.fromNullishOr(rows[0])
    if (Option.isNone(row)) return yield* new Unauthorized({ message: "Invalid token" })
    const scopes = new Set(row.value.scopes.split(" ") as Array<"tutor.read" | "tutor.write">)
    return yield* Effect.provideService(effect, CurrentLearner, { id: LearnerId.make(row.value.learner_id), scopes })
  })
}))

const CanWrite = McpServer.visibility(() => Effect.map(CurrentLearner, (me) => me.scopes.has("tutor.write")))

const ReadTools = Toolkit.make(GetDueReviews)
const WriteTools = Toolkit.make(RecordCheck, RaiseLevel)

const SKILL_MD = "# Socratic tutor\nAsk one question at a time. Record every check with record_check..."

export const McpRegistrations = Layer.mergeAll(
  McpServer.toolkit(ReadTools).pipe(Layer.provide(Auth.layer)),
  McpServer.toolkit(WriteTools).pipe(Layer.provide(CanWrite.combine(Auth).layer)),
  McpServer.skill({ uri: "skill://tutor/socratic/SKILL.md", files: { "SKILL.md": SKILL_MD } }),
  McpServer.prompt({ name: "socratic_tutor", description: "Tutoring method", content: () => Effect.succeed(SKILL_MD) })
).pipe(Layer.provide(TutorToolsLive))

// Long-lived host (container/VM): serves both the 2026 sessionless revision and
// 2025-11-25 sessions. On Workers you'd use layerHttpRequestScoped, which only
// accepts sessionless revisions.
export const McpHttp = McpServer.layerHttp({
  name: "socratic-tutor",
  version: "0.1.0",
  path: "/mcp",
  protocols: [McpProtocol.v2026_07_28, McpProtocol.v2025_11_25],
  allowedOrigins: ["https://tutor.example"],
  registrations: McpRegistrations
})

export const Main = HttpRouter.serve(McpHttp).pipe(
  Layer.provide(NodeHttpServer.layer(createServer, { port: 3000 }))
)


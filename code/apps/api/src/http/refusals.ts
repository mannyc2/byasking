/** How the routes beside the typed API say no: with the same body and status its own endpoints would. */
import { Effect, Schema } from "effect"
import { HttpServerResponse } from "effect/http"
import { covers } from "@tutor/capability"
import { CurrentPrincipal, Declared, Refused, rejected, type Scope, ScopeMissing } from "@tutor/core"

export const noStore = { "cache-control": "no-store" }

const refusals = [...Object.values(Declared), ...Object.values(Refused)]
const Refusal = Schema.Union(refusals)
export type Refusal = typeof Refusal.Type
const encodeRefusal = Schema.encodeEffect(Schema.toCodecJson(Refusal))

/** The status a refusal is declared with: `HttpApiSchema.status` leaves it on the schema, or on its key for a class. */
const statusOf = (refusal: Refusal): number => {
  const schema = refusals.find((one) => Schema.is(one)(refusal))
  if (schema === undefined) return 500
  const status = Schema.resolveAnnotations(schema)?.httpApiStatus ?? Schema.resolveAnnotationsKey(schema)?.httpApiStatus
  return typeof status === "number" ? status : 500
}

export const refused = (refusal: Refusal) =>
  Effect.map(Effect.orDie(encodeRefusal(refusal)), (body) =>
    HttpServerResponse.jsonUnsafe(body, { status: statusOf(refusal), headers: noStore })
  )

/** Answers as `respond` does, or with why not. A request that doesn't decode is 422, and names the field. */
export const settle = <R>(
  respond: Effect.Effect<HttpServerResponse.HttpServerResponse, Refusal | Schema.SchemaError, R>
) =>
  respond.pipe(
    Effect.catchTag("SchemaError", (error) => Effect.fail(rejected(error))),
    Effect.catch(refused)
  )

/** Goes on only when the caller's sign-in covers `needed`, as `RequireScope` has it for the typed API. */
export const needs = (needed: Scope) =>
  Effect.flatMap(CurrentPrincipal, ({ scopes }) =>
    covers(scopes, needed) ? Effect.void : Effect.fail(new ScopeMissing({ needed }))
  )

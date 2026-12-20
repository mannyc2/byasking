/** How the catalogue's and the studio's routes read a contract's input and answer with its output or its refusals. */
import { Effect, Predicate, Schema } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import { TextRejected, VersionConflict } from "@tutor/domain"
import { rejected } from "@tutor/core"
import { Refused } from "@tutor/core/capabilities/catalogue"
import { Declared } from "@tutor/core/declared"

export const noStore = { "cache-control": "no-store" }

const fieldsOf = (body: unknown): Readonly<Record<PropertyKey, unknown>> => (Predicate.isObject(body) ? body : {})

/** Every refusal these routes give, each with the status its contract declares: an edit to a moved map is a 409. */
const refusals = [
  ...Object.values(Declared),
  ...Object.values(Refused),
  VersionConflict.pipe(HttpApiSchema.status(409))
]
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

/** A refusal as the typed API sends one, with its message beside it. */
const refuse = (refusal: Refusal) =>
  Effect.map(Effect.orDie(encodeRefusal(refusal)), (body) =>
    HttpServerResponse.jsonUnsafe(
      { ...fieldsOf(body), message: refusal.message },
      { status: statusOf(refusal), headers: noStore }
    )
  )

/** Answers as `respond` does, or with why not. A request that doesn't decode is 422, and names the field. */
export const settle = <R>(
  respond: Effect.Effect<HttpServerResponse.HttpServerResponse, Refusal | Schema.SchemaError, R>
) =>
  respond.pipe(
    Effect.catchTag("SchemaError", (error) => Effect.fail(rejected(error))),
    Effect.catch(refuse)
  )

/** A value as `output` encodes it, uncached. */
export const respondWith = <O extends Schema.Codec<unknown, unknown>>(output: O) => {
  const encode = HttpServerResponse.schemaJson(Schema.toCodecJson(output))
  return (value: O["Type"]) => Effect.orDie(encode(value, { headers: noStore }))
}

/** Answers with `output`, or with why not. */
export const answer = <O extends Schema.Codec<unknown, unknown>, R>(
  output: O,
  run: Effect.Effect<O["Type"], Refusal | Schema.SchemaError, R>
) => settle(Effect.flatMap(run, respondWith(output)))

/** A contract's input from the address: its path, and its query with `q` for `query`. */
export const fromAddress = <A, I>(input: Schema.Codec<A, I>) => {
  const decode = Schema.decodeUnknownEffect(Schema.toCodecStringTree(input))
  return Effect.gen(function* () {
    const { q, ...search } = yield* HttpServerRequest.ParsedSearchParams
    return yield* decode({ ...search, ...(q !== undefined && { query: q }), ...(yield* HttpRouter.params) })
  })
}

/** A contract's input from a JSON body, except for the course, which the path names. */
export const fromBody = <A, I>(input: Schema.Codec<A, I>) => {
  const decode = Schema.decodeUnknownEffect(Schema.toCodecJson(input))
  return Effect.gen(function* () {
    const body = yield* Effect.mapError(
      Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) => request.json),
      () => new TextRejected({ field: "The request", reason: "its body isn't JSON" })
    )
    return yield* decode({ ...fieldsOf(body), ...(yield* HttpRouter.params) })
  })
}

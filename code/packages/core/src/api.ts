import { Context, Effect, Layer } from "effect"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"
import { covers, EndpointScope, toHttpApi } from "@tutor/capability"
import { textRejected } from "@tutor/domain"
import { apiContracts } from "./capabilities/contracts.ts"
import { Declared, ScopeMissing } from "./declared.ts"
import { CurrentPrincipal } from "./principal.ts"
import { AnyVisitor, SignedIn } from "./signIn.ts"

// The typed HTTP API. Nothing here needs a server, so the web app builds its client from the same value.

/** The first thing wrong with a request, as the field it's in and what's wrong there. */
export const rejected = textRejected("The request", "it doesn't match this call")

/** Answers a request that doesn't decode as `TextRejected`, 422, naming the field. */
export class DecodeErrors extends HttpApiMiddleware.Service<DecodeErrors>()("@tutor/core/api/DecodeErrors", {
  error: Declared.TextRejected
}) {
  static readonly layer = HttpApiMiddleware.layerSchemaErrorTransform(
    DecodeErrors,
    // A response that doesn't encode is our own bug, so it stays an error of ours.
    (error) => Effect.fail(error.kind === "Body" || error.kind === "ResponseHeaders" ? error : rejected(error.cause))
  )
}

/** Holds HTTP callers to the same scopes as MCP ones. */
export class RequireScope extends HttpApiMiddleware.Service<RequireScope, { requires: CurrentPrincipal }>()(
  "@tutor/core/api/RequireScope",
  { error: Declared.ScopeMissing }
) {
  static readonly layer = Layer.succeed(RequireScope, (answer, { endpoint }) =>
    Effect.gen(function* () {
      const needed = Context.get(endpoint.annotations, EndpointScope)
      const { scopes } = yield* CurrentPrincipal
      return yield* covers(scopes, needed) ? answer : Effect.fail(new ScopeMissing({ needed }))
    })
  )
}

export const TutorApi = toHttpApi(apiContracts, {
  decodeErrors: DecodeErrors,
  authorize: RequireScope,
  signedIn: SignedIn,
  visitor: AnyVisitor
})

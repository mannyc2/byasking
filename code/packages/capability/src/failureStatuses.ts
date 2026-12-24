import { SchemaAST } from "effect"
import * as HttpApi from "effect/http-api/HttpApi"
import type * as HttpApiGroup from "effect/http-api/HttpApiGroup"

/** The HTTP status each failure an API's calls declare is answered with, by the failure's tag. */
export const failureStatuses = <ApiId extends string, Groups extends HttpApiGroup.Constraint>(
  api: HttpApi.HttpApi<ApiId, Groups>
): ReadonlyMap<string, number> => {
  const statuses = new Map<string, number>()
  HttpApi.reflect(api, {
    onGroup: () => {},
    onEndpoint: ({ errors }) => {
      for (const [status, schemas] of errors) {
        // A `Schema.TaggedError` is named for its tag.
        for (const { ast } of schemas) statuses.set(SchemaAST.resolveIdentifier(ast) ?? "", status)
      }
    }
  })
  return statuses
}

/** What only the terminal's settings read. */
import { apiQuery } from "@tutor/client/api"
import { Effect, Schema } from "effect"
import { Query } from "effect/ui"
import { Server } from "./config.ts"

/** The website's address, for what only a browser's fresh sign-in may do. */
export class GetSite extends Query.Service<GetSite>()("tutor/tui/GetSite", {
  success: Schema.String,
  staleTime: "1 day"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      Server,
      ({ origin }) =>
        () =>
          Effect.succeed(origin)
    )
  )
}

/**
 * Whether this terminal's sign-in may change the account. Most may not: they can read and record, and the rest is done
 * on the website.
 */
export class GetManages extends apiQuery<GetManages>()("read", "whoami", { staleTime: "5 minutes" }) {}

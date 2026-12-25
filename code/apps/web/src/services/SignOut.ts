import { ApiFailed, asApiFailed } from "@tutor/core/client"
import { Effect } from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"
import { Command } from "effect/ui"
import { keepSignedIn } from "./signedInBefore.ts"

/** Better Auth's own path, beside the API's: it ends the sign-in the cookie holds. */
export const SIGN_OUT_PATH = "/auth/sign-out"

/** Ends the sign-in, and this browser's note of it. The app then loads afresh, signed out. */
export class SignOut extends Command.Service<SignOut>()("tutor/web/SignOut", { error: ApiFailed, mode: "switch" }) {
  static readonly layer = this.toLayer(
    Effect.map(HttpClient.HttpClient, (http) => {
      const request = HttpClientRequest.post(SIGN_OUT_PATH).pipe(HttpClientRequest.bodyJsonUnsafe({}))
      return () =>
        HttpClient.filterStatusOk(http)
          .execute(request)
          .pipe(Effect.andThen(keepSignedIn(false)), asApiFailed)
    })
  )
}

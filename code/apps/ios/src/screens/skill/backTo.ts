/**
 * Back, for a screen that a link may have opened first: one screen back when
 * there is one, else the screen above it in the app (a skill's course), so
 * the back button never does nothing.
 */
import { Effect } from "effect"
import { Command, Router } from "effect/ui"
import { IosRoute } from "../../routes.ts"

export class BackTo extends Command.Service<BackTo>()("tutor/ios/BackTo", {
  args: { route: IosRoute },
  mode: "switch"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      Router.Router,
      (router) =>
        ({ route }: { readonly route: IosRoute }) =>
          router.location().index > 0 ? Effect.asVoid(router.back) : Effect.asVoid(router.replace(route))
    )
  )
}

/** Back, or to `route` when nothing is under this screen. */
export const backTo = (route: IosRoute) => BackTo.make({ route }).pipe(Command.asNoop)

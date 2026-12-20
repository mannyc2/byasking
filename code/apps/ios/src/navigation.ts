/** Moving between screens, as Commands an update runs. */
import { Effect } from "effect"
import { Command, Router } from "effect/ui"
import { IosRoute } from "./routes.ts"

/** Opens `route` on top of this one. */
export const go = (route: IosRoute) => Router.push(IosRoute, route).pipe(Command.asNoop)

/** Opens `route` in place of this one. */
export const swap = (route: IosRoute) => Router.replace(IosRoute, route).pipe(Command.asNoop)

/** Back one screen, as the swipe from the edge does. */
export const goBack = () => Router.Back.make().pipe(Command.asNoop)

/**
 * Opens a tab at `route`: the screens above the first go, and the first
 * becomes `route`. A tab bar never stacks one tab on another.
 */
export class SwitchTab extends Command.Service<SwitchTab>()("tutor/ios/SwitchTab", {
  args: { route: IosRoute },
  mode: "switch"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      Router.Router,
      (router) =>
        ({ route }: { readonly route: IosRoute }) =>
          Effect.gen(function* () {
            const depth = router.location().index
            for (let step = 0; step < depth; step += 1) yield* router.back
            yield* router.replace(route)
          })
    )
  )
}

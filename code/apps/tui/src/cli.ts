#!/usr/bin/env bun
import * as NodeRuntime from "@effect/platform-node/NodeRuntime"
import { Console, Effect, Layer } from "effect"
import { CliError } from "effect/cli"
import { Launcher, runArgs } from "./commands.ts"
import { ApiLive } from "./layers.ts"
import { argv } from "./node.ts"
import { PlatformLive } from "./platform.ts"

const LauncherLive = Layer.effect(
  Launcher,
  Effect.map(Effect.context<Layer.Success<typeof PlatformLive>>(), (platform) => ({
    open: (url, theme) =>
      Effect.flatMap(
        Effect.promise(() => import("./launch.ts")),
        // It reads the same settings that were read to get here, so there's nothing left in them to refuse.
        ({ launch }) => Effect.orDie(Effect.provideContext(launch(url, theme), platform))
      )
  }))
)

runArgs(argv.slice(2)).pipe(
  // @effect-diagnostics-next-line strictEffectProvide:off -- where the command starts
  Effect.provide(Layer.merge(ApiLive, LauncherLive).pipe(Layer.provideMerge(PlatformLive))),
  // A failure is one line, and 1 for the shell. Effect has already shown what's wrong with the arguments.
  // @effect-diagnostics-next-line unstableApiUsage:off -- Effect's command line is still marked unstable
  Effect.tapError((error) => (CliError.isCliError(error) ? Effect.void : Console.error(error.message))),
  NodeRuntime.runMain({ disableErrorReporting: true })
)

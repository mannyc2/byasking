// @effect-diagnostics unstableApiUsage:off -- Effect's child processes are still marked unstable
/** A browser on this computer, for what a terminal can't do itself, such as paying. */
import { Config, Context, Effect, Layer, Option } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

/** The program that hands an address to the learner's browser on each system, with what goes before the address. */
const openers: Readonly<Record<string, readonly [string, ReadonlyArray<string>]>> = {
  darwin: ["open", []],
  linux: ["xdg-open", []],
  freebsd: ["xdg-open", []],
  openbsd: ["xdg-open", []],
  win32: ["rundll32", ["url.dll,FileProtocolHandler"]]
}

/** Only an address on the web is opened, so nothing the server sends can start a program or open a file. */
export const isWebAddress = (url: string): boolean => /^https?:\/\/[^\s]+$/.test(url)

const isSet = (name: string) =>
  Config.String(name).pipe(Config.option, Config.map(Option.exists((value) => value.trim() !== "")))

/** Whether a browser here can show a page: not over SSH, and on Linux and the BSDs only with a screen. */
const canShow = (platform: string) =>
  Effect.gen(function* () {
    if (yield* isSet("SSH_CONNECTION")) return false
    if (platform === "darwin" || platform === "win32") return true
    return (yield* isSet("DISPLAY")) || (yield* isSet("WAYLAND_DISPLAY"))
  }).pipe(Effect.orElseSucceed(() => false))

export class Browser extends Context.Service<
  Browser,
  {
    /** Whether a browser was asked to open `url`. When it wasn't, the screen shows the address to copy. */
    readonly open: (url: string) => Effect.Effect<boolean>
  }
>()("@tutor/tui/browser") {
  static readonly layer = Layer.effect(
    Browser,
    Effect.gen(function* () {
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const platform: string = process.platform
      const opener = (yield* canShow(platform)) ? openers[platform] : undefined
      return {
        open: (url) => {
          if (opener === undefined || !isWebAddress(url)) return Effect.succeed(false)
          const [program, before] = opener
          const command = ChildProcess.make(program, [...before, url], {
            stdin: "ignore",
            stdout: "ignore",
            stderr: "ignore",
            detached: true
          })
          return spawner.exitCode(command).pipe(
            Effect.map((code) => code === 0),
            Effect.orElseSucceed(() => false)
          )
        }
      }
    })
  )
}

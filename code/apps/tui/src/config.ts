// @effect-diagnostics unstableApiUsage:off -- Effect's file system is still marked unstable
/**
 * Where the app talks to, and the few things it keeps on this machine. The
 * ports here say nothing about files: `layerFiles` keeps them in the config
 * directory, and tests keep them in memory.
 */
import { Config, Context, Effect, FileSystem, Layer, Option, Path, Redacted, Ref, Schema } from "effect"

export const DEFAULT_SERVER = "https://tutor.byasking.com"

/** The name this program goes by to the server, and in the config directory. */
export const APP_NAME = "byasking"

/** An address the app would send a token to: HTTPS, or plain HTTP to this machine alone. */
export const serverOrigin = (address: string): Option.Option<string> => {
  if (!URL.canParse(address)) return Option.none()
  const { hostname, origin, protocol } = new URL(address)
  const here = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]"
  return protocol === "https:" || (protocol === "http:" && here) ? Option.some(origin) : Option.none()
}

export class BadServer extends Schema.TaggedError<BadServer, { readonly brand: unique symbol }>()("BadServer", {
  address: Schema.String
}) {
  override get message() {
    return `${this.address} can't be used as the tutor's address. Set TUTOR_URL to one that starts with https://.`
  }
}

/** The tutor's server, as an origin with no path: `TUTOR_URL`, or the real one. */
export class Server extends Context.Service<Server, { readonly origin: string; readonly socketOrigin: string }>()(
  "@tutor/tui/config/Server"
) {
  static readonly layerAt = (origin: string) =>
    Layer.succeed(Server, { origin, socketOrigin: origin.replace(/^http/, "ws") })

  static readonly layer = Layer.unwrap(
    Effect.gen(function* () {
      const address = yield* Config.String("TUTOR_URL").pipe(Config.withDefault(DEFAULT_SERVER))
      return yield* Option.match(serverOrigin(address), {
        onNone: () => Effect.fail(new BadServer({ address })),
        onSome: (origin) => Effect.succeed(Server.layerAt(origin))
      })
    })
  )
}

/** A token from the environment, which goes before a saved one and is never saved. */
export const tokenFromEnvironment = Config.Redacted("TUTOR_TOKEN").pipe(
  Config.option,
  Config.map(Option.filter((token) => Redacted.value(token).trim() !== ""))
)

export class NotKept extends Schema.TaggedError<NotKept, { readonly brand: unique symbol }>()("NotKept", {
  file: Schema.String
}) {
  override get message() {
    return `${this.file} couldn't be saved. Check that you can write to it.`
  }
}

/** Small files only the learner can read. One that can't be read counts as not there. */
export class KeptFiles extends Context.Service<
  KeptFiles,
  {
    readonly pathOf: (name: string) => string
    readonly read: (name: string) => Effect.Effect<Option.Option<string>>
    readonly write: (name: string, text: string) => Effect.Effect<void, NotKept>
    readonly remove: (name: string) => Effect.Effect<void, NotKept>
  }
>()("@tutor/tui/config/KeptFiles") {
  static readonly layerMemory = (files: Readonly<Record<string, string>> = {}) =>
    Layer.effect(
      KeptFiles,
      Effect.map(Ref.make(new Map(Object.entries(files))), (kept) => ({
        pathOf: (name) => name,
        read: (name) => Effect.map(Ref.get(kept), (all) => Option.fromUndefinedOr(all.get(name))),
        write: (name, text) => Ref.update(kept, (all) => new Map(all).set(name, text)),
        remove: (name) => Ref.update(kept, (all) => new Map([...all].filter(([each]) => each !== name)))
      }))
    )

  /** In `directory`. A file is written beside the old one and takes its place, so it's never half there. */
  static readonly layerIn = (directory: string) =>
    Layer.effect(
      KeptFiles,
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const pathOf = (name: string) => path.join(directory, name)
        return {
          pathOf,
          read: (name) => Effect.option(fs.readFileString(pathOf(name))),
          write: Effect.fn("KeptFiles.write")(
            function* (name, text) {
              const beside = pathOf(`${name}.new`)
              yield* fs.makeDirectory(directory, { recursive: true, mode: 0o700 })
              // A file left from a run that stopped would keep its own permissions, so it goes first.
              yield* fs.remove(beside, { force: true })
              yield* fs.writeFileString(beside, text, { mode: 0o600 })
              yield* fs.rename(beside, pathOf(name))
            },
            (effect, name) => Effect.mapError(effect, () => new NotKept({ file: pathOf(name) }))
          ),
          remove: (name) =>
            Effect.mapError(fs.remove(pathOf(name), { force: true }), () => new NotKept({ file: pathOf(name) }))
        }
      })
    )

  /** `$XDG_CONFIG_HOME/byasking`, which is `~/.config/byasking` unless it's set. */
  static readonly layer = Layer.unwrap(
    Effect.gen(function* () {
      const path = yield* Path.Path
      const home = Config.String("HOME").pipe(Config.orElse(() => Config.String("USERPROFILE")))
      const config = yield* Config.String("XDG_CONFIG_HOME").pipe(
        Config.orElse(() => Config.map(home, (directory) => path.join(directory, ".config")))
      )
      return KeptFiles.layerIn(path.join(config, APP_NAME))
    })
  )
}

/** One kept file as a value. Anything in it that doesn't read is as good as nothing there. */
export const keptJson = <A, I>(name: string, schema: Schema.Codec<A, I>, empty: A) => {
  const json = Schema.fromJsonString(schema)
  const decode = Schema.decodeUnknownOption(json)
  return {
    read: Effect.flatMap(KeptFiles, (files) =>
      Effect.map(files.read(name), (text) => Option.getOrElse(Option.flatMap(text, decode), () => empty))
    ),
    write: (value: A) =>
      Effect.flatMap(KeptFiles, (files) =>
        Effect.flatMap(Effect.orDie(Schema.encodeEffect(json)(value)), (text) => files.write(name, text))
      )
  }
}

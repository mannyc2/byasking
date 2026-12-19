import { Context, Effect, Layer, Option, Queue, Schema, Stream } from "effect"
import { CvdMode, SurfaceId, ThemeName } from "./surfaces.ts"

export const FrameConfig = Schema.Struct({
  exhibit: Schema.String,
  surface: SurfaceId,
  theme: ThemeName,
  cvd: CvdMode,
  reducedMotion: Schema.Boolean,
  showParts: Schema.Boolean,
  matrix: Schema.Boolean,
  state: Schema.String,
  variants: Schema.Record(Schema.String, Schema.String)
})
export type FrameConfig = typeof FrameConfig.Type

/** What pressing something inside an exhibit changes: its state, its variants, or both. */
export const SyncChange = Schema.Struct({
  state: Schema.optional(Schema.String),
  variants: Schema.optional(Schema.Record(Schema.String, Schema.String))
})
export type SyncChange = typeof SyncChange.Type

/** A change on its way from a frame to the gallery around it, which then shows it in every other frame. */
export const SyncPayload = Schema.Struct({
  kind: Schema.Literal("tutor-gallery-sync"),
  exhibit: Schema.String,
  ...SyncChange.fields
})
export type SyncPayload = typeof SyncPayload.Type

const decodeSurface = Schema.decodeUnknownOption(SurfaceId)
const decodeTheme = Schema.decodeUnknownOption(ThemeName)
const decodeCvd = Schema.decodeUnknownOption(CvdMode)
const decodeSync = Schema.decodeUnknownOption(SyncPayload)

export const encodeFrameHash = (config: FrameConfig): string => {
  const params = new URLSearchParams()
  params.set("exhibit", config.exhibit)
  params.set("surface", config.surface)
  params.set("theme", config.theme)
  if (config.cvd !== "none") params.set("cvd", config.cvd)
  if (config.reducedMotion) params.set("motion", "reduce")
  if (config.showParts) params.set("parts", "1")
  if (config.matrix) params.set("matrix", "1")
  params.set("state", config.state)
  for (const [key, value] of Object.entries(config.variants).sort(([a], [b]) => a.localeCompare(b))) {
    params.set(`v_${key}`, value)
  }
  return `#${params.toString()}`
}

export const decodeFrameHash = (rawHash: string, fallbackExhibit: string): FrameConfig => {
  const cleaned = rawHash.startsWith("#") ? rawHash.slice(1) : rawHash
  const params = new URLSearchParams(cleaned)
  const variants: Record<string, string> = {}
  params.forEach((value, key) => {
    if (key.startsWith("v_") && key.length > 2) variants[key.slice(2)] = value
  })
  return {
    exhibit: params.get("exhibit") ?? fallbackExhibit,
    surface: Option.getOrElse(decodeSurface(params.get("surface")), () => "web-desktop" as const),
    theme: Option.getOrElse(decodeTheme(params.get("theme")), () => "light" as const),
    cvd: Option.getOrElse(decodeCvd(params.get("cvd")), () => "none" as const),
    reducedMotion: params.get("motion") === "reduce",
    showParts: params.get("parts") === "1",
    matrix: params.get("matrix") === "1",
    state: params.get("state") ?? "",
    variants
  }
}

export const frameUrl = (config: FrameConfig): string => `/frame.html${encodeFrameHash(config)}`

export class GalleryBridge extends Context.Service<
  GalleryBridge,
  {
    readonly incomingSync: Stream.Stream<SyncPayload>
    readonly hashChanges: Stream.Stream<string>
    readonly currentHash: Effect.Effect<string>
    readonly emitSync: (payload: SyncPayload) => Effect.Effect<void>
  }
>()("@tutor/gallery/core/protocol/GalleryBridge") {
  static readonly layerTest = Layer.succeed(this, {
    incomingSync: Stream.empty,
    hashChanges: Stream.empty,
    currentHash: Effect.succeed(""),
    emitSync: () => Effect.void
  })

  static readonly layerBrowser = Layer.succeed(this, {
    incomingSync: Stream.callback<SyncPayload>((queue) =>
      Effect.acquireRelease(
        Effect.sync(() => {
          const onMessage = (event: MessageEvent) => {
            if (event.origin !== globalThis.location.origin) return
            const parsed = decodeSync(event.data)
            if (Option.isSome(parsed)) Queue.offerUnsafe(queue, parsed.value)
          }
          globalThis.addEventListener("message", onMessage)
          return onMessage
        }),
        (onMessage) => Effect.sync(() => globalThis.removeEventListener("message", onMessage))
      )
    ),
    hashChanges: Stream.callback<string>((queue) =>
      Effect.acquireRelease(
        Effect.sync(() => {
          const onHash = () => Queue.offerUnsafe(queue, globalThis.location.hash)
          globalThis.addEventListener("hashchange", onHash)
          return onHash
        }),
        (onHash) => Effect.sync(() => globalThis.removeEventListener("hashchange", onHash))
      )
    ),
    currentHash: Effect.sync(() => globalThis.location.hash),
    emitSync: (payload) =>
      Effect.sync(() => {
        // A page that isn't framed is its own parent.
        if (window.parent !== window) window.parent.postMessage(payload, window.location.origin)
      })
  })
}

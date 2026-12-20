/** The same words in the same voice are read once. After that they come from here, and cost nothing. */
import { Cache, Context, Effect, Layer, MutableHashMap, Option } from "effect"
import { Digest } from "effect/crypto"
import type { PlaybackPace } from "../clock/schema.ts"
import { type NarrationError, type NarrationRequest, type NarrationTrack, Narrator } from "./port.ts"

/** What's read aloud: one space where there were many, and a citation without its brackets. A caption has a line. */
export const spokenText = (captions: ReadonlyArray<string>): string =>
  captions
    .map((caption) =>
      caption
        .normalize("NFC")
        .replace(/\[\[|\]\]/gu, "")
        .replace(/\s+/gu, " ")
        .trim()
    )
    .filter((caption) => caption !== "")
    .join("\n")

export interface SpokenAs {
  readonly text: string
  /** Everything else that changes the sound: the provider, its model and the voice. */
  readonly voiceId: string
  readonly pace: PlaybackPace
}

/** A key the same words always have, on any machine: a SHA-256 over the words, the voice and the pace. */
export const narrationKey = Effect.fn("narrationKey")(function* ({ pace, text, voiceId }: SpokenAs) {
  const digest = yield* Digest.Digest
  return yield* digest.digestHex(Digest.sha256, new TextEncoder().encode([voiceId, pace, text].join("\0")))
})

/**
 * Where tracks are kept. A store that can't be read has nothing and one that can't be written keeps nothing: that
 * costs another reading, and never the beat.
 */
export class NarrationCache extends Context.Service<
  NarrationCache,
  {
    readonly get: (key: string) => Effect.Effect<Option.Option<NarrationTrack>>
    readonly set: (key: string, track: NarrationTrack) => Effect.Effect<void>
  }
>()("@tutor/media/narration/cache/NarrationCache") {
  /** Keeps the last so many in memory. A minute of sound is about a megabyte. */
  static readonly layerMemory = ({ capacity = 64 }: { readonly capacity?: number } = {}) =>
    Layer.sync(NarrationCache, () => {
      const tracks = MutableHashMap.empty<string, NarrationTrack>()
      const keep = (key: string, track: NarrationTrack) => {
        // Put back at the end, so the first one is always the one nobody has asked for in the longest time.
        MutableHashMap.remove(tracks, key)
        MutableHashMap.set(tracks, key, track)
        for (const oldest of MutableHashMap.keys(tracks)) {
          if (MutableHashMap.size(tracks) <= capacity) break
          MutableHashMap.remove(tracks, oldest)
        }
      }
      return NarrationCache.of({
        get: (key) =>
          Effect.sync(() => {
            const track = MutableHashMap.get(tracks, key)
            if (Option.isSome(track)) keep(key, track.value)
            return track
          }),
        set: (key, track) => Effect.sync(() => keep(key, track))
      })
    })
}

export type Recording = Omit<NarrationTrack, "cacheKey">

export interface Voice {
  readonly provider: string
  /** The voice with its provider and model, since two providers can have a voice of the same name. */
  readonly nameOf: (voiceId: string) => string
  readonly record: (
    request: NarrationRequest,
    spoken: { readonly text: string; readonly pace: PlaybackPace }
  ) => Effect.Effect<Recording, NarrationError>
}

/** Enough for every beat of a class being opened at once. */
const MOST_AT_ONCE = 256

/** A narrator that asks its provider once for each thing it's given to read, even when two ask at the same moment. */
export const makeNarrator = Effect.fn("makeNarrator")(function* ({ nameOf, provider, record }: Voice) {
  const digest = yield* Digest.Digest
  const cache = yield* NarrationCache
  const readings = yield* Cache.makeWith(
    Effect.fnUntraced(function* ({ key, pace, request, text }: Reading) {
      const kept = yield* cache.get(key)
      if (Option.isSome(kept)) return kept.value
      const track: NarrationTrack = { ...(yield* record(request, { text, pace })), cacheKey: key }
      yield* cache.set(key, track)
      return track
    }),
    // It only joins those who ask at once. What's been read is the cache's to keep.
    { capacity: MOST_AT_ONCE, timeToLive: () => 0 }
  )
  return Narrator.of({
    provider,
    synthesize: Effect.fn("Narrator.synthesize")(function* (request: NarrationRequest) {
      const { captions, pace = 1, voiceId } = request
      const text = spokenText(captions)
      const key = yield* narrationKey({ text, voiceId: nameOf(voiceId), pace }).pipe(
        Effect.provideService(Digest.Digest, digest)
      )
      return yield* Cache.get(readings, { key, pace, request, text })
    })
  })
})

interface Reading {
  readonly key: string
  readonly text: string
  readonly pace: PlaybackPace
  readonly request: NarrationRequest
}

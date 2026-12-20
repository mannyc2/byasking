/**
 * Who can read aloud. Each adapter is a `Narrator` behind the same cache, so which one it is shows only in how it
 * sounds. `SilentClockNarrator` is the one that's always there: no sound, and the words at reading pace.
 */
import { motion } from "@tutor/design-system/tokens"
import { Config, Effect, Layer, Redacted, Result, Schema } from "effect"
import { Base64 } from "effect/encoding"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { alignAudioTimings, estimateWordTimings, fitTimings, lengthOf, type SpokenWord } from "../clock/timings.ts"
import { makeNarrator, narrationKey, type Recording, spokenText } from "./cache.ts"
import { type ApiKey, askVoice, type VoiceLimits, type VoiceReader } from "./http.ts"
import { mp3DurationMs } from "./mp3.ts"
import { type NarrationRequest, Narrator, NarrationUnavailable } from "./port.ts"

const MP3 = "audio/mpeg"

/** No sound and nothing to pay for. A request's pace sets how fast its words come. */
export const SilentClockNarrator = {
  layer: Layer.effect(
    Narrator,
    Effect.gen(function* () {
      const services = yield* Effect.context<Effect.Services<ReturnType<typeof narrationKey>>>()
      return Narrator.of({
        provider: "Silence",
        synthesize: Effect.fn("SilentClockNarrator.synthesize")(function* ({ captions, pace = 1, voiceId }) {
          const wordTimings = estimateWordTimings(captions, motion.readingWpm * pace)
          const spoken = { text: spokenText(captions), voiceId: `silent/${voiceId}`, pace }
          const cacheKey = yield* narrationKey(spoken).pipe(Effect.provide(services))
          return { durationMs: lengthOf(wordTimings), wordTimings, cacheKey }
        })
      })
    })
  )
}

/** The sound as bytes, or none for text that isn't base64, which counts as no MP3. */
const soundOf = (base64: string): Uint8Array => Result.getOrElse(Base64.decode(base64), () => new Uint8Array())

/** A voice that sends only sound: its length is counted, and the words are fitted to it. */
const fromSound = Effect.fnUntraced(function* (provider: string, { captions }: NarrationRequest, sound: Uint8Array) {
  const durationMs = mp3DurationMs(sound)
  if (durationMs === 0) return yield* new NarrationUnavailable({ provider, reason: "badReply", detail: "NotMp3" })
  const recording: Recording = {
    audioBase64: Base64.encode(sound),
    mimeType: MP3,
    durationMs,
    wordTimings: fitTimings(estimateWordTimings(captions), durationMs)
  }
  return recording
})

interface HttpVoice {
  readonly limits: VoiceLimits
  readonly nameOf: (voiceId: string) => string
  readonly ask: (voiceId: string, spoken: { readonly text: string; readonly pace: number }) => Request
  readonly read: (response: Response, request: NarrationRequest) => ReturnType<VoiceReader<Recording>>
}
type Request = HttpClientRequest.HttpClientRequest
type Response = HttpClientResponse.HttpClientResponse

const httpNarrator = Effect.fnUntraced(function* ({ ask, limits, nameOf, read }: HttpVoice) {
  const http = yield* HttpClient.HttpClient
  return yield* makeNarrator({
    provider: limits.provider,
    nameOf,
    record: (request, spoken) =>
      askVoice(limits, spoken.text, ask(request.voiceId, spoken), (response) => read(response, request)).pipe(
        Effect.provideService(HttpClient.HttpClient, http)
      )
  })
})

export interface OpenAiTtsOptions {
  readonly apiKey?: ApiKey
  readonly model?: Config.Config<string>
}
/**
 * OpenAI's speech endpoint. It sends no word times, so they're estimated over the length of the sound.
 *
 * OpenAI shuts `tts-1`, `tts-1-hd` and `gpt-4o-mini-tts` down on 6 January 2027, with no other model on this endpoint.
 * Choose ElevenLabs for anything that has to work after that. `OPENAI_TTS_MODEL` names another model if one comes.
 */
export const OpenAiTtsNarrator = {
  layer: ({
    apiKey = Config.Redacted("OPENAI_API_KEY"),
    model = Config.String("OPENAI_TTS_MODEL").pipe(Config.withDefault("gpt-4o-mini-tts"))
  }: OpenAiTtsOptions = {}) =>
    Layer.effect(
      Narrator,
      Effect.gen(function* () {
        const key = yield* apiKey
        const modelName = yield* model
        const limits: VoiceLimits = { provider: "OpenAI", longest: 4096 }
        return yield* httpNarrator({
          limits,
          nameOf: (voiceId) => `openai/${modelName}/${voiceId}`,
          ask: (voice, { pace: speed, text: input }) =>
            HttpClientRequest.post("https://api.openai.com/v1/audio/speech").pipe(
              HttpClientRequest.bearerToken(key),
              HttpClientRequest.bodyJsonUnsafe({ model: modelName, voice, input, response_format: "mp3", speed })
            ),
          read: ({ arrayBuffer }, request) =>
            Effect.flatMap(arrayBuffer, (sound) => fromSound(limits.provider, request, new Uint8Array(sound)))
        })
      })
    )
}

const CloudflareSpeech = Schema.Struct({ result: Schema.Struct({ audio: Schema.String }) })

export interface CloudflareAiTtsOptions {
  readonly apiToken?: ApiKey
  readonly accountId?: Config.Config<string>
  readonly model?: string
}
/** Workers AI over its REST API, with Deepgram's Aura. It has one speed and sends no word times. */
export const CloudflareAiTtsNarrator = {
  layer: ({
    accountId = Config.String("CLOUDFLARE_ACCOUNT_ID"),
    apiToken = Config.Redacted("CLOUDFLARE_API_TOKEN"),
    model = "@cf/deepgram/aura-1"
  }: CloudflareAiTtsOptions = {}) =>
    Layer.effect(
      Narrator,
      Effect.gen(function* () {
        const token = yield* apiToken
        const account = encodeURIComponent(yield* accountId)
        const limits: VoiceLimits = { provider: "Cloudflare Workers AI", longest: 2000 }
        return yield* httpNarrator({
          limits,
          nameOf: (voiceId) => `cloudflare/${model}/${voiceId}`,
          ask: (speaker, { text }) =>
            HttpClientRequest.post(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${model}`).pipe(
              HttpClientRequest.bearerToken(token),
              HttpClientRequest.bodyJsonUnsafe({ text, speaker, encoding: "mp3" })
            ),
          read: Effect.fnUntraced(function* (response, request) {
            // The same model can answer with the sound, or with JSON that holds it.
            const sound = (response.headers["content-type"] ?? "").includes("json")
              ? soundOf((yield* HttpClientResponse.schemaBodyJson(CloudflareSpeech)(response)).result.audio)
              : new Uint8Array(yield* response.arrayBuffer)
            return yield* fromSound(limits.provider, request, sound)
          })
        })
      })
    )
}

const Seconds = Schema.Array(Schema.Finite)
const Alignment = Schema.Struct({
  characters: Schema.Array(Schema.String),
  character_start_times_seconds: Seconds,
  character_end_times_seconds: Seconds
})
const ElevenLabsSpeech = Schema.Struct({
  audio_base64: Schema.String,
  alignment: Schema.optionalKey(Schema.NullOr(Alignment))
})

/** ElevenLabs times each character. A word runs from its first to its last. */
const spokenWordsOf = (alignment: typeof Alignment.Type): ReadonlyArray<SpokenWord> => {
  const { character_end_times_seconds: ends, character_start_times_seconds: starts, characters } = alignment
  const words: Array<SpokenWord> = []
  let inWord = false
  characters.forEach((character, i) => {
    const before = inWord ? words.pop() : undefined
    inWord = character.trim() !== ""
    const endMs = (ends[i] ?? 0) * 1000
    if (!inWord) words.push(...(before === undefined ? [] : [before]))
    else if (before === undefined) words.push({ word: character, startMs: (starts[i] ?? 0) * 1000, endMs })
    else words.push({ ...before, word: before.word + character, endMs })
  })
  return words
}

/** ElevenLabs takes no speed outside these. The player makes up the rest. */
const speeds = { least: 0.7, most: 1.2 }

export interface ElevenLabsOptions {
  readonly apiKey?: ApiKey
  readonly model?: string
}
/** ElevenLabs, which times every character it says. So the words on the stage come exactly when they're heard. */
export const ElevenLabsNarrator = {
  layer: ({
    apiKey = Config.Redacted("ELEVENLABS_API_KEY"),
    model = "eleven_multilingual_v2"
  }: ElevenLabsOptions = {}) =>
    Layer.effect(
      Narrator,
      Effect.gen(function* () {
        const key = yield* apiKey
        const limits: VoiceLimits = { provider: "ElevenLabs", longest: 10_000 }
        return yield* httpNarrator({
          limits,
          nameOf: (voiceId) => `elevenlabs/${model}/${voiceId}`,
          ask: (voiceId, { pace, text }) => {
            const speed = Math.min(Math.max(pace, speeds.least), speeds.most)
            const voice = encodeURIComponent(voiceId)
            return HttpClientRequest.post(`https://api.elevenlabs.io/v1/text-to-speech/${voice}/with-timestamps`).pipe(
              HttpClientRequest.setUrlParam("output_format", "mp3_44100_128"),
              HttpClientRequest.setHeader("xi-api-key", Redacted.value(key)),
              HttpClientRequest.bodyJsonUnsafe({ text, model_id: model, voice_settings: { speed } })
            )
          },
          read: Effect.fnUntraced(function* (response, request) {
            const { alignment, audio_base64 } = yield* HttpClientResponse.schemaBodyJson(ElevenLabsSpeech)(response)
            const recording = yield* fromSound(limits.provider, request, soundOf(audio_base64))
            if (alignment === undefined || alignment === null) return recording
            return { ...recording, wordTimings: alignAudioTimings(request.captions, spokenWordsOf(alignment)) }
          })
        })
      })
    )
}

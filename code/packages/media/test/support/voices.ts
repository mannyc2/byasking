import { createHash } from "node:crypto"
import { ConfigProvider, Effect, Layer } from "effect"
import { Digest } from "effect/crypto"
import { Base64 } from "effect/encoding"
import { HttpClient, HttpClientResponse } from "effect/http"
import { NarrationCache, type Narrator } from "../../src/index.ts"

export interface Sent {
  readonly url: string
  readonly headers: Headers
  readonly body: unknown
}

/** An HttpClient that answers from a function and remembers what it was asked. */
export const fakeHttp = (answer: (tries: number) => Response | Effect.Effect<Response>) => {
  const requests: Array<Sent> = []
  const layer = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) =>
      Effect.suspend(() => {
        const body = request.body._tag === "Uint8Array" ? JSON.parse(new TextDecoder().decode(request.body.body)) : null
        requests.push({ url: url.toString(), headers: new Headers(request.headers), body })
        const said = answer(requests.length)
        return Effect.map(Effect.isEffect(said) ? said : Effect.succeed(said), (response) =>
          HttpClientResponse.fromWeb(request, response)
        )
      })
    )
  )
  return { layer, requests }
}

/** An MP3 of so many frames, each 1152 samples at 44.1 kHz and 128 kbit/s: 417 bytes and 26.12 ms. */
export const mp3 = (frames: number, { tag = 0 }: { readonly tag?: number } = {}): Uint8Array<ArrayBuffer> => {
  const sound = new Uint8Array((tag === 0 ? 0 : 10 + tag) + frames * 417)
  // A tag's length is four bytes of seven bits, and its body here looks like frames.
  if (tag > 0) sound.fill(0xff).set([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, tag >> 7, tag & 0x7f])
  for (let i = 0; i < frames; i++) sound.set([0xff, 0xfb, 0x90, 0], (tag === 0 ? 0 : 10 + tag) + i * 417)
  return sound
}
export const soundReply = (frames: number) => new Response(mp3(frames), { headers: { "content-type": "audio/mpeg" } })
export const base64Mp3 = (frames: number) => Base64.encode(mp3(frames))

const keys = ConfigProvider.layer(
  ConfigProvider.fromUnknown({
    OPENAI_API_KEY: "sk-secret",
    ELEVENLABS_API_KEY: "el-secret",
    CLOUDFLARE_API_TOKEN: "cf-secret",
    CLOUDFLARE_ACCOUNT_ID: "acc"
  })
)

/** The same digest with no promise in it, so the test clock can't run ahead of a request that's about to be made. */
const sha256 = (data: Uint8Array) => createHash("sha256").update(data)
const digest = Layer.succeed(Digest.Digest, {
  digest: (_, data) => Effect.sync(() => new Uint8Array(sha256(data).digest())),
  digestHex: (_, data) => Effect.sync(() => sha256(data).digest("hex"))
})

/** A voice over a fake HTTP client, with a cache of its own. */
export const withVoice = <E, R>(voice: Layer.Layer<Narrator, E, R>, http: Layer.Layer<HttpClient.HttpClient>) =>
  voice.pipe(Layer.provide([http, NarrationCache.layerMemory(), digest, keys]))

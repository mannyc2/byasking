import { Effect, Layer } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"

export interface Sent {
  readonly url: string
  readonly headers: Headers
  readonly body: string
}

/** An HttpClient that answers from a function, given which request it is from 1, and remembers what it was asked. */
export const fakeHttp = (answer: (request: Request, nth: number) => Response | Effect.Effect<Response>) => {
  const requests: Array<Sent> = []
  const layer = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) =>
      Effect.suspend(() => {
        const body = request.body._tag === "Uint8Array" ? new TextDecoder().decode(request.body.body) : ""
        const headers = new Headers(request.headers)
        requests.push({ url: url.toString(), headers, body })
        const said = answer(new Request(url, { method: request.method, headers }), requests.length)
        return Effect.map(Effect.isEffect(said) ? said : Effect.succeed(said), (response) =>
          HttpClientResponse.fromWeb(request, response)
        )
      })
    )
  )
  return { layer, requests }
}

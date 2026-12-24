import { bookmarked } from "@tutor/client/bookmark"
import { Effect, Layer } from "effect"
import { HttpClient } from "effect/http"

/** The platform's HttpClient with the D1 bookmark. Only a path on the page's own origin starts with `/api/`. */
export const layerBookmarkedHttp = Layer.effect(
  HttpClient.HttpClient,
  Effect.flatMap(HttpClient.HttpClient, (client) => bookmarked(client, (url) => url.startsWith("/api/")))
)

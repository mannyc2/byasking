import { DateTime, Effect, Layer } from "effect"
import { Router } from "effect/ui"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { App } from "../../src/App.ts"
import { AppRoute } from "../../src/routes.ts"
import { Bookmark, BOOKMARK_HEADER, layerBookmarkedHttp } from "../../src/services/Bookmark.ts"
import { type Answer, answersFor, fakeApi } from "./api.ts"
import { type FakeSocket, fakeSockets } from "./sockets.ts"

export const BOOKMARK = "00000001-0000000a"

interface Visit {
  /** Who is signed in, or `null` for nobody. */
  readonly email?: string | null
  /** The agents connected. The test may add to the array later. */
  readonly agents?: ReadonlyArray<string>
  /** Answers that replace the usual ones, by path. The test may change them later. */
  readonly answers?: Record<string, Answer>
  readonly dialled?: (socket: FakeSocket) => void
}

/** What main.ts provides, with a Router in memory, a fake API behind the app's own HttpClient, and scripted sockets. */
export const open = (url: string, { agents, answers = {}, dialled, email = "ada@example.com" }: Visit = {}) => {
  const usual = answersFor(email, agents)
  const api = fakeApi((requested, method, body) => {
    const special = answers[requested.pathname]
    if (special !== undefined) return special(method, body)
    const answer = usual(requested)
    answer.headers.set(BOOKMARK_HEADER, BOOKMARK)
    return answer
  })
  const { layer: socketLayer, sockets } = fakeSockets(dialled)
  const layer = Layer.mergeAll(
    Router.memory({ routes: AppRoute, url }),
    layerBookmarkedHttp.pipe(
      Layer.provide([api.layer, Bookmark.layer(() => ({ getItem: () => null, setItem: () => {} }))])
    ),
    socketLayer,
    DateTime.layerCurrentZoneNamed("Europe/Athens")
  ).pipe(Layer.provideMerge(TestHost.layer()))
  return { api, sockets, layer }
}

export const openApp = HtmlPlay.make(App, Router.props(AppRoute))
export const goTo = (route: AppRoute) => Effect.flatMap(Router.Router, (router) => router.push(route))

/** Two hours after the first of the fake API's reviews came due, the same day in Athens. */
export const morning = Date.UTC(2026, 11, 19, 9)

export const button = (name: string) => HtmlLocator.role("button", { name })
export const heading = (name: string) => HtmlLocator.role("heading", { name })
export const link = (name: string) => HtmlLocator.role("link", { name })
export const dialog = (name: string) => HtmlLocator.role("dialog", { name })
/** In the page, and not in the shell around it. */
export const inPage = (locator: Locator.Locator) => Locator.inside(HtmlLocator.role("main"), locator)

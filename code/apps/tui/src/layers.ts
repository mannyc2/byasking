/** What the app runs on. `Platform` is everything from outside, so a test gives its own and keeps the rest. */
import { FollowLink } from "@tutor/design-system/tui"
import { Layer } from "effect"
import { RouterStack } from "effect/ui"
import { AccountLive } from "./account.ts"
import { AccountApi } from "./accountApi.ts"
import { TutorTuiApi } from "./api.ts"
import { Auth, CredentialStore } from "./auth.ts"
import { SaveExport } from "./exportData.ts"
import { layerTutorHttp } from "./http.ts"
import { SessionLive } from "./live.ts"
import { CurrentLook, GetLook, KeepLook, type Theme } from "./look.ts"
import { GetMarks, KeepMarks } from "./marks.ts"
import { QueriesLive } from "./queries.ts"
import { TuiRoute } from "./routes.ts"
import { SessionWritesLive } from "./session/commands.ts"
import { SettingsApi } from "./settingsApi.ts"
import { SettingsLive } from "./settings.ts"
import { ShareApi, ShareLive } from "./share.ts"
import { SignInLive } from "./signIn.ts"
import { HostedTutor } from "./turn.ts"
import { WritesLive } from "./writes.ts"

/** Who is signed in, over a kept token or the environment's. */
export const AuthLive = Auth.layer.pipe(Layer.provideMerge(CredentialStore.layer))

/** The tutor's server, with the learner's token on every call. */
export const ApiLive = TutorTuiApi.layerHttp.pipe(Layer.provide(layerTutorHttp), Layer.provideMerge(AuthLive))

const servicesLive = (theme: Theme | undefined) =>
  Layer.mergeAll(SettingsApi.layerHttp, AccountApi.layerHttp, ShareApi.layerHttp, HostedTutor.layerHttp).pipe(
    Layer.provide(layerTutorHttp),
    Layer.provideMerge(ApiLive),
    Layer.provideMerge(CurrentLook.layerWith(theme))
  )

/** Everything the screens read, write and open, starting at `url`, in `theme` for this run if one was asked for. */
export const appLayer = (url: string, theme?: Theme) =>
  Layer.mergeAll(
    QueriesLive,
    WritesLive,
    SettingsLive,
    AccountLive,
    ShareLive,
    SignInLive,
    SessionWritesLive,
    SessionLive.layer,
    SaveExport.layer,
    GetLook.layer,
    KeepLook.layer,
    GetMarks.layer,
    KeepMarks.layer,
    FollowLink.layer
  ).pipe(Layer.provideMerge(servicesLive(theme)), Layer.provideMerge(RouterStack.layer({ routes: TuiRoute, url })))

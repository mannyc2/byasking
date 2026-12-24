/** What the app runs on. `Platform` is everything from outside, so a test gives its own and keeps the rest. */
import { ApiClient } from "@tutor/core/client"
import { FollowLink } from "@tutor/design-system/tui"
import { Layer } from "effect"
import { RouterStack } from "effect/ui"
import { AccountLive } from "./account.ts"
import { CatalogueLive, LevelsLive } from "@tutor/client/courses"
import { GetHistory, ReadsLive } from "@tutor/client/reads"
import { SettingsLive } from "@tutor/client/settings"
import { RemoveOwnNode, SendAnswer, SendSteer, SessionLive } from "@tutor/client/stage"
import { Auth, CredentialStore } from "./auth.ts"
import { SaveExport } from "./exportData.ts"
import { layerTutorHttp } from "./http.ts"
import { SessionFeedLive } from "./live.ts"
import { CurrentLook, GetLook, KeepLook, type Theme } from "./look.ts"
import { GetMarks, KeepMarks } from "./marks.ts"
import { TextsLive } from "./queries.ts"
import { TuiRoute } from "./routes.ts"
import { GetManages, GetSite } from "./settings.ts"
import { ShareLive } from "./share.ts"
import { SignInLive } from "./signIn.ts"
import { OpenSite } from "./screens/OnTheWeb.ts"
import { HostedTutor } from "./turn.ts"

/** Who is signed in, over a kept token or the environment's. */
export const AuthLive = Auth.layer.pipe(Layer.provideMerge(CredentialStore.layer))

/** The tutor's server, with the learner's token on every call. */
export const ApiLive = HostedTutor.layer.pipe(
  Layer.provideMerge(ApiClient.layer),
  Layer.provide(layerTutorHttp),
  Layer.provideMerge(AuthLive)
)

const servicesLive = (theme: Theme | undefined) => Layer.merge(ApiLive, CurrentLook.layerWith(theme))

/** Everything the screens read, write and open, starting at `url`, in `theme` for this run if one was asked for. */
export const appLayer = (url: string, theme?: Theme) =>
  Layer.mergeAll(
    ReadsLive,
    GetHistory.layer,
    CatalogueLive,
    LevelsLive,
    SettingsLive,
    TextsLive,
    GetSite.layer,
    GetManages.layer,
    AccountLive,
    ShareLive,
    SignInLive,
    Layer.mergeAll(SessionLive.layer, SendAnswer.layer, SendSteer.layer, RemoveOwnNode.layer).pipe(
      Layer.provide(SessionFeedLive)
    ),
    SaveExport.layer,
    GetLook.layer,
    KeepLook.layer,
    GetMarks.layer,
    KeepMarks.layer,
    FollowLink.layer,
    OpenSite.layer
  ).pipe(Layer.provideMerge(servicesLive(theme)), Layer.provideMerge(RouterStack.layer({ routes: TuiRoute, url })))

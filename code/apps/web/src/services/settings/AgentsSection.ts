import { AgentsMessage, agentsLogic, agentsParts } from "@tutor/client/settingsAccess"
import { ConnectedAgents } from "@tutor/ui/account/web"
import { Component } from "effect/ui"
import { Html } from "effect/ui/html"
import { SettingsLive } from "../live.ts"
import { host, Loaded } from "./common.ts"

export const AgentsSection = Html.component(agentsLogic(host))
  .make({
    view: (h, model) =>
      Loaded(
        h,
        h.queries.grants,
        { what: "your agents", tab: "connections", onRetry: AgentsMessage.PressedRetry() },
        (list) => ConnectedAgents(h, agentsParts(model, h.props.now, list))
      )
  })
  .pipe(Component.provide(SettingsLive))

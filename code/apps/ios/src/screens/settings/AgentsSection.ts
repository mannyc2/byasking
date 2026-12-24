/** The agents that can reach the learner's courses, and a way to cut one off. */
import { Native } from "@effect/ui-native"
import { AgentsMessage, agentsLogic, agentsParts } from "@tutor/client/settingsAccess"
import { ConnectedAgents } from "@tutor/ui/account/native"
import { Component } from "effect/ui"
import { SettingsLive } from "../../services/settings.ts"
import { host, Loaded } from "./common.ts"

export const AgentsSection = Native.component(agentsLogic(host))
  .make({
    view: (h, model) =>
      Loaded(
        h,
        h.queries.grants,
        { what: "your agents", tab: "agents", onRetry: AgentsMessage.PressedRetry() },
        (list) => ConnectedAgents(h, agentsParts(model, h.props.now, list))
      )
  })
  .pipe(Component.provide(SettingsLive))

import { Effect, Schema } from "effect"
import { defineContract, modelText, NoInput } from "@tutor/capability"
import { Declared } from "../declared.ts"
import { ClientInteraction, ElicitOutcome } from "../ports/ClientInteraction.ts"
import { WebApp } from "../ports/WebApp.ts"
import type { SurfaceCapabilities } from "../surface.ts"

export const configureByoKey = defineContract("configure_byo_key", {
  description:
    "Let the learner add or replace their own model key. They enter it on our website, never in the chat: " +
    "don't ask for a key or repeat one.",
  scope: "tutor:manage",
  input: NoInput,
  output: Schema.Struct({ outcome: Schema.Literals(["opened", "declined", "cancelled"]) }),
  errors: [Declared.ElicitationUnsupported],
  annotations: { title: "Set up your own model key", readOnly: false, destructive: false, openWorld: true },
  dependencies: [ClientInteraction],
  mcp: {
    exposed: true,
    usesElicitation: true,
    // A form's answer passes through the client, which is no place for a secret. So only a page will do.
    visibleWhen: (surface: SurfaceCapabilities) => surface.elicitation.url,
    toModelOutput: ({ outcome }) =>
      modelText(outcome === "opened" ? "The learner is adding the key on our website." : `The learner ${outcome}.`)
  }
})

export const ByoKey = configureByoKey.layer(
  Effect.map(
    WebApp,
    (web) => () =>
      ClientInteraction.use((interaction) =>
        interaction.askUrl({
          key: "open",
          message: "Add your model key on the settings page. It goes straight to our server, not through this chat.",
          url: web.url("/settings")
        })
      ).pipe(
        Effect.map(
          ElicitOutcome.$match({
            Accepted: () => ({ outcome: "opened" }) as const,
            Declined: () => ({ outcome: "declined" }) as const,
            Cancelled: () => ({ outcome: "cancelled" }) as const
          })
        )
      )
  )
)

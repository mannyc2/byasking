/** Settings for the agents that reach the account, and the learner's own key. All but the views. */
import { readAgain } from "./readAgain.ts"
import type { GrantList } from "@tutor/core/capabilities/agents"
import type { KeyStatus } from "@tutor/core/ports/KeyVault"
import { type AgentGrant, type TutorKeyState } from "@tutor/ui/account/logic"
import { type DateTime, Redacted, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { GetAgents, GetGrants, GetKeyStatus } from "./reads.ts"
import { RemoveKey, RevokeGrant, SaveKey } from "./settings.ts"
import {
  type Failing,
  notRevoking,
  Revoking,
  revokeState,
  type SettingsHost,
  settingsProps,
  siteProps,
  wasNotRevoked,
  wasRevoked
} from "./settingsHost.ts"

export const AgentsMessage = UiSchema.TaggedEnum({
  PressedRevoke: { key: Schema.String },
  PressedConfirm: {},
  PressedCancel: {},
  Revoked: { key: Schema.String },
  FailedRevoke: { key: Schema.String, error: Schema.String },
  PressedRetry: {}
})
const AgentsModel = Schema.Struct(Revoking)

const ReadAgents = readAgain("ReadAgentsAgain", GetGrants, GetAgents)

/** The agents that can reach the learner's courses, and a way to cut one off. */
export const agentsLogic = (host: SettingsHost) =>
  Component.define({
    name: "AgentsSection",
    props: settingsProps,
    model: AgentsModel,
    message: AgentsMessage,
    queries: { grants: { query: GetGrants, args: () => ({}) } }
  }).logic({
    init: () => notRevoking,
    update: {
      PressedRevoke: ($, { key }) => $.evolve({ confirming: key, error: null }),
      PressedCancel: ($) => $.evolve({ confirming: null }),
      PressedConfirm: ($) => {
        const key = $.model.confirming
        const about: Failing = {
          tab: "connections",
          what: "Access",
          said: "It still has access. Try again.",
          site: $.props.site
        }
        if (key === null || $.model.revoking.includes(key)) return $.model
        // The dialog stays open, working, until the server answers.
        return $.evolve({ revoking: [...$.model.revoking, key], error: null }).run(
          RevokeGrant.make({ grantId: key }).pipe(
            Command.match({
              onSuccess: () => AgentsMessage.Revoked({ key }),
              // One already let out elsewhere is just as gone.
              onFailure: (error) =>
                error.status === 404
                  ? AgentsMessage.Revoked({ key })
                  : AgentsMessage.FailedRevoke({ key, error: host.failed(error, about) })
            })
          )
        )
      },
      Revoked: ($, message) => $.evolve(wasRevoked($.model, message)),
      FailedRevoke: ($, message) => $.evolve(wasNotRevoked($.model, message)),
      PressedRetry: ($) => $.run(ReadAgents.make())
    }
  })

export const agentsParts = (model: typeof AgentsModel.Type, now: DateTime.Zoned, { grants }: GrantList) => ({
  key: "agents",
  now,
  grants: grants.map(({ agent, grantId, host, lastUsedAt, scopes }): AgentGrant => ({
    key: grantId,
    agent,
    host,
    scopes,
    lastUsed: lastUsedAt,
    state: revokeState(model, grantId)
  })),
  confirming: model.confirming,
  error: model.error ?? undefined,
  onRevoke: (key: string) => AgentsMessage.PressedRevoke({ key }),
  onConfirm: AgentsMessage.PressedConfirm(),
  onCancel: AgentsMessage.PressedCancel()
})

export const KeyMessage = UiSchema.TaggedEnum({
  Updated: { value: Schema.Redacted(Schema.String) },
  PressedSave: {},
  PressedReplace: {},
  PressedRemove: {},
  Saved: { lastFour: Schema.String },
  Removed: {},
  FailedRemove: { error: Schema.String },
  Refused: { reason: Schema.String },
  NeedsSignIn: {},
  LeftSignIn: {},
  PressedRetry: {}
})

/** What the section shows over what the server says, while the learner is changing it. */
const LocalKey = Schema.TaggedUnion({
  Server: {},
  Editing: {},
  Saving: {},
  /** The sign-in is too old to save a key, so a new one comes first. What's typed stays. */
  SigningIn: {},
  Saved: { lastFour: Schema.String },
  Invalid: { reason: Schema.String }
})
const KeyModel = Schema.Struct({
  local: LocalKey,
  value: Schema.Redacted(Schema.String),
  /** Why the saved key wasn't removed. */
  error: Schema.NullOr(Schema.String)
})

export const ReadKeyAgain = readAgain("ReadKeyAgain", GetKeyStatus)

const NOT_A_KEY = "That isn't an Anthropic API key. Keys start with sk-ant-. Check it and paste it again."

/**
 * The learner's own Anthropic key, for the tutor to run on, with its field always in place. It's never shown again,
 * only how it ends. The website asks for one in a dialog instead, and has its own.
 */
export const keyLogic = (host: SettingsHost) =>
  Component.define({
    name: "KeySection",
    props: siteProps,
    model: KeyModel,
    message: KeyMessage,
    queries: { status: { query: GetKeyStatus, args: () => ({}) } }
  }).logic({
    init: () => ({ local: LocalKey.cases.Server.make({}), value: Redacted.make(""), error: null }),
    update: {
      Updated: ($, { value }) => $.evolve({ value, local: LocalKey.cases.Editing.make({}) }),
      PressedSave: ($) => {
        const typed = Redacted.value($.model.value).trim()
        const { site } = $.props
        if (typed === "" || $.model.local._tag === "Saving") return $.model
        return $.evolve({ local: LocalKey.cases.Saving.make({}) }).run(
          SaveKey.make({ key: Redacted.make(typed) }).pipe(
            Command.match({
              onSuccess: ({ lastFour }) => KeyMessage.Saved({ lastFour: lastFour ?? typed.slice(-4) }),
              onFailure: (error) =>
                host.stale(error)
                  ? KeyMessage.NeedsSignIn()
                  : KeyMessage.Refused({
                      reason:
                        error.status === 400 || error.status === 422
                          ? NOT_A_KEY
                          : host.failed(error, { tab: "connections", what: "The key", site })
                    })
            })
          )
        )
      },
      PressedReplace: ($) =>
        $.evolve({ local: LocalKey.cases.Editing.make({}), value: Redacted.make(""), error: null }),
      PressedRemove: ($) => {
        const about: Failing = {
          tab: "connections",
          said: "The key is still here. Try again.",
          site: $.props.site
        }
        return $.evolve({ error: null }).run(
          RemoveKey.make().pipe(
            Command.match({
              onSuccess: () => KeyMessage.Removed(),
              onFailure: (error) => KeyMessage.FailedRemove({ error: host.failed(error, about) })
            })
          )
        )
      },
      // The secret leaves the app once it's saved.
      Saved: ($, { lastFour }) =>
        $.evolve({ local: LocalKey.cases.Saved.make({ lastFour }), value: Redacted.make("") }),
      Removed: ($) => $.evolve({ local: LocalKey.cases.Editing.make({}), value: Redacted.make("") }),
      FailedRemove: ($, { error }) => $.evolve({ error }),
      Refused: ($, { reason }) => $.evolve({ local: LocalKey.cases.Invalid.make({ reason }) }),
      NeedsSignIn: ($) => $.evolve({ local: LocalKey.cases.SigningIn.make({}) }),
      LeftSignIn: ($) => $.evolve({ local: LocalKey.cases.Editing.make({}) }),
      PressedRetry: ($) => $.run(ReadKeyAgain.make())
    }
  })

export const keyParts = ({ local, value }: typeof KeyModel.Type, { configured, lastFour }: KeyStatus) => {
  const state: TutorKeyState =
    local._tag === "Server"
      ? configured && lastFour !== null
        ? { _tag: "Saved", lastFour }
        : { _tag: "None" }
      : local._tag === "Editing" || local._tag === "SigningIn"
        ? { _tag: "None" }
        : local
  return {
    key: "tutor-key",
    state,
    value,
    onUpdate: (typed: Redacted.Redacted<string>) => KeyMessage.Updated({ value: typed }),
    onSave: KeyMessage.PressedSave(),
    onReplace: KeyMessage.PressedReplace(),
    onRemove: KeyMessage.PressedRemove()
  }
}

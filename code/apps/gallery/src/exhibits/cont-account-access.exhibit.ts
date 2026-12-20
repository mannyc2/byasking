/** Three settings tabs about who else gets in: agents, tokens, and the key the tutor runs on. */
import type {
  AccessState,
  AgentGrant,
  ConnectedAgentsOptions,
  TokenRow,
  TokensOptions,
  TokensState,
  TutorKeyOptions,
  TutorKeyState
} from "@tutor/ui/account/logic"
import * as IosAccount from "@tutor/ui/account/native"
import { ConnectedAgents, Tokens, TutorKey } from "@tutor/ui/account/web"
import { Redacted } from "effect"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"
import { axis, pick, surfaces, to, variantOf } from "./cont-account-shared.exhibit.ts"
import { inTime, now } from "./samples.ts"

/** Where the first row stands in each state: it's the one being revoked. */
const firstRow = (state: string): AccessState =>
  state === "revoking" ? "Revoking" : state === "revoked" ? "Revoked" : "Active"

const grants = (state: string): ReadonlyArray<AgentGrant> => [
  {
    key: "claude",
    agent: "claude_code",
    host: "claude.ai",
    scopes: ["tutor:read", "tutor:write"],
    lastUsed: inTime({ minutes: -12 }),
    state: firstRow(state)
  },
  { key: "notes", agent: "other", host: "notes.example", scopes: ["tutor:read"], lastUsed: null, state: "Active" }
]

const confirmingIn = (state: string, key: string): string | null =>
  state === "confirming" || state === "revoking" || state === "failed" ? key : null

const connected = <M>(ctx: RenderContext<M>): ConnectedAgentsOptions<M> => ({
  key: `agents:${ctx.instance}`,
  now,
  grants: ctx.state === "empty" ? [] : grants(ctx.state),
  confirming: confirmingIn(ctx.state, "claude"),
  error: ctx.state === "failed" ? "Access wasn't revoked. Try again." : undefined,
  onRevoke: () => to(ctx, "confirming"),
  onConfirm: to(ctx, "revoking"),
  onCancel: to(ctx, "list")
})

export const contAccountConnectedAgentsExhibit = defineExhibit({
  id: "cont-account-connected-agents",
  title: "ConnectedAgents",
  group: "Components",
  kind: "component",
  summary:
    "Each app let in, the host it was checked against, what it can do and when it last did. Revoking asks first.",
  code: ["ConnectedAgents(h, { key, now, grants, confirming, error, onRevoke, onConfirm, onCancel })"],
  variants: [],
  states: [
    { id: "list", label: "Listed", description: "Every app, newest use first." },
    { id: "confirming", label: "Confirming", description: "What the app would lose, before it does." },
    { id: "revoking", label: "Revoking", description: "The dialog rests while access goes." },
    { id: "failed", label: "Failed", description: "What went wrong, in the dialog." },
    { id: "revoked", label: "Revoked", description: "The row says so, and has no button." },
    { id: "empty", label: "None", description: "No app is let in yet." }
  ],
  surfaces,
  defaultViewport: "tablet",
  coversPage: true,
  renderWeb: (h, ctx) => ConnectedAgents(h, connected(ctx)),
  renderNative: (h, ctx) => IosAccount.ConnectedAgents(h, connected(ctx))
})

const shownOnce: TokensState = { _tag: "ShownOnce", secret: Redacted.make("tutor_9fz2Kq7LmP4xW8rT1vB6nY3h") }
const tokenStates: Record<string, TokensState> = { creating: { _tag: "Creating" }, shown: shownOnce, copied: shownOnce }

const tokenRows = (state: string): ReadonlyArray<TokenRow> => [
  {
    key: "laptop",
    name: "Laptop scripts",
    lastFour: "9f3a",
    scope: "read",
    created: inTime({ days: -40 }),
    lastUsed: inTime({ hours: -5 }),
    state: firstRow(state)
  },
  {
    key: "import",
    name: "Course import",
    lastFour: "c21b",
    scope: "write",
    created: inTime({ days: -90 }),
    lastUsed: null,
    state: "Active"
  }
]

const tokens = <M>(ctx: RenderContext<M>): TokensOptions<M> => ({
  key: `tokens:${ctx.instance}`,
  now,
  state: tokenStates[ctx.state] ?? { _tag: "Idle" },
  name: ctx.state === "idle" ? "" : "Course import",
  scope: variantOf(ctx, "scope", ["read", "write"], "read"),
  copied: ctx.state === "copied",
  tokens: tokenRows(ctx.state),
  confirming: confirmingIn(ctx.state, "laptop"),
  onName: (name) => to(ctx, name.trim() === "" ? "idle" : "named"),
  onScope: (scope) => pick(ctx, "scope", scope),
  onCreate: to(ctx, "shown"),
  onCopy: to(ctx, "copied"),
  onDismiss: to(ctx, "named"),
  onRevoke: () => to(ctx, "confirming"),
  onConfirm: to(ctx, "revoked"),
  onCancel: to(ctx, "named")
})

export const contAccountTokensExhibit = defineExhibit({
  id: "cont-account-tokens",
  title: "Tokens",
  group: "Components",
  kind: "component",
  summary:
    "Tokens for scripts: named, able to read or also to change, shown once whole and after that by their last four.",
  code: ["Tokens(h, { key, now, state, name, scope, copied, tokens, confirming, onCreate, onCopy, onDismiss, ... })"],
  variants: [
    axis("scope", "What it can do", [
      ["read", "Read"],
      ["write", "Read and change"]
    ])
  ],
  states: [
    { id: "idle", label: "Unnamed", description: "Making one waits for a name." },
    { id: "named", label: "Named", description: "Ready to make." },
    { id: "creating", label: "Making", description: "The form rests." },
    { id: "shown", label: "Shown once", description: "The whole token, with a copy button, once." },
    { id: "copied", label: "Copied", description: "The button says so." },
    { id: "confirming", label: "Confirming", description: "What revoking stops, before it does." },
    { id: "revoked", label: "Revoked", description: "The row says so, and has no button." }
  ],
  surfaces,
  defaultViewport: "tablet",
  coversPage: true,
  renderWeb: (h, ctx) => Tokens(h, tokens(ctx)),
  renderNative: (h, ctx) => IosAccount.Tokens(h, tokens(ctx))
})

const keyStates: Record<string, TutorKeyState> = {
  saving: { _tag: "Saving" },
  saved: { _tag: "Saved", lastFour: "7f2c" },
  invalid: { _tag: "Invalid", reason: "Anthropic didn't accept this key. Check it was copied whole." }
}

const tutorKey = <M>(ctx: RenderContext<M>): TutorKeyOptions<M> => ({
  key: `tutor-key:${ctx.instance}`,
  state: keyStates[ctx.state] ?? { _tag: "None" },
  value: Redacted.make(ctx.state === "none" || ctx.state === "saved" ? "" : "sk-ant-example-typed"),
  onUpdate: (value) => (Redacted.value(value) === "" ? to(ctx, "none") : to(ctx, "typed")),
  onSave: to(ctx, "saving"),
  onReplace: to(ctx, "none"),
  onRemove: to(ctx, "none")
})

export const contAccountTutorKeyExhibit = defineExhibit({
  id: "cont-account-tutor-key",
  title: "TutorKey",
  group: "Components",
  kind: "component",
  summary: "Your own key for the tutor's model. It's checked when saved, and after that only its last four are shown.",
  code: ["TutorKey(h, { key, state, value, onUpdate, onSave, onReplace, onRemove })"],
  variants: [],
  states: [
    { id: "none", label: "None", description: "The field, empty, and why you might want one." },
    { id: "typed", label: "Typed", description: "Hidden as typed, with Save ready." },
    { id: "saving", label: "Checking", description: "Asks the model once before keeping it." },
    { id: "saved", label: "Saved", description: "Only the last four, with ways to replace or remove it." },
    { id: "invalid", label: "Refused", description: "Why the key didn't work, under the field." }
  ],
  surfaces,
  defaultViewport: "tablet",
  renderWeb: (h, ctx) => TutorKey(h, tutorKey(ctx)),
  renderNative: (h, ctx) => IosAccount.TutorKey(h, tutorKey(ctx))
})

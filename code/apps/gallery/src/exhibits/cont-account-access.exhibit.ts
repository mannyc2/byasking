/** What Connections holds: the agents let in, the access tokens, and the key the tutor runs on. */
import type { AccessState, AgentGrant, TokenRow, TokensState, TutorKeyState } from "@tutor/ui/account/logic"
import * as IosAccount from "@tutor/ui/account/native"
import { ConnectedAgents, Tokens, TutorKey } from "@tutor/ui/account/web"
import { Redacted } from "effect"
import { axis, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"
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

export const contAccountConnectedAgentsExhibit = defineExhibit({
  id: "cont-account-connected-agents",
  title: "ConnectedAgents",
  group: "Components",
  summary:
    "Each app let in, the host it was checked against, what it can do and when it was last used. Revoking asks first.",
  code: ["ConnectedAgents(h, { key, now, grants, confirming, error, onRevoke, onConfirm, onCancel })"],
  states: {
    list: ["Listed", "Every app, newest use first."],
    confirming: ["Confirming", "What the app would lose, before it does."],
    revoking: ["Revoking", "The dialog rests while access goes."],
    failed: ["Failed", "What went wrong, in the dialog."],
    revoked: ["Revoked", "The row says so, and has no button."],
    empty: ["None", "No app is let in yet."]
  },
  mcp: false,
  defaultViewport: "tablet",
  coversPage: true,
  ...drawn(ConnectedAgents<Sync>, IosAccount.ConnectedAgents, (ctx) => ({
    key: ctx.key("agents"),
    now,
    grants: ctx.state === "empty" ? [] : grants(ctx.state),
    confirming: confirmingIn(ctx.state, "claude"),
    error: ctx.state === "failed" ? "Access wasn't revoked. Try again." : undefined,
    onRevoke: () => ctx.to("confirming"),
    onConfirm: ctx.to("revoking"),
    onCancel: ctx.to("list")
  }))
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

/** On the web the form is a dialog. The phone keeps it over the list, so these two look the same there. */
const making = ["naming", "named", "creating"]

export const contAccountTokensExhibit = defineExhibit({
  id: "cont-account-tokens",
  title: "Tokens",
  group: "Components",
  summary:
    "Access tokens for scripts, a row each. A dialog makes one and shows it whole, once. After that it's its last four.",
  code: ["Tokens(h, { key, now, making, state, name, scope, copied, tokens, confirming, onMake, onClose, ... })"],
  variants: [axis("scope", "What it can do", { read: "Read", write: "Read and change" })],
  states: {
    idle: ["Listed", "Every token, and a button that makes one."],
    naming: ["Unnamed", "Making one waits for a name."],
    named: ["Named", "Ready to make."],
    creating: ["Making", "The form rests."],
    shown: ["Shown once", "The whole token, with a copy button, once."],
    copied: ["Copied", "The button says so."],
    confirming: ["Confirming", "What revoking stops, before it does."],
    revoked: ["Revoked", "The row says so, and has no button."]
  },
  variantState: "named",
  mcp: false,
  defaultViewport: "tablet",
  coversPage: true,
  ...drawn(Tokens<Sync>, IosAccount.Tokens, (ctx) => ({
    key: ctx.key("tokens"),
    now,
    making: making.includes(ctx.state),
    state: tokenStates[ctx.state] ?? { _tag: "Idle" },
    name: ctx.state === "idle" || ctx.state === "naming" ? "" : "Course import",
    scope: ctx.option("scope", ["read", "write"]),
    copied: ctx.state === "copied",
    tokens: tokenRows(ctx.state),
    confirming: confirmingIn(ctx.state, "laptop"),
    onName: (name) => ctx.to(name.trim() === "" ? "naming" : "named"),
    onScope: (scope) => ctx.pick("scope", scope),
    onCreate: ctx.to("shown"),
    onCopy: ctx.to("copied"),
    onDismiss: ctx.to("idle"),
    onMake: ctx.to("naming"),
    onClose: ctx.to("idle"),
    onRevoke: () => ctx.to("confirming"),
    onConfirm: ctx.to("revoked"),
    onCancel: ctx.to("idle")
  }))
})

const keyStates: Record<string, TutorKeyState> = {
  saving: { _tag: "Saving" },
  saved: { _tag: "Saved", lastFour: "7f2c" },
  removing: { _tag: "Saved", lastFour: "7f2c" },
  invalid: { _tag: "Invalid", reason: "Anthropic didn't accept this key. Check it was copied whole." }
}

const asking: Record<string, "key" | "remove"> = {
  entering: "key",
  typed: "key",
  saving: "key",
  invalid: "key",
  removing: "remove"
}

export const contAccountTutorKeyExhibit = defineExhibit({
  id: "cont-account-tutor-key",
  title: "TutorKey",
  group: "Components",
  summary:
    "Your own Anthropic key, for sessions the tutor runs itself. A dialog takes it, and after that only its last four are shown.",
  code: [
    "TutorKey(h, { key, lastFour, open, state, value, onUpdate, onSave, onReplace, onAskRemove, onRemove, onClose })"
  ],
  states: {
    none: ["None", "What it's for, and a way to add one."],
    entering: ["Adding", "The field, empty, and what happens to the key."],
    typed: ["Typed", "Hidden as typed, with Save ready."],
    saving: ["Checking", "Asks the model once before keeping it."],
    saved: ["Saved", "Only the last four, with ways to replace or remove it."],
    invalid: ["Refused", "Why the key didn't work, under the field."],
    removing: ["Removing", "What stops with it, before it goes."]
  },
  mcp: false,
  defaultViewport: "tablet",
  coversPage: true,
  ...drawn(TutorKey<Sync>, IosAccount.TutorKey, (ctx) => ({
    key: ctx.key("tutor-key"),
    state: keyStates[ctx.state] ?? { _tag: "None" },
    lastFour: ctx.state === "saved" || ctx.state === "removing" ? "7f2c" : null,
    open: asking[ctx.state] ?? null,
    removing: false,
    value: Redacted.make(["typed", "saving", "invalid"].includes(ctx.state) ? "sk-ant-example-typed" : ""),
    onUpdate: (value) => (Redacted.value(value) === "" ? ctx.to("entering") : ctx.to("typed")),
    onSave: ctx.to("saving"),
    onReplace: ctx.to("entering"),
    onAskRemove: ctx.to("removing"),
    onRemove: ctx.to("none"),
    onClose: ctx.to("none")
  }))
})

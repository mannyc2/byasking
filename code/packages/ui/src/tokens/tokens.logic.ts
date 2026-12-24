/**
 * Settings: tokens for scripts and agents that can't sign in through a browser. A new token's secret is shown
 * once, right after it's made, and never again: the list shows only its last four characters.
 */
import type {
  ChoiceGroupOptions,
  CommandOptions,
  IconName,
  PressableOptions,
  TextFieldOptions
} from "@tutor/design-system/options"
import { timeWords } from "@tutor/design-system/options"
import { type DateTime, Redacted } from "effect"
import type { ConfirmDialogOptions } from "../confirm-dialog/confirm-dialog.logic.ts"
import type { AccessScope } from "../consent-screen/consent-screen.logic.ts"
import type { MetaItem } from "../meta/meta.logic.ts"
import type { AccessState } from "../connected-agents/connected-agents.logic.ts"

/** What a new token can be made to do. */
export type TokenScope = "read" | "write"
/** What one in the list does. A phone signed in with a code holds one that manages the account too. */
export type TokenAccess = TokenScope | "manage"

/** What to ask the server for. A token that can record can see too. */
export const tokenScopes = {
  read: ["tutor:read"],
  write: ["tutor:read", "tutor:write"]
} as const satisfies Record<TokenScope, ReadonlyArray<AccessScope>>

export const tokenAccess = (scopes: ReadonlyArray<AccessScope>): TokenAccess =>
  scopes.includes("tutor:manage") ? "manage" : scopes.includes("tutor:write") ? "write" : "read"

export type TokensState =
  | { readonly _tag: "Idle" }
  | { readonly _tag: "Creating" }
  /** The secret, this once. The page drops it as soon as the learner is done. */
  | { readonly _tag: "ShownOnce"; readonly secret: Redacted.Redacted<string> }
  | { readonly _tag: "Dismissed" }

export interface TokenRow {
  readonly key: string
  readonly name: string
  readonly lastFour: string
  readonly scope: TokenAccess
  readonly created: DateTime.DateTime
  /** `null` before its first use. */
  readonly lastUsed: DateTime.DateTime | null
  readonly state: AccessState
}

export interface TokensOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** The learner's time now, in their zone. */
  readonly now: DateTime.Zoned
  readonly state: TokensState
  /** The new token's name, as typed. */
  readonly name: string
  readonly scope: TokenScope
  /** True for a moment after the secret is copied. */
  readonly copied: boolean
  readonly tokens: ReadonlyArray<TokenRow>
  /** The token whose Revoke was pressed, while the learner confirms. */
  readonly confirming: string | null
  /** Why the last thing asked for didn't happen. It shows in the dialog that asked. */
  readonly error?: string | undefined
  readonly onName: (name: string) => M
  readonly onScope: (scope: TokenScope) => M
  readonly onCreate: M
  readonly onCopy: M
  readonly onDismiss: M
  readonly onRevoke: (key: string) => M
  readonly onConfirm: M
  readonly onCancel: M
}

/** On the web the form is a dialog, so the page holds the list and a button. A phone and the terminal keep it in place. */
export interface TokensDialogOptions<M> extends TokensOptions<M> {
  readonly making: boolean
  /** Opens the dialog. */
  readonly onMake: M
  readonly onClose: M
}

export const tokenScopeWords: Record<TokenAccess, string> = {
  read: "See only",
  write: "See and record",
  manage: "Manage your account"
}

const tokenScopeIcons = { read: "eye", write: "note", manage: "settings" } as const satisfies Record<
  TokenAccess,
  IconName
>

export const tokenScopeChoices = [
  { value: "read", icon: "eye", label: tokenScopeWords.read, detail: "See your courses and levels" },
  { value: "write", icon: "note", label: tokenScopeWords.write, detail: "Also record checks and sessions" }
] as const

const tokensFor = "For scripts, and agents that can't sign in through a browser."
export const tokensHead = { title: "Access tokens", detail: tokensFor } as const
export const makeTokenHead = { title: "New access token", detail: tokensFor } as const

/** What someone holding this may do, in two or three words. */
export const accessMeta = (access: TokenAccess): MetaItem => ({
  icon: tokenScopeIcons[access],
  label: "It can",
  words: tokenScopeWords[access]
})

/** What a token is and may do, under its name. */
export const tokenMeta = ({ created, lastFour, scope }: TokenRow, now: DateTime.Zoned): ReadonlyArray<MetaItem> => [
  { icon: "key", label: "Token", words: `Ends in ${lastFour}` },
  accessMeta(scope),
  { icon: "clock", words: `Made ${timeWords({ at: created, now, form: "date" })}` }
]

export const onceWords = "You won't see this token again."

/** The panel while the secret is out, tinted because it asks for a look now. */
export const onceHead = { title: "Copy your token now", detail: onceWords, tone: "tint" } as const

export const tokensForm = <M>(
  o: TokensOptions<M>
): {
  readonly name: TextFieldOptions<M>
  readonly scope: ChoiceGroupOptions<M, TokenScope>
  readonly create: PressableOptions<M>
} => {
  const creating = o.state._tag === "Creating"
  const ready = !creating && o.name.trim() !== ""
  return {
    name: {
      key: `${o.key}:name`,
      label: "Name",
      hint: 'Where you\'ll use it, such as "laptop".',
      value: o.name,
      disabled: creating,
      onUpdate: o.onName,
      onSubmit: () => (ready ? o.onCreate : undefined)
    },
    scope: {
      key: `${o.key}:scope`,
      label: "What it can do",
      value: o.scope,
      layout: "grid",
      choices: tokenScopeChoices,
      disabled: creating,
      onPick: o.onScope
    },
    create: {
      label: creating ? "Making the token" : "Make token",
      emphasis: "primary",
      disabled: !ready,
      onPress: o.onCreate
    }
  }
}

/** The secret and its way out, only while it's being shown. */
export const shownOnce = <M>(
  o: TokensOptions<M>
): { readonly command: CommandOptions<M>; readonly done: PressableOptions<M> } | undefined =>
  o.state._tag === "ShownOnce"
    ? {
        command: {
          label: `Your new token, ${o.name.trim()}`,
          command: Redacted.value(o.state.secret),
          copied: o.copied,
          onCopy: o.onCopy
        },
        done: { label: "Done", emphasis: "primary", onPress: o.onDismiss }
      }
    : undefined

export const tokensStatus = ({ state }: Pick<TokensOptions<unknown>, "state">): string => {
  switch (state._tag) {
    case "Creating":
      return "Making the token"
    case "ShownOnce":
      return `Token made. ${onceWords}`
    case "Dismissed":
      return "The token is hidden now."
    case "Idle":
      return ""
  }
}

/** The dialog for the token being revoked. It stays open, working, until the page says the token is gone. */
export const revokeToken = <M>(o: TokensOptions<M>): ConfirmDialogOptions<M> => {
  const token = o.tokens.find(({ key }) => key === o.confirming)
  return {
    key: `${o.key}:revoke`,
    open: token !== undefined && token.state !== "Revoked",
    title: `Revoke ${token === undefined ? "this token" : `"${token.name}"`}?`,
    losses: ["Anything that uses it stops working at once."],
    recovery: "You can't undo this. Make a new token to let it back in.",
    confirm: "Revoke token",
    working: token?.state === "Revoking" ? "Revoking" : undefined,
    error: o.error,
    onConfirm: o.onConfirm,
    onClose: o.onCancel
  }
}

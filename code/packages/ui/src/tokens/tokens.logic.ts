/**
 * Settings: tokens for scripts and agents that can't sign in through a browser. A new token's secret is shown
 * once, right after it's made, and never again: the list shows only its last four characters.
 */
import type {
  ChoiceGroupOptions,
  CommandOptions,
  PressableOptions,
  TextFieldOptions
} from "@tutor/design-system/options"
import { type DateTime, Redacted } from "effect"
import type { ConfirmDialogOptions } from "../confirm-dialog/confirm-dialog.logic.ts"
import type { AccessState } from "../connected-agents/connected-agents.logic.ts"

export type TokenScope = "read" | "write"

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
  readonly scope: TokenScope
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
  /** Why the last revoke didn't happen. */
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

export const tokenScopeWords: Record<TokenScope, string> = { read: "See only", write: "See and record" }

export const tokenScopeChoices = [
  { value: "read", label: tokenScopeWords.read, detail: "See your courses and levels" },
  { value: "write", label: tokenScopeWords.write, detail: "Also record checks and sessions" }
] as const

export const onceWords = "You won't see this token again."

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

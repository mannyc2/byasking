import type { Schema } from "effect"

/** OAuth scopes a contract can require. Checked by the router before the MCP server sees the call. */
export const SCOPES = ["tutor:read", "tutor:write", "tutor:manage"] as const
export type Scope = (typeof SCOPES)[number]

export interface Annotations {
  readonly title: string
  readonly readOnly: boolean
  readonly destructive?: boolean | undefined
  readonly idempotent?: boolean | undefined
  readonly openWorld?: boolean | undefined
}

/**
 * One capability's shape: the single schema source every surface (MCP tools, typed web API, CLI) is projected from.
 * `failure` lists the declared errors; anything else a handler fails with is a defect.
 */
export interface Contract<
  Name extends string = string,
  I extends Schema.Top = Schema.Top,
  O extends Schema.Top = Schema.Top,
  F extends Schema.Top = Schema.Top
> {
  readonly _tag: "Contract"
  readonly name: Name
  readonly description: string
  readonly scope: Scope
  readonly input: I
  readonly output: O
  readonly failure: F
  readonly annotations: Annotations
}

export type AnyContract = Contract<string, any, any, any>
export type Input<C extends AnyContract> = C["input"]["Type"]
export type Output<C extends AnyContract> = C["output"]["Type"]
export type Failure<C extends AnyContract> = C["failure"]["Type"]

export const defineContract = <
  const Name extends string,
  I extends Schema.Top,
  O extends Schema.Top,
  F extends Schema.Top
>(
  name: Name,
  spec: {
    readonly description: string
    readonly scope: Scope
    readonly input: I
    readonly output: O
    readonly failure: F
    readonly annotations: Annotations
  }
): Contract<Name, I, O, F> => ({ _tag: "Contract", name, ...spec })

/** True when a granted scope set covers what the contract needs. `tutor:write` implies `tutor:read`; manage implies both. */
export const covers = (granted: ReadonlyArray<Scope>, needed: Scope): boolean => {
  const rank = (s: Scope) => SCOPES.indexOf(s)
  return granted.some((g) => g === needed || rank(g) > rank(needed))
}

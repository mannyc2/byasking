/** OAuth scopes a contract can require, narrowest first. */
export const SCOPES = ["tutor:read", "tutor:write", "tutor:manage"] as const
export type Scope = (typeof SCOPES)[number]

/** True when a granted scope set covers what a contract needs. Write implies read; manage implies both. */
export const covers = (granted: ReadonlyArray<Scope>, needed: Scope): boolean =>
  granted.some((scope) => SCOPES.indexOf(scope) >= SCOPES.indexOf(needed))

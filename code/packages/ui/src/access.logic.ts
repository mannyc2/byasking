/** What an agent can be let do, narrowest first. */
export const accessScopes = ["tutor:read", "tutor:write", "tutor:manage"] as const
export type AccessScope = (typeof accessScopes)[number]

/** Each scope in plain words, wherever access is shown. */
export const scopeWords: Record<AccessScope, string> = {
  "tutor:read": "See your courses and levels",
  "tutor:write": "Record checks and sessions",
  "tutor:manage": "Manage your account, delete courses and export data"
}

/** The scopes in plain words, narrowest first, each once. */
export const accessWords = (scopes: ReadonlyArray<AccessScope>): ReadonlyArray<string> =>
  accessScopes.filter((scope) => scopes.includes(scope)).map((scope) => scopeWords[scope])

/** What Node says of the process the app runs in. The Workers types, which this project also reads, call it `any`. */
// SAFETY: Node's own `process`, by the parts of its documented shape that are read here.
export const { argv, env, platform } = globalThis.process as {
  readonly argv: ReadonlyArray<string>
  readonly env: Readonly<Record<string, string | undefined>>
  readonly platform: string
}

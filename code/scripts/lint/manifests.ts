/** A package's dependencies on the other packages here are the ones it imports: none missing, and none left over. */
import type { Finding } from "./rule.ts"

export interface Manifest {
  readonly name: string
  readonly dependencies?: Readonly<Record<string, string>>
  readonly devDependencies?: Readonly<Record<string, string>>
}

const WORKSPACE = /^@tutor\/[^/]+/

/** `imported` is every module the package's files import, its tests' included. */
export const manifestFindings = (
  file: string,
  { dependencies = {}, devDependencies = {}, name }: Manifest,
  imported: ReadonlySet<string>
): ReadonlyArray<Finding> => {
  const used = new Set([...imported].flatMap((specifier) => WORKSPACE.exec(specifier)?.[0] ?? []))
  const declared = Object.keys({ ...dependencies, ...devDependencies }).filter((one) => WORKSPACE.test(one))
  const finding = (message: string): Finding => ({ rule: "workspace-dependencies", file, line: 1, message })
  return [
    ...declared.filter((one) => !used.has(one)).map((one) => finding(`${name} never imports ${one}: remove it.`)),
    ...[...used]
      .filter((one) => one !== name && !declared.includes(one))
      .map((one) => finding(`${name} imports ${one} and doesn't list it.`))
  ]
}

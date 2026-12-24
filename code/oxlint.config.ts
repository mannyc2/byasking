/**
 * Oxlint for the workspace, run type-aware through `effect-tsgo oxlint` (`pnpm lint:oxlint`):
 * - Effect's `strict` preset from @effect/tsgo: every Effect diagnostic that is on by default, as an error.
 * - The Effect rules SPEC.md asks for on top, and the files they don't apply to, read from the
 *   @effect/language-service entry in tsconfig.base.json. That entry is the one list of them: the editor,
 *   `pnpm check:effect` and this gate all read it.
 * - Strict TypeScript rules for what the Effect rules don't cover.
 * Repo-specific boundaries (which package may import which) are `scripts/lint.ts`'s job, not this file's.
 */
import { strict } from "@effect/tsgo/oxlint-presets"
import { defineConfig, type DummyRuleMap, type OxlintOverride } from "oxlint"
import base from "./tsconfig.base.json" with { type: "json" }

/** `cryptoRandomUUIDInEffect` → `crypto-random-uuid-in-effect`, the rule's Oxlint name. */
const oxlintName = (rule: string) =>
  rule
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .toLowerCase()

/** Effect diagnostic severities (`diagnosticSeverity` in the tsconfig plugin entry) as Oxlint rules. */
const toOxlintRules = (severities: Record<string, string>): DummyRuleMap =>
  Object.fromEntries(
    Object.entries(severities).map(
      ([rule, severity]) =>
        [
          `effecttsgo/${oxlintName(rule)}`,
          severity === "off" ? "off" : severity === "error" ? "error" : "warn"
        ] as const
    )
  )

const effect = base.compilerOptions.plugins[0]

/** The SPEC.md Effect rules, as Oxlint rules. */
export const specRules = toOxlintRules(effect?.diagnosticSeverity ?? {})

/**
 * The plugin's per-file overrides, as Oxlint overrides: plain Node tooling, which has no Effect runtime, and tests,
 * which drive Workers and sockets through their Promise APIs and give each case its own layer.
 */
const specOverrides: Array<OxlintOverride> = (effect?.overrides ?? []).map((override) => ({
  files: override.include,
  rules: toOxlintRules(override.options.diagnosticSeverity)
}))

export default defineConfig({
  extends: [strict],
  plugins: ["eslint", "typescript", "unicorn", "oxc", "import"],
  options: { reportUnusedDisableDirectives: "error" },
  categories: { correctness: "error" },
  ignorePatterns: ["vendor/**", "**/drizzle/migrations.js"],
  rules: {
    ...specRules,
    "eslint/complexity": ["error", { max: 20 }],
    "eslint/eqeqeq": "error",
    "eslint/max-depth": ["error", { max: 4 }],
    // A view and the parts it draws each take the builders they draw with as `h`.
    "eslint/no-shadow": ["error", { allow: ["h"] }],
    "eslint/no-var": "error",
    "eslint/prefer-const": "error",
    "import/no-cycle": "error",
    "import/no-duplicates": "error",
    "typescript/ban-ts-comment": "error",
    "typescript/no-deprecated": "error",
    "typescript/no-explicit-any": "error",
    "typescript/no-floating-promises": "error",
    "typescript/no-non-null-assertion": "error",
    "typescript/no-unnecessary-type-assertion": "error",
    "typescript/no-unsafe-argument": "error",
    "typescript/no-unsafe-assignment": "error",
    "typescript/no-unsafe-call": "error",
    "typescript/no-unsafe-member-access": "error",
    "typescript/no-unsafe-return": "error",
    "typescript/switch-exhaustiveness-check": ["error", { considerDefaultExhaustiveForUnions: true }]
  },
  overrides: [
    {
      // SPEC.md: keep source files small and focused, about 250 lines at most.
      files: ["packages/*/src/**/*.ts", "apps/*/src/**/*.ts"],
      rules: { "eslint/max-lines": ["error", { max: 250, skipBlankLines: true, skipComments: true }] }
    },
    {
      // Tests read untyped JSON answers, and one that asserts something missing is there fails, as it should.
      files: ["**/test/**/*.ts"],
      rules: {
        "eslint/complexity": "off",
        "eslint/no-shadow": "off",
        "typescript/no-explicit-any": "off",
        "typescript/no-non-null-assertion": "off",
        "typescript/no-unsafe-argument": "off",
        "typescript/no-unsafe-assignment": "off",
        "typescript/no-unsafe-call": "off",
        "typescript/no-unsafe-member-access": "off",
        "typescript/no-unsafe-return": "off"
      }
    },
    {
      // Node and Bun tooling. The Workers types, which the whole repo reads, call Node's globals `any`.
      files: ["scripts/**/*.ts", "**/dev/preload.js"],
      rules: {
        "typescript/no-unsafe-argument": "off",
        "typescript/no-unsafe-call": "off",
        "typescript/no-unsafe-member-access": "off",
        "typescript/no-unsafe-return": "off"
      }
    },
    ...specOverrides
  ]
})

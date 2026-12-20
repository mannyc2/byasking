import { describe, expect, it } from "@effect/vitest"
import { readFileSync } from "node:fs"
import { artifactCss, primitivesCss, tokensCss } from "../src/css.ts"

const built = (file: string) => readFileSync(new URL(`../css/${file}`, import.meta.url), "utf8")

/** Where a rule starts, so a test can say which of two wins. */
const at = (css: string, rule: string) => {
  const index = css.indexOf(rule)
  if (index < 0) throw new Error(`no rule ${rule}`)
  return index
}

describe("the stylesheet", () => {
  it("is built from the source", () => {
    // Run `pnpm --filter @tutor/design-system run css` after changing src/css.ts, src/styles or src/tokens.ts.
    expect(built("tutor.css")).toBe(`${tokensCss()}\n${primitivesCss}`)
    expect(built("tutor-artifact.css")).toBe(artifactCss())
  })

  it("is light unless the page asks for dark or for the system's setting (decision 4)", () => {
    const tokens = tokensCss()
    expect(tokens).not.toContain(":not([data-theme])")
    expect(tokens).toMatch(/@media \(prefers-color-scheme: dark\) \{\s*\[data-theme="system"\] \{/)
    expect(primitivesCss).toMatch(
      /@media \(prefers-color-scheme: dark\) \{ \[data-theme="system"\] \.p-float \{ box-shadow: none; \} \}/
    )
  })

  it("never fills the learner's own node, even when it's also linked (decision 23)", () => {
    const own = at(primitivesCss, '.p-node[data-state="own"] {')
    expect(own).toBeGreaterThan(at(primitivesCss, ".p-node[data-link] {"))
    expect(primitivesCss.slice(own, primitivesCss.indexOf("}", own))).toContain("background: var(--n-surface)")
  })

  it("keeps a ring open when the highlighter is on it", () => {
    const ring = at(primitivesCss, '.p-plot-mark[data-form="ring"][data-attention] { background: var(--n-surface); }')
    expect(ring).toBeGreaterThan(at(primitivesCss, ".p-plot-mark[data-attention] {"))
  })

  it("doesn't answer a pointer on something that can't be pressed", () => {
    expect(primitivesCss).not.toMatch(/\.p-press\[data-emphasis="\w+"\]:hover \{/)
    expect(primitivesCss).not.toMatch(/\.p-choice:hover \{/)
  })

  it("leaves no gap for a dialog body with nothing to see", () => {
    expect(primitivesCss).toContain(".p-dialog-body:not(:has(:not(.p-stack, .p-row, .p-sr))) { position: absolute; }")
  })

  it("gives a sandboxed artifact's links ink, not a signal hue (decision 1)", () => {
    expect(artifactCss()).toContain("a { color: var(--n-text); text-decoration-color: var(--n-line-strong);")
    expect(artifactCss()).not.toContain("a { color: var(--sig-")
  })
})

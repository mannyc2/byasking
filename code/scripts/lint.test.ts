import { describe, expect, it } from "vitest"
import { specRules } from "../oxlint.config.ts"
import { lintRepo, lintSource } from "./lint.ts"
import { leavesPackage } from "./lint/boundaries.ts"
import { manifestFindings } from "./lint/manifests.ts"

const rules = (file: string, pkg: string, text: string) => lintSource(file, pkg, text).map((f) => f.rule)

describe("repo lint", () => {
  it("keeps lower layers from importing higher ones", () => {
    expect(rules("packages/domain/src/a.ts", "@tutor/domain", `import { x } from "@tutor/core"`)).toEqual([
      "no-cross-layer-imports"
    ])
    expect(rules("packages/core/src/a.ts", "@tutor/core", `import { x } from "@tutor/domain"`)).toEqual([])
    expect(rules("packages/core/src/a.ts", "@tutor/core", `import { x } from "../../auth/src/a.ts"`)).toEqual([
      "no-cross-layer-imports"
    ])
  })
  it("tells a relative import that leaves its package from one that only climbs inside it", () => {
    expect(
      rules("packages/core/src/capabilities/deep/a.ts", "@tutor/core", `import { x } from "../../views.ts"`)
    ).toEqual([])
    expect(rules("packages/core/vite.config.ts", "@tutor/core", `import { x } from "../domain/src/a.ts"`)).toEqual([
      "no-cross-layer-imports"
    ])
    expect(leavesPackage("apps/web/src/a.ts", "./b.ts")).toBe(false)
    expect(leavesPackage("apps/web/src/a.ts", "../index.html")).toBe(false)
    expect(leavesPackage("apps/web/src/a.ts", "../../web-old/src/b.ts")).toBe(true)
    expect(leavesPackage("apps/web/src/a.ts", "../../../packages/ui/src/b.ts")).toBe(true)
  })

  it("asks a cast the compiler can't check to say why it holds", () => {
    const at = (text: string, file = "packages/core/src/a.ts") => rules(file, "@tutor/core", text)
    expect(at("const a = b as unknown as C")).toEqual(["cast-says-why"])
    expect(at("f(b as never)")).toEqual(["cast-says-why"])
    expect(at("// SAFETY: `b` was decoded as a C.\nconst a = b as unknown as C")).toEqual([])
    expect(at("const f = () => ({\n  // SAFETY: `b` was decoded as a C.\n  a: b as unknown as C\n})")).toEqual([])
    // A reason covers its own statement, not the ones inside a function under it.
    expect(at("// SAFETY: about f.\nconst f = () => {\n  return b as unknown as C\n}")).toEqual(["cast-says-why"])
    expect(at("const a = b as C")).toEqual([])
    expect(at("const a = b as unknown as C", "packages/core/test/a.test.ts")).toEqual([])
  })

  it("matches each manifest's workspace packages to what it imports", () => {
    const manifest = { name: "@tutor/a", dependencies: { "@tutor/b": "workspace:*", effect: "4" } }
    const messages = (...imported: ReadonlyArray<string>) =>
      manifestFindings("packages/a/package.json", manifest, new Set(imported)).map(({ message }) => message)
    expect(messages("@tutor/b/deep/path", "@tutor/a", "zod")).toEqual([])
    expect(messages("@tutor/c")).toEqual([
      "@tutor/a never imports @tutor/b: remove it.",
      "@tutor/a imports @tutor/c and doesn't list it."
    ])
  })

  it("keeps adapters out of the pure core", () => {
    expect(rules("packages/core/src/a.ts", "@tutor/core", `import * as C from "@alchemy.run/cloudflare"`)).toEqual([
      "no-core-adapters"
    ])
    expect(
      rules("packages/learner-store/src/a.ts", "@tutor/learner-store", `import * as C from "@alchemy.run/cloudflare"`)
    ).toEqual([])
    expect(
      rules("packages/domain/src/a.ts", "@tutor/domain", `import { drizzle } from "drizzle-orm/effect-d1"`)
    ).toEqual(["no-core-adapters"])
    expect(
      rules("packages/core/src/a.ts", "@tutor/core", `import { NodeRuntime } from "@effect/platform-node"`)
    ).toEqual(["no-core-adapters"])
    expect(
      rules("packages/auth/src/a.ts", "@tutor/auth", `import { drizzleAdapter } from "@better-auth/drizzle-adapter"`)
    ).toEqual([])
    expect(
      rules(
        "packages/core/src/a.ts",
        "@tutor/core",
        `import { McpServer } from "effect/ai"\nimport { HttpApi } from "effect/http-api"`
      )
    ).toEqual([])
  })

  it("allows effect/Data for internal ADTs and value-equality keys", () => {
    const code = `import { Data } from "effect"\nexport class SkillKey extends Data.Class<{ readonly courseId: string }> {}`
    expect(rules("packages/domain/src/ids.ts", "@tutor/domain", code)).toEqual([])
    expect(
      rules("packages/core/src/ports/ClientInteraction.ts", "@tutor/core", `import * as Data from "effect/Data"`)
    ).toEqual([])
    expect(rules("apps/web/src/session/S.logic.ts", "@tutor/web", code)).toEqual([])
  })

  it("builds surfaces only in capability", () => {
    const code = `import { Tool } from "effect/ai"\nexport const t = Tool.make("x")`
    expect(rules("packages/core/src/a.ts", "@tutor/core", code)).toEqual(["no-hand-rolled-surface"])
    expect(rules("packages/capability/src/a.ts", "@tutor/capability", code)).toEqual([])
  })

  it("keeps server code out of the browser build", () => {
    expect(rules("apps/web/src/a.ts", "@tutor/web", `import { x } from "@tutor/learner-store"`)).toContain(
      "no-browser-server-imports"
    )
    expect(rules("apps/web/src/a.ts", "@tutor/web", `import { sqliteTable } from "drizzle-orm/sqlite-core"`)).toEqual([
      "no-browser-server-imports"
    ])
    expect(rules("apps/web/src/a.ts", "@tutor/web", `import { TutorApi } from "@tutor/core"`)).toEqual([])
    expect(rules("apps/web/src/forward.ts", "@tutor/web", `export default {}`)).toEqual([])
  })

  it("keeps hosts out of what every surface shares", () => {
    expect(rules("apps/web/src/session/S.logic.ts", "@tutor/web", `import { Html } from "effect/ui/html"`)).toEqual([
      "logic-has-no-host"
    ])
    expect(
      rules("apps/web/src/session/S.logic.ts", "@tutor/web", `import { Node } from "@tutor/design-system/web"`)
    ).toEqual(["logic-has-no-host"])
    expect(
      rules("apps/web/src/session/S.logic.ts", "@tutor/web", `import { Responsive } from "@effect-diagram/board/ui"`)
    ).toEqual(["logic-has-no-host"])
    expect(
      rules(
        "apps/web/src/session/S.logic.ts",
        "@tutor/web",
        `import * as BoardView from "@effect-diagram/board/BoardView"`
      )
    ).toEqual(["logic-has-no-host"])
    expect(
      rules(
        "packages/ui/src/diagram-scene/diagram-scene.logic.ts",
        "@tutor/ui",
        `import { x } from "@tutor/diagram/web"`
      )
    ).toEqual(["logic-has-no-host"])
    expect(
      rules(
        "packages/design-system/src/options/a.ts",
        "@tutor/design-system",
        `import { Native } from "@effect/ui-native"`
      )
    ).toEqual(["logic-has-no-host"])
    expect(
      rules("apps/web/src/session/S.logic.ts", "@tutor/web", `import { Signal } from "@tutor/design-system/options"`)
    ).toEqual([])
    expect(rules("apps/web/src/session/S.logic.ts", "@tutor/web", `import { Component } from "effect/ui"`)).toEqual([])
    const drawn = `import { Node } from "@tutor/design-system/web"`
    expect(rules("packages/ui/src/caption/caption.logic.ts", "@tutor/ui", drawn)).toEqual(["logic-has-no-host"])
    expect(rules("packages/ui/src/caption/caption.web.ts", "@tutor/ui", drawn)).toEqual([])
    expect(rules("apps/web/src/session/S.web.ts", "@tutor/web", `import { Html } from "effect/ui/html"`)).toEqual([])
  })

  it("fails visible text that joins values with a separator, unless an exception is explained", () => {
    expect(rules("apps/web/src/a.ts", "@tutor/web", `h.p("Logic · 3 skills")`)).toEqual(["separator"])
    expect(rules("apps/web/src/a.ts", "@tutor/web", "h.p(`${course} · ${count}`)")).toEqual(["separator"])
    expect(rules("apps/web/src/a.ts", "@tutor/web", `h.p(parts.join(" · "))`)).toEqual(["separator"])
    expect(rules("apps/web/src/a.ts", "@tutor/web", `h.p("Signed in as")`)).toEqual([])
    expect(rules("apps/web/src/a.ts", "@tutor/web", `// lint-allow separator: a date range\nh.p("Mon – Fri")`)).toEqual(
      []
    )
    expect(rules("packages/core/src/a.ts", "@tutor/core", `const s = "a / b"`)).toEqual([])
    // An element's key and a path aren't shown to anyone.
    expect(rules("apps/web/src/a.ts", "@tutor/web", "h.p(text).key(`${index}-${word}`)")).toEqual([])
    expect(rules("apps/web/src/a.ts", "@tutor/web", "const src = `/captures/${exhibit}/${surface}.png`")).toEqual([])
    expect(rules("apps/web/src/a.ts", "@tutor/web", "h.p(`${done}/${total}`)")).toEqual(["separator"])
  })

  it("fails a small line over a heading, however it's drawn, and leaves the ones under it alone", () => {
    const found = (children: string) => rules("packages/ui/src/a.web.ts", "@tutor/ui", `Stack(h).children(${children})`)
    const small = `Text(h, { role: "small" }).children(course)`
    const heading = `Heading(h, 2).class("x").children(title)`
    expect(found(`${small}, ${heading}`)).toEqual(["no-eyebrow"])
    expect(found(`Span(h, { tone: "muted" }).class("y").children(course), ${heading}`)).toEqual(["no-eyebrow"])
    expect(found(`course !== title && ${small}, ${heading}`)).toEqual(["no-eyebrow"])
    expect(found(`[${small}, open ? ${heading} : undefined]`)).toEqual(["no-eyebrow"])
    expect(found(`Heading(h, 3, { role: "small" }).children(course), ${heading}`)).toEqual(["no-eyebrow"])
    expect(found(`${heading}, ${small}`)).toEqual([])
    expect(found(`Text(h).children(paragraph), ${heading}`)).toEqual([])
    expect(found(`NavLink(h, { label: "Courses", size: "small" }), ${heading}`)).toEqual([])
    expect(found(`${small}, // lint-allow no-eyebrow: a reason\n${heading}`)).toEqual([])
    expect(rules("packages/ui/src/a.logic.ts", "@tutor/ui", "const o = { eyebrow: course }")).toEqual(["no-eyebrow"])
    expect(rules("packages/ui/src/a.web.ts", "@tutor/ui", `h.p.class("c-hero-kicker")`)).toEqual(["no-eyebrow"])
  })

  it("passes on the repo as it stands", () => {
    expect(lintRepo(new URL("..", import.meta.url).pathname)).toEqual([])
  })
})

describe("oxlint config", () => {
  // Oxlint rejects an unknown rule name, but a rule dropped from this map would weaken the gate silently.
  it("turns the SPEC.md Effect rules in tsconfig.base.json into Oxlint errors", () => {
    expect(specRules).toMatchObject({
      "effecttsgo/global-date-in-effect": "error",
      "effecttsgo/crypto-random-uuid-in-effect": "error",
      "effecttsgo/node-builtin-import": "error",
      "effecttsgo/async-function": "error",
      "effecttsgo/global-json-in-effect": "error",
      "effecttsgo/deterministic-keys": "error"
    })
  })
})

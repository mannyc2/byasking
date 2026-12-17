import { describe, expect, it } from "vitest"
import { lintRepo, lintSource } from "./lint.ts"

const rules = (file: string, pkg: string, text: string) => lintSource(file, pkg, text).map((f) => f.rule)

describe("repo lint", () => {
  it("keeps lower layers from importing higher ones", () => {
    expect(rules("packages/domain/src/a.ts", "@tutor/domain", `import { x } from "@tutor/core"`)).toEqual(["no-cross-layer-imports"])
    expect(rules("packages/core/src/a.ts", "@tutor/core", `import { x } from "@tutor/domain"`)).toEqual([])
    expect(rules("packages/core/src/a.ts", "@tutor/core", `import { x } from "../../auth/src/a.ts"`)).toEqual(["no-cross-layer-imports"])
  })

  it("keeps adapters out of the pure core", () => {
    expect(rules("packages/core/src/a.ts", "@tutor/core", `import * as C from "@alchemy.run/cloudflare"`)).toEqual(["no-core-adapters"])
    expect(rules("packages/learner-store/src/a.ts", "@tutor/learner-store", `import * as C from "@alchemy.run/cloudflare"`)).toEqual([])
  })

  it("builds surfaces only in capability", () => {
    const code = `import { Tool } from "effect/ai"\nexport const t = Tool.make("x")`
    expect(rules("packages/core/src/a.ts", "@tutor/core", code)).toEqual(["no-hand-rolled-surface"])
    expect(rules("packages/capability/src/a.ts", "@tutor/capability", code)).toEqual([])
  })

  it("keeps server code out of the browser build", () => {
    expect(rules("apps/web/src/a.ts", "@tutor/web", `import { x } from "@tutor/learner-store"`)).toContain("no-browser-server-imports")
    expect(rules("apps/web/src/forward.ts", "@tutor/web", `export default {}`)).toEqual([])
  })

  it("keeps hosts out of a component's logic", () => {
    expect(rules("apps/web/src/session/S.logic.ts", "@tutor/web", `import { Html } from "effect/ui/html"`)).toEqual(["logic-has-no-host"])
    expect(rules("apps/web/src/session/S.logic.ts", "@tutor/web", `import { Node } from "@tutor/design-system"`)).toEqual(["logic-has-no-host"])
    expect(rules("apps/web/src/session/S.logic.ts", "@tutor/web", `import { Responsive } from "@effect-diagram/board/ui"`)).toEqual(["logic-has-no-host"])
    expect(rules("apps/web/src/session/S.logic.ts", "@tutor/web", `import { Component } from "effect/ui"`)).toEqual([])
    expect(rules("apps/web/src/session/S.web.ts", "@tutor/web", `import { Html } from "effect/ui/html"`)).toEqual([])
  })

  it("fails visible text that joins values with a separator, unless an exception is explained", () => {
    expect(rules("apps/web/src/a.ts", "@tutor/web", `h.p("Logic · 3 skills")`)).toEqual(["separator"])
    expect(rules("apps/web/src/a.ts", "@tutor/web", "h.p(`${course} · ${count}`)")).toEqual(["separator"])
    expect(rules("apps/web/src/a.ts", "@tutor/web", `h.p(parts.join(" · "))`)).toEqual(["separator"])
    expect(rules("apps/web/src/a.ts", "@tutor/web", `h.p("Signed in as")`)).toEqual([])
    expect(rules("apps/web/src/a.ts", "@tutor/web", `// lint-allow separator: a date range\nh.p("Mon – Fri")`)).toEqual([])
    expect(rules("packages/core/src/a.ts", "@tutor/core", `const s = "a / b"`)).toEqual([])
  })

  it("passes on the repo as it stands", () => {
    expect(lintRepo(new URL("..", import.meta.url).pathname)).toEqual([])
  })
})

import { describe, expect, it } from "@effect/vitest"
import { TUI_APP } from "../src/index.ts"

describe("@tutor/tui scaffold", () => {
  it("exports app identifier", () => {
    expect(TUI_APP).toBe("@tutor/tui")
  })
})

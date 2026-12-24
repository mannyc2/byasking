import { describe, expect, it } from "@effect/vitest"
import { readdirSync, readFileSync } from "node:fs"
import * as native from "../src/native.ts"
import * as web from "../src/web.ts"

const src = new URL("../src/", import.meta.url)

describe("the components", () => {
  it("have the same names on the web and on iOS", () => {
    expect(Object.keys(native).sort()).toEqual(Object.keys(web).sort())
  })

  it("style every class they use, and use every class they style", () => {
    const views = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((file) =>
      /\.(web|view)\.ts$/.test(file)
    )
    const sheets = readdirSync(src, { encoding: "utf8" }).filter((file) => file.endsWith(".css"))
    const classesIn = (file: string) =>
      readFileSync(new URL(file, src), "utf8").match(/(?<![\w-])c-[a-z]+(?:-[a-z]+)*/g) ?? []
    expect([...new Set(sheets.flatMap(classesIn))].sort()).toEqual([...new Set(views.flatMap(classesIn))].sort())
  })
})

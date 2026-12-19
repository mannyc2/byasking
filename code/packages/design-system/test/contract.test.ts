import { describe, expect, it } from "@effect/vitest"
import { readFileSync } from "node:fs"
import { artifactCss, primitivesCss, tokensCss } from "../src/css.ts"
import * as native from "../src/native/index.ts"
import * as session from "../src/web/session.ts"
import * as web from "../src/web/index.ts"

/** Decorators that only make sense over HTML elements: iOS gets `Grid`, `Text` and each primitive's `signal` option. */
const webOnly = ["grid", "signal", "text"]

/**
 * iOS does these with parts only the system has: pickers, menus, the slider,
 * the document browser and the keys of a keyboard. The kit doesn't wrap
 * them, so they need a small Swift module, built and tried on a Mac.
 */
const needSwift = ["DateField", "FileDrop", "SelectField", "Slider", "TimeField", "shortcuts"]

describe("the primitives", () => {
  it("have the same names on the web and on iOS", () => {
    // The session pieces are leaving for the components package, which gives them their iOS views.
    const notOnIos = [...webOnly, ...needSwift, ...Object.keys(session)]
    const onWeb = Object.keys(web).filter((name) => !notOnIos.includes(name))
    expect(Object.keys(native).sort()).toEqual(onWeb.sort())
  })
})

describe("the stylesheets", () => {
  const written = (name: string) => readFileSync(new URL(`../css/${name}`, import.meta.url), "utf8")

  it("match the tokens: run `pnpm css` after changing them", () => {
    expect(written("tutor.css")).toBe(`${tokensCss()}\n${primitivesCss}`)
    expect(written("tutor-artifact.css")).toBe(artifactCss())
  })
})

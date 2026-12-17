/** Writes css/tutor.css (app) and css/tutor-artifact.css (sandboxed artifacts). */
import { mkdirSync, writeFileSync } from "node:fs"
import { artifactCss, primitivesCss, tokensCss } from "./css.ts"

const out = new URL("../css/", import.meta.url)
mkdirSync(out, { recursive: true })
writeFileSync(new URL("tutor.css", out), `${tokensCss()}\n${primitivesCss}`)
writeFileSync(new URL("tutor-artifact.css", out), artifactCss())
console.log("wrote css/tutor.css and css/tutor-artifact.css")

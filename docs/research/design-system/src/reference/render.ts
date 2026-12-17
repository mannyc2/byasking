/**
 * Renders the reference page to dist/reference/index.html: server-rendered
 * markup, the state the client adopts, all CSS and the hydration bundle
 * inlined, so the file stands alone.
 */
import { execFileSync } from "node:child_process"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { Effect } from "effect"
import { HtmlServer } from "effect/ui/html"
import { primitivesCss, tokensCss } from "../css.ts"
import { font } from "../tokens.ts"
import { ReferencePage } from "./ReferencePage.ts"
import { refCss } from "./refCss.ts"

const root = new URL("../../", import.meta.url)
const out = new URL("dist/reference/", root)
mkdirSync(out, { recursive: true })

const bundle = new URL("client.js", out)
execFileSync(new URL("node_modules/.bin/esbuild", root).pathname, [
  new URL("src/reference/client.ts", root).pathname,
  "--bundle", "--format=esm", "--minify", "--target=es2022", `--outfile=${bundle.pathname}`
], { stdio: "inherit" })
const js = readFileSync(bundle, "utf8").replaceAll("</script", "<\\/script")

const page = await Effect.runPromise(HtmlServer.renderToHtml(ReferencePage, {}))
if (page.failures.length > 0) console.error(page.failures)

const doc = `<!doctype html>
<html lang="en" ${page.htmlAttributes}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Socratic tutor: design system</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${font.googleCss}">
${page.head}
<style>${tokensCss()}
${primitivesCss}
${refCss}</style>
</head>
<body ${page.bodyAttributes}>
<div id="app">${page.html}</div>
<script type="application/json" id="state">${HtmlServer.serializeState(page.state)}</script>
<script type="module">${js}</script>
</body>
</html>`
writeFileSync(new URL("index.html", out), doc)
console.log(`wrote dist/reference/index.html (${Math.round(doc.length / 1024)} KB, bundle ${Math.round(js.length / 1024)} KB)`)

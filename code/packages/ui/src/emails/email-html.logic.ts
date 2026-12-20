/**
 * Mail as HTML with inline styles, since mail clients drop most stylesheets. The values are the light theme's
 * tokens: a mail is read on whatever ground its client has, so it brings its own. Every word and address put
 * in is escaped, so nothing a learner typed can become markup.
 */
import { font, light, radius, space, type, type TypeRole } from "@tutor/design-system/tokens"

const ink = light.neutral

const entities: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
}

/** Text as HTML that says the same, for an element's content or a quoted attribute. */
export const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (c) => entities[c] ?? c)

/** An http or https address, written out in full. Anything else, `javascript:` included, is no link at all. */
export const safeUrl = (address: string): string | undefined => {
  if (!URL.canParse(address)) return undefined
  const url = new URL(address)
  return url.protocol === "https:" || url.protocol === "http:" ? url.href : undefined
}

type Style = Readonly<Record<string, string>>

const px = (n: number) => `${n}px`

const css = (style: Style): string =>
  Object.entries(style)
    .map(([property, value]) => `${property}:${value}`)
    .join(";")

const typeStyle = (role: TypeRole): Style => {
  const [size, lineHeight, weight, face] = type[role]
  return {
    "font-family": font[face],
    "font-size": px(size),
    "line-height": String(lineHeight),
    "font-weight": String(weight)
  }
}

const element = (name: string, style: Style, content: string, attrs = ""): string =>
  `<${name}${attrs} style="${escapeHtml(css(style))}">${content}</${name}>`

export type EmailTone = "default" | "quiet" | "muted"

const toneColor: Record<EmailTone, string> = { default: ink.text, quiet: ink.textQuiet, muted: ink.textMuted }

export const emailHeading = (text: string): string =>
  element("h1", { ...typeStyle("heading"), color: ink.text, margin: `0 0 ${px(space[4])}` }, escapeHtml(text))

export const emailParagraph = (text: string, tone: EmailTone = "default"): string =>
  element(
    "p",
    { ...typeStyle(tone === "muted" ? "small" : "body"), color: toneColor[tone], margin: `0 0 ${px(space[4])}` },
    escapeHtml(text)
  )

/** A link that looks like the primary button: ink, with surface text. Left out when the address isn't safe. */
export const emailButton = (label: string, href: string | undefined): string =>
  href === undefined
    ? ""
    : element(
        "p",
        { margin: `${px(space[6])} 0` },
        element(
          "a",
          {
            ...typeStyle("label"),
            display: "inline-block",
            color: ink.onAction,
            background: ink.action,
            "border-radius": px(radius[2]),
            padding: `${px(space[3])} ${px(space[5])}`,
            "text-decoration": "none"
          },
          escapeHtml(label),
          ` href="${escapeHtml(href)}"`
        )
      )

/** A plain underlined link, for the way out of a mail. */
export const emailLink = (label: string, href: string | undefined): string =>
  href === undefined
    ? ""
    : element(
        "p",
        { ...typeStyle("small"), color: ink.textMuted, margin: "0" },
        element(
          "a",
          { color: ink.text, "text-decoration": "underline" },
          escapeHtml(label),
          ` href="${escapeHtml(href)}"`
        )
      )

/** Rows between hairlines: a title, and quieter words under it. */
export const emailList = (rows: ReadonlyArray<{ readonly title: string; readonly detail: string }>): string =>
  element(
    "ul",
    { margin: `0 0 ${px(space[4])}`, padding: "0", "list-style": "none", "border-bottom": `1px solid ${ink.line}` },
    rows
      .map(({ detail, title }) =>
        element(
          "li",
          { padding: `${px(space[2])} 0`, "border-top": `1px solid ${ink.line}` },
          element("span", { ...typeStyle("label"), display: "block", color: ink.text }, escapeHtml(title)) +
            element("span", { ...typeStyle("small"), display: "block", color: ink.textMuted }, escapeHtml(detail))
        )
      )
      .join("")
  )

export const emailRule = (): string =>
  `<hr style="${escapeHtml(css({ border: "0", "border-top": `1px solid ${ink.line}`, margin: `${px(space[6])} 0` }))}">`

/** The whole mail: the ground, and one surface panel on it at most 560 px wide, in tables as clients expect. */
export const emailDocument = ({ body, title }: { readonly title: string; readonly body: string }): string => {
  const table = `role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"`
  const ground = css({ margin: "0", padding: "0", background: ink.ground, color: ink.text, "font-family": font.ui })
  const panel = css({
    "max-width": "560px",
    background: ink.surface,
    border: `1px solid ${ink.line}`,
    "border-radius": px(radius[3])
  })
  return [
    `<!DOCTYPE html>`,
    `<html lang="en">`,
    `<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">`,
    `<meta name="color-scheme" content="light"><title>${escapeHtml(title)}</title></head>`,
    `<body style="${escapeHtml(ground)}">`,
    `<table ${table}><tr><td align="center" style="padding:${px(space[8])} ${px(space[4])}">`,
    `<table ${table} style="${escapeHtml(panel)}"><tr><td style="padding:${px(space[8])}">`,
    body,
    `</td></tr></table>`,
    `</td></tr></table>`,
    `</body>`,
    `</html>`
  ].join("\n")
}

import { pageCss } from "@tutor/design-system/page-css"
import { Option } from "effect"
import { HttpServerResponse } from "effect/http"

/** Server-rendered pages on the authorization origin: sign-in, check-your-email and consent. Everything a client sent is escaped. */
const escape = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

const SCOPE_TEXT: Record<string, string> = {
  "tutor:read": "See your courses, levels and reviews",
  "tutor:write": "Run tutoring sessions: start courses, record checks and change levels",
  "tutor:manage": "Manage your account: tokens, export and deletion"
}

/** The app's look with no app: one card on the page's ground, under the mark that leads home. */
const STYLE = `${pageCss()}
*, *::before, *::after { box-sizing: border-box; }
body { display: flex; flex-direction: column; align-items: center; gap: var(--sp-6); min-height: 100vh; margin: 0; padding: var(--sp-10) var(--sp-4); font: var(--t-body); color: var(--n-text); background: var(--n-ground); -webkit-font-smoothing: antialiased; }
:focus-visible { outline: 2px solid var(--n-focus); outline-offset: 2px; }
h1, p, fieldset { margin: 0; padding: 0; border: 0; }
h1 { font: var(--t-title); font-size: 28px; letter-spacing: -0.02em; text-wrap: balance; }
strong { overflow-wrap: anywhere; }
a { color: var(--n-action); }
.home { display: inline-flex; align-items: center; gap: var(--sp-2); font: var(--t-label); color: var(--n-text); text-decoration: none; }
.home svg { width: 28px; height: 28px; color: var(--n-action); }
main { width: 100%; max-width: 460px; padding: var(--sp-8); background: var(--n-surface); border-radius: 28px; box-shadow: var(--sh-md); }
main, form, fieldset, label { display: flex; flex-direction: column; gap: var(--sp-4); }
form { gap: var(--sp-5); }
label { gap: var(--sp-2); font: var(--t-label); }
.quiet { color: var(--n-text-quiet); }
.warn { padding: var(--sp-3) var(--sp-4); background: var(--n-sunken); border: 1px solid var(--n-line-strong); border-radius: var(--r-2); }
.p-press { width: 100%; min-height: 52px; font-size: 17px; text-decoration: none; }
.answers { display: grid; grid-template-columns: 1fr 1fr; gap: var(--sp-3); }
.scope { flex-direction: row; gap: var(--sp-3); font: var(--t-body); cursor: pointer; }
.scope input { flex: none; width: 22px; height: 22px; margin: 1px 0 0; accent-color: var(--n-action); }
@media (max-width: 480px) { body { padding-top: var(--sp-6); } main { padding: var(--sp-6) var(--sp-5); border-radius: var(--r-3); } }`

const MARK = `<svg viewBox="0 0 28 28" aria-hidden="true"><rect width="28" height="28" rx="8" fill="currentColor"/><path d="M14 6.2l7.8 7.8-7.8 7.8-7.8-7.8z" fill="none" stroke="var(--n-on-action)" stroke-width="2" stroke-linejoin="round"/><path d="M14 14V6.2L6.2 14z" fill="var(--n-on-action)"/></svg>`

/** Light, as the app is until the learner picks another look. */
const page = (title: string, body: string) => `<!doctype html>
<html lang="en" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<style>${STYLE}</style></head><body><a class="home" href="/">${MARK}Socratic tutor</a>
<main>${body}</main></body></html>`

const TURNSTILE = "https://challenges.cloudflare.com"

/**
 * What a form may reach besides this site. Chrome also holds the redirect after a form to `form-action`, so a consent
 * page that left the app out would send the learner nowhere. An app's own scheme has no origin, and a policy can't name
 * an IPv6 address, so those two go by scheme.
 */
const formTarget = (redirectUri: string) => {
  const { hostname, origin, protocol } = new URL(redirectUri)
  return origin === "null" || hostname.startsWith("[") ? protocol : origin
}

interface PageOptions {
  readonly status?: number
  readonly headers?: Headers
  /** The page shows Cloudflare's Turnstile check, the only script any page runs. */
  readonly turnstile?: boolean
  /** Where the page's form ends up, for an app that is waiting for the answer. */
  readonly redirectsTo?: string
}

const securityPolicy = ({ redirectsTo, turnstile = false }: PageOptions) =>
  [
    "default-src 'none'",
    "style-src 'unsafe-inline'",
    "base-uri 'none'",
    `form-action 'self'${redirectsTo === undefined ? "" : ` ${formTarget(redirectsTo)}`}`,
    "frame-ancestors 'none'",
    ...(turnstile ? [`script-src ${TURNSTILE}`, `frame-src ${TURNSTILE}`] : [])
  ].join("; ")

const htmlHeaders = (options: PageOptions) => {
  const headers = new Headers(options.headers)
  headers.set("content-type", "text/html; charset=utf-8")
  headers.set("x-frame-options", "DENY")
  headers.set("x-content-type-options", "nosniff")
  headers.set("referrer-policy", "no-referrer")
  headers.set("content-security-policy", securityPolicy(options))
  headers.set("cache-control", "no-store")
  return headers
}

/** A page as a response. It goes through a web Response because the OAuth library's headers may set several cookies. */
export const pageResponse = (html: string, options: PageOptions = {}) =>
  HttpServerResponse.fromWeb(new Response(html, { status: options.status ?? 200, headers: htmlHeaders(options) }))

/** What the sign-in form carries besides the address. */
export interface SignInAsked {
  readonly returnTo: string
  /** The learner asked for their data to be kept in the EU. */
  readonly inEu: boolean
}

export const signInPage = (
  options: SignInAsked & { readonly siteKey: Option.Option<string>; readonly error?: string | undefined }
) =>
  page(
    "Sign in to Socratic tutor",
    `<h1>Sign in</h1>
<p class="quiet">We'll email you a link. No password needed, and if you're new, it makes your account.</p>
${options.inEu ? "<p>If you're new here, your data will be kept in the EU. An account you already have stays where it is.</p>" : ""}
${options.error ? `<p class="warn" role="alert">${escape(options.error)}</p>` : ""}
<form method="post" action="/sign-in">
<input type="hidden" name="return_to" value="${escape(options.returnTo)}">
${options.inEu ? '<input type="hidden" name="jurisdiction" value="e">' : ""}
<label>Email<input class="p-input" type="email" name="email" required autofocus autocomplete="email"></label>
${
  Option.isSome(options.siteKey)
    ? `<div class="cf-turnstile" data-size="flexible" data-sitekey="${escape(options.siteKey.value)}"></div>
<script src="${TURNSTILE}/turnstile/v0/api.js" async defer></script>`
    : ""
}
<button class="p-press" data-emphasis="primary" type="submit">Email me a link</button></form>`
  )

export const checkEmailPage = (email: string, { inEu, returnTo }: SignInAsked) => {
  const again = new URLSearchParams({ return_to: returnTo, ...(inEu ? { jurisdiction: "e" } : {}) })
  return page(
    "Check your email",
    `<h1>Check your email</h1>
<p>If <strong>${escape(email)}</strong> can sign in, a link is on its way. It works once, for 10 minutes.</p>
<p class="quiet">Nothing there? Look in spam, or <a href="/sign-in?${escape(again.toString())}">try again</a>.</p>`
  )
}

/** Where a link an app asked for ends: signed in here, and one press from the app, which `href` hands its code. */
export const openAppPage = (href: string) =>
  page(
    "Open the app",
    `<h1>You're signed in</h1><p>Open the app to finish. Do it on the phone you asked from.</p>
<a class="p-press" data-emphasis="primary" href="${escape(href)}">Open Socratic tutor</a>`
  )

export interface ConsentFacts {
  readonly clientName: string
  readonly clientDomain?: string | undefined
  readonly redirectUri: string
  readonly redirectHost: string
  readonly redirectIsLoopback: boolean
  readonly scope: ReadonlyArray<string>
}

export const consentPage = (d: ConsentFacts, form: { handle: string; csrf: string; offered: string; email: string }) =>
  page(
    `Allow ${d.clientName}?`,
    `<h1>Allow ${escape(d.clientName)} to tutor you?</h1>
<p>${d.clientDomain ? `Published by <strong>${escape(d.clientDomain)}</strong>.` : "This app registered itself; its name is not verified."}
Access will be sent to <strong>${escape(d.redirectHost)}</strong>. You're signed in as ${escape(form.email)}.</p>
${d.redirectIsLoopback ? `<p class="warn"><strong>This sends access to an app on your computer.</strong> Continue only if you just started signing in from it.</p>` : ""}
<form method="post">
<input type="hidden" name="handle" value="${escape(form.handle)}">
<input type="hidden" name="csrf" value="${escape(form.csrf)}">
<input type="hidden" name="offered" value="${escape(form.offered)}">
<fieldset aria-label="What it may do">
${d.scope.map((s) => `<label class="scope"><input type="checkbox" name="scope" value="${escape(s)}" checked><span>${escape(SCOPE_TEXT[s] ?? s)}</span></label>`).join("\n")}
</fieldset>
<div class="answers"><button class="p-press" data-emphasis="primary" name="decision" value="approve">Allow</button>
<button class="p-press" data-emphasis="plain" name="decision" value="deny">Deny</button></div></form>`
  )

/** What a link did, or why it did nothing. */
export const noticePage = (title: string, message: string) =>
  page(title, `<h1>${escape(title)}</h1><p>${escape(message)}</p>`)

export const errorPage = (message: string) =>
  page("Something went wrong", `<h1>That didn't work</h1><p>${escape(message)}</p>`)

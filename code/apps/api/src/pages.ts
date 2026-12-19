import { Option } from "effect"
import { HttpServerResponse } from "effect/http"

/** Server-rendered pages on the authorization origin: sign-in, check-your-email and consent. Everything a client sent is escaped. */
export const escape = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

const SCOPE_TEXT: Record<string, string> = {
  "tutor:read": "See your courses, levels and reviews",
  "tutor:write": "Run tutoring sessions: start courses, record checks and change levels",
  "tutor:manage": "Manage your account: tokens, export and deletion"
}

const page = (title: string, body: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:32rem;margin:3rem auto;padding:0 1rem;color:#1a1a1a}
button{font:inherit;padding:.5rem 1rem;margin-right:.5rem}input[type=email]{font:inherit;padding:.4rem;width:100%}
.warn{background:#fff4e5;padding:.5rem .75rem;border-radius:.25rem}</style></head><body>${body}</body></html>`

const htmlHeaders = (extra?: Headers) => {
  const headers = new Headers(extra)
  headers.set("content-type", "text/html; charset=utf-8")
  headers.set("x-frame-options", "DENY")
  headers.set("content-security-policy", "frame-ancestors 'none'")
  headers.set("cache-control", "no-store")
  return headers
}

/** A page as a response. It goes through a web Response because the OAuth library's headers may set several cookies. */
export const pageResponse = (html: string, options: { readonly status?: number; readonly headers?: Headers } = {}) =>
  HttpServerResponse.fromWeb(
    new Response(html, { status: options.status ?? 200, headers: htmlHeaders(options.headers) })
  )

export const signInPage = (options: {
  readonly returnTo: string
  readonly siteKey: Option.Option<string>
  readonly error?: string | undefined
}) =>
  page(
    "Sign in to Socratic tutor",
    `<h1>Sign in</h1>
<p>We'll email you a link. No password needed.</p>
${options.error ? `<p class="warn">${escape(options.error)}</p>` : ""}
<form method="post" action="/sign-in">
<input type="hidden" name="return_to" value="${escape(options.returnTo)}">
<p><label>Email<br><input type="email" name="email" required autocomplete="email"></label></p>
${
  Option.isSome(options.siteKey)
    ? `<div class="cf-turnstile" data-sitekey="${escape(options.siteKey.value)}"></div>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>`
    : ""
}
<p><button type="submit">Email me a link</button></p></form>`
  )

export const checkEmailPage = () =>
  page(
    "Check your email",
    `<h1>Check your email</h1><p>If that address can sign in, a link is on its way. It works once, for 10 minutes.</p>`
  )

export interface ConsentFacts {
  readonly clientName: string
  readonly clientDomain?: string | undefined
  readonly redirectHost: string
  readonly redirectIsLoopback: boolean
  readonly scope: ReadonlyArray<string>
}

export const consentPage = (d: ConsentFacts, form: { handle: string; csrf: string; email: string }) =>
  page(
    `Allow ${d.clientName}?`,
    `<h1>Allow ${escape(d.clientName)} to tutor you?</h1>
<p>${d.clientDomain ? `Published by <strong>${escape(d.clientDomain)}</strong>.` : "This app registered itself; its name is not verified."}
Access will be sent to <strong>${escape(d.redirectHost)}</strong>. You're signed in as ${escape(form.email)}.</p>
${d.redirectIsLoopback ? `<p class="warn"><strong>This sends access to an app on your computer.</strong> Continue only if you just started signing in from it.</p>` : ""}
<form method="post">
<input type="hidden" name="handle" value="${escape(form.handle)}">
<input type="hidden" name="csrf" value="${escape(form.csrf)}">
${d.scope.map((s) => `<p><label><input type="checkbox" name="scope" value="${escape(s)}" checked> ${escape(SCOPE_TEXT[s] ?? s)}</label></p>`).join("\n")}
<p><button name="decision" value="approve">Allow</button><button name="decision" value="deny">Deny</button></p></form>`
  )

export const errorPage = (message: string) =>
  page("Something went wrong", `<h1>That didn't work</h1><p>${escape(message)}</p>`)

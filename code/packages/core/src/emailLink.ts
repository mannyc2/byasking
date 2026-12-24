/**
 * Signing an app in by emailed link. The app asks for the mail and gets a request only it holds. The link signs the
 * browser in and hands the app a code by its own address, and the app trades both for a token. Another app that takes
 * the address gets no request, and whoever asked for someone else's mail gets no code, so neither can sign in.
 */

/** Asks for the mail: a form with `email`, `scope` and `return_to`. Answers with the `request` to keep. */
export const EMAIL_LINK_PATH = "/oauth/email/link"
/** Where the link in the mail lands, once it has signed the browser in. */
export const EMAIL_OPEN_PATH = "/oauth/email/open"
/** Trades the `request` and the `code` for a token. */
export const EMAIL_TOKEN_PATH = "/oauth/email/token"

/** The phone app's own scheme, and its address for the code. */
export const APP_SCHEME = "byasking"
export const APP_CALLBACK = `${APP_SCHEME}://auth/callback`

/**
 * Every address the tutor uses comes from one input, TUTOR_DOMAIN (a zone on the Cloudflare account), and the stage.
 * The stack and the API Worker both call these, so the site's custom domain, the sign-in links and the mail sender agree.
 */

/** A stage name as a DNS label: `dev_ada` (alchemy dev) becomes `dev-ada`. */
export const stageLabel = (stage: string) =>
  stage
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "") || "stage"

/** The site's hostname: `tutor.<domain>` for prod, `tutor-<stage>.<domain>` for every other stage. */
export const siteHost = (domain: string, stage: string) =>
  stage === "prod" ? `tutor.${domain}` : `tutor-${stageLabel(stage)}.${domain}`

/** The site's origin, which Better Auth and the API check requests against. */
export const siteOrigin = (domain: string, stage: string) => `https://${siteHost(domain, stage)}`

/** Sign-in mail is sent from the site's own hostname, which the stack onboards for Email Sending. */
export const mailFrom = (domain: string, stage: string) => `sign-in@${siteHost(domain, stage)}`

/**
 * Whether a stage holds data worth keeping: prod, and the shared `dev` one that is deployed. A pull request's stage goes
 * when the pull request closes, and a developer's own (`dev_<name>`, `local`) is theirs to throw away.
 */
export const keepsData = (stage: string) => !/^((pr|dev|local)[_-].*|local)$/.test(stage)

/** Hosts where the Turnstile check is skipped, because a local `alchemy dev` page can't pass it. */
export const isLocalHost = (hostname: string) =>
  hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]" || hostname.endsWith(".localhost")

/** A developer's own stage: `dev`, `local`, or `dev_<name>`, which `alchemy dev` makes. Never prod or a pull request's. */
export const isLocalStage = (stage: string) => /^(dev|local)([_-]|$)/.test(stage)

# Cloudflare email for the Socratic tutor (instead of Resend)

Checked 2026-12-17 against Cloudflare's own docs, Resend's site, and the published `@alchemy.run/cloudflare@2.0.0-beta.88` package.

## Short answer

- **Yes, Cloudflare Email Sending can replace Resend for the magic-link mail.** Since public beta (2026-04-16) it sends transactional mail from a Worker to any address, not only verified ones, through the `send_email` binding.
- **The catch is the plan.** Sending to arbitrary addresses (learners) needs the **Workers Paid plan ($5/month minimum per account)**. On Workers Free it only delivers to verified destination addresses on the account (changelog 2026-11-24), which is fine for the owner testing but not for learners.
- **Cost on Paid:** 3,000 emails/month included, then $0.35 per 1,000. Sends to verified addresses are free and don't count.
- **The failure alerts need nothing.** M0's alerts already go out through Cloudflare's own alerting (`Cloudflare.Alerting.CustomAlert` with `mechanisms.email`), not Resend. Only the magic link uses Resend.
- **Both options need a domain.** Resend's shared `resend.dev` sender only reaches the Resend account's own address; Cloudflare needs an onboarded sending domain that uses Cloudflare DNS.
- **Pick:** Cloudflare Email Sending, if the account is (or will be) on Workers Paid and the sending domain is on Cloudflare DNS. It removes a vendor, a secret and a fetch, and Alchemy beta.88 supports the binding. Stay on Resend if the account must stay on Workers Free, or the domain's DNS isn't on Cloudflare.

## What Cloudflare offers (Email Service)

Email Service has two parts ([overview](https://developers.cloudflare.com/email-service/)):

| Part | What it does | Status |
|---|---|---|
| Email Sending | Outbound transactional mail by Workers binding, REST API or SMTP | Public beta since 2026-04-16; SMTP beta since 2026-06-08 |
| Email Routing | Inbound mail: forward to verified addresses or hand to an Email Worker | GA, free and unlimited |

The older Email Routing "send from a Worker" path only reached verified addresses. That is what `research/alchemy-notes/domain-auth.md` (line ~526) described as "not suitable". It is now a legacy path; Email Sending with an onboarded domain is the one to use.

### Pricing ([pricing](https://developers.cloudflare.com/email-service/platform/pricing/))

| Plan | Outbound | Inbound |
|---|---|---|
| Workers Free | Free, verified destination addresses only | Unlimited |
| Workers Paid ($5/month min, [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)) | 3,000/month included, then $0.35 per 1,000 | Unlimited |

Accepted sends count toward the quota, including hard bounces. Sends rejected at the API (including suppressed addresses) don't.

### Limits ([limits](https://developers.cloudflare.com/email-service/platform/limits/))

- New accounts get a conservative daily quota that rises with good sending; the docs give no number. Over it, the binding throws `E_DAILY_LIMIT_EXCEEDED`. Increases are requested under Settings, Limits in the dashboard.
- Per-zone rate and burst limits (`E_RATE_LIMIT_EXCEEDED`).
- 50 recipients per message, 25 MiB per message, 16 KB of custom headers.
- Workers Free with a sending domain: verified recipients only (`E_RECIPIENT_PLAN_RESTRICTED`). Workers Paid: any recipient.

### Domain setup ([get started](https://developers.cloudflare.com/email-service/get-started/send-emails/))

- The domain must use Cloudflare DNS.
- Dashboard: Compute, Email Service, Email Sending, Onboard Domain. Cloudflare adds MX, SPF and DKIM on `cf-bounce.<domain>`, and `_dmarc` set to `p=reject` only if no DMARC record exists.
- Usually live in 5 to 15 minutes on Cloudflare DNS.

### Workers API ([Workers API](https://developers.cloudflare.com/email-service/api/send-emails/workers-api/), [send bindings](https://developers.cloudflare.com/email-service/configuration/send-bindings/))

```ts
const { messageId } = await env.EMAIL.send({ from: "tutor@example.com", to, subject, text })
```

- Binding options: `destination_address`, `allowed_destination_addresses`, `allowed_sender_addresses`.
- Errors are `Error`s with a `code` (`E_RECIPIENT_PLAN_RESTRICTED`, `E_SENDER_DOMAIN_NOT_AVAILABLE`, `E_EMAIL_SENDING_NOT_READY`, `E_DAILY_LIMIT_EXCEEDED`, `E_RATE_LIMIT_EXCEEDED`, `E_DELIVERY_FAILED` and others). A malformed message throws a plain `TypeError`.
- `from` is a bare address or `{ email, name }`; a "Name <addr>" string isn't documented.

## Alchemy 2.0.0-beta.88 support

Read from the published package (`lib/Email/*`):

- `Cloudflare.Email.SendEmail(id, { destinationAddress?, allowedDestinationAddresses?, allowedSenderAddresses? })`: an Effect that returns the `send_email` binding descriptor. No cloud resource.
- `Cloudflare.Email.Send(descriptor)`: binds it to the Worker and returns a client with `raw`, `send(message)` and `sendRaw(message)`. Failures are `SendEmailError` (tagged), with the binding's error as `cause`.
- `Cloudflare.Email.SendBinding`: the layer to provide, like `D1.QueryDatabaseBinding`.
- `Cloudflare.Email.SendingSubdomain({ zoneId, name, previewEnabled? })`: onboards a sending subdomain through the API. Not used in the draft: one subdomain per zone is shared by every stage, so a per-stage resource would clash. Onboard once in the dashboard instead.
- Under `alchemy dev`, `send()` writes `.eml` files to `.alchemy/local/email` instead of sending; `.pipe(Alchemy.remote())` on the descriptor sends for real.
- The JSDoc in beta.88 still says "verified destination" in places; that describes the old Email Routing path. The binding itself passes no restriction unless you set one.

## Compared with Resend for M0

| | Cloudflare Email Sending | Resend |
|---|---|---|
| Reach any learner | Workers Paid only | Yes, with a verified domain |
| Cost at M0 volume | Included in Workers Paid ($5/month account minimum); 3,000/month then $0.35 per 1,000 | Free: 3,000/month, 100/day; Pro $20/month for 50,000 ([pricing](https://resend.com/pricing)) |
| Domain | Must be on Cloudflare DNS; one-click onboarding | Any DNS; add records by hand ([resend.dev only reaches your own address](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain)) |
| Secret | None (binding) | `RESEND_API_KEY` |
| Code | Binding, typed error codes | `fetch` to api.resend.com |
| Local dev | Mail saved as `.eml` files | Real sends, or a stub |
| Maturity | Public beta | GA |
| Daily cap for a new account | Unstated, rises over time | 100/day on Free |

Failure alerts: unchanged either way, since they already use Cloudflare alerting.

## Pick and what M0 would change

**Pick Cloudflare Email Sending**, given the account is on Workers Paid (or the owner is fine adding it) and the mail domain is on Cloudflare DNS. Otherwise keep Resend; the draft is easy to drop.

Draft change: `research/cloudflare-email/m0-cloudflare-email.patch` (apply with `patch -p1` from `tutor/`). It applies cleanly to `tutor/` as of 2026-12-17 11:50 UTC. It is not applied to `/mnt/project-files/tutor`.

- `apps/api/src/mail.ts` (new): `sendMagicLinkEmail(sender, from, to, url, onFailure)`. Logs the binding's error code (never the address) through `logFailure("magic_link_email", { code })` and throws.
- `apps/api/src/worker.ts`: drops `RESEND_API_KEY` and the Resend `fetch`; binds `Cloudflare.Email.SendEmail("MAIL", { allowedSenderAddresses: [MAIL_FROM] })` through `Cloudflare.Email.Send`, takes the raw binding on the first request (as with the Failures dataset), and adds `Cloudflare.Email.SendBinding` to the provided layers.
- `apps/api/test/mail.test.ts` (new): send, coded failure, and uncoded errors.
- `README.md`: drops `RESEND_API_KEY`, adds the onboarding step, the bare `MAIL_FROM` rule, the Paid-plan note and the local `.eml` behaviour.
- No infra change: no new resource or secret.

Checked 2026-12-17 on a copy with the project's packages installed: `pnpm typecheck` (9 of 9 packages), `pnpm test` (all pass, including the 3 new mail tests in apps/api) and `pnpm lint` all pass. The patch still applies cleanly to `tutor/`. Not checked: a real send, which needs Workers Paid and an onboarded domain.

What the owner would set up:

1. Confirm or move the Cloudflare account to Workers Paid.
2. Have the mail domain on Cloudflare DNS and onboard it under Email Sending.
3. Set `MAIL_FROM` to a bare address on it; drop `RESEND_API_KEY`.
4. To test on Workers Free first, verify his own address under Email Routing destination addresses; mail to it goes through free.

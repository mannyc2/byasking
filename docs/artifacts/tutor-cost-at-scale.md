# Tutor cost at scale

Dec 1, 2026

## Summary

The Cloudflare side can serve a million monthly active learners for about $3,500 a month, a third of a cent each, if Durable Objects stay hibernatable and D1 stays off the request path. The design as written would cost about $17,400. The hosted agent is the only line that can get expensive: a quarter of learners on it would cost $77,500 a month on Claude Haiku 5.5 or $1.34M on Claude Sonnet 5.5.

Top three recommendations:

1. **Keep the hosted agent cheap.** Make the learner's own agent the default, pick Haiku 5.5 unless a tutoring eval says it falls short, cache a stable prompt prefix and meter a budget per learner. This saves 94% against Sonnet 5.5 at any scale, and caching alone saves 70 to 75% on any model.
2. **Serve every MCP protocol version statelessly** and drop the legacy session object. That removes 63% of the Cloudflare bill at a million learners, about $11,000 a month, and the design's open risk of sessions breaking after hibernation.
3. **Resolve tokens inside the learner object and set alarms only when something will happen.** This saves about $1,700 a month at a million learners and, more importantly, removes D1's single-database throughput ceiling from every MCP call.

The rest: fewer rows per write (the table-design thread's job), a lint rule that keeps objects hibernatable, edge caching for public responses, and cold storage in R2 later. What changes in the system design and the table design is in the last section.

## Usage assumptions

One active learner is someone who tutors in a given month. Learner counts below mean monthly active learners; registered but idle learners cost only storage and any alarms we set for them.

| Per active learner, per month | Assumption | Why |
| --- | --- | --- |
| Tutoring sessions | 13 (3 a week) | Spaced review plus new material |
| MCP requests per session | 25: 15 record\_check, 2 note\_misconception, start and end, 3 reads, 3 protocol calls | One check per question asked |
| MCP requests | 325 | 13 × 25 |
| Web app | 8 visits, 6 API calls each, a live socket open about 10 minutes | Checking progress while an agent tutors |
| Rows written per record\_check | 12, counting index entries | events (3), payloads (2), skill\_state (2), idempotency (1), rate buckets (2), audit (1), quota counter (1) |
| Rows read per MCP call | 10 | Idempotency, rate buckets, skill state, events since the last projection |
| Learner object storage | 2 MB after a year, 5 MB if they use the hosted agent | Events about 500 bytes, payload text, chat history |
| Hosted agent, if used | 50 model calls per session, about 15,000 tokens of context each, 300 output tokens each | System prompt plus tools about 9,000 tokens, the rest conversation |
| Share of actives on the hosted agent | 25% | Most learners bring Claude Code or claude.ai; shown separately so it can be changed |

Every figure is an estimate to be replaced by real numbers from logs once the first milestone ships. The conclusions hold even if usage is 5 times higher, because the platform side stays below a cent per learner.

## Platform pricing and limits

On Workers Paid, a row written costs 1,000 times a row read, and a Durable Object costs nothing for duration while it is idle. Those two facts drive most of the recommendations. Figures were read on Cloudflare's and Anthropic's own pages on 2026-12-01; the page's last-updated date is in Sources.

| Product | Included each month (Paid) | Price beyond that | Limits that shape the design |
| --- | --- | --- | --- |
| [Workers](https://developers.cloudflare.com/workers/platform/pricing/) | $5 base, 10M requests, 30M CPU-ms | $0.30 per million requests, $0.02 per million CPU-ms | No duration or egress charge; static assets free; Free plan is 100,000 requests a day and 10 ms CPU |
| [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing) requests | 1M | $0.15 per million | Alarms and RPC sessions count as requests; incoming WebSocket messages bill at 20:1; outgoing messages and auto-responses are free |
| Durable Objects duration | 400,000 GB-s | $12.50 per million GB-s | Billed on 128 MB of wall-clock time; idle objects eligible for hibernation aren't billed; a WebSocket accepted without the Hibernation API bills the whole time it's open |
| Durable Objects SQLite | 25B rows read, 50M rows written, 5 GB-month | $0.001 per million read, $1.00 per million written, $0.20 per GB-month | Deletes and each setAlarm count as rows written; 10 GB per object; soft limit 1,000 requests a second per object |
| [D1](https://developers.cloudflare.com/d1/platform/pricing/) | 25B rows read, 50M rows written, 5 GB | Same row prices, $0.75 per GB-month | An indexed write adds a row written; 10 GB per database; one query at a time, about 1,000 queries a second at 1 ms each |
| [Workers KV](https://developers.cloudflare.com/workers/platform/pricing/) | 10M reads, 1M writes | $0.50 per million reads, $5.00 per million writes | 1 write a second per key; changes can take 60 seconds or more to reach other locations |
| [R2](https://developers.cloudflare.com/r2/pricing/) | 10 GB, 1M Class A, 10M Class B | $0.015 per GB-month, $4.50 / $0.36 per million operations | Egress free |
| [Queues](https://developers.cloudflare.com/queues/platform/pricing/) | 1M operations | $0.40 per million | A message is about 3 operations |
| [Workflows](https://developers.cloudflare.com/workflows/reference/pricing) | 500,000 steps, 1 GB | $0.80 per 100,000 steps, Workers request and CPU prices | Only account deletion uses it |
| Cron Triggers, Rate Limiting binding | 1,000 crons per account | No separate charge for crons; no price published for the binding | The binding counts per location, so it's approximate |
| [Claude API](https://platform.claude.com/docs/en/about-claude/pricing) | None; no free tier | Haiku 5.5 $0.10 in, $0.50 out per million tokens; Sonnet 5.5 $2 / $10; Opus 5.5 $4 / $20 | Cache reads 0.1× on Haiku, 0.05× on Sonnet and Opus 5.5; 5-minute cache writes 1.25×; Haiku 5.5 prices rise fivefold above 100,000-token prompts |
| [Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/) | 10,000 neurons a day | $0.011 per 1,000 neurons; Llama 3.3 70B $0.293 in, $2.253 out per million tokens | Listed for comparison; not proposed for tutoring |

Three things couldn't be confirmed on an official page: whether SQLite storage billing for Durable Objects has started (it was due on 2026-01-07; the model assumes it has), what the Rate Limiting binding costs, and whether the Cache API is billed separately from Worker requests. None changes a recommendation. Workers Logs move to Cloudflare Observability pricing from today, 2026-12-01.

## Cost model

With the recommended changes, Cloudflare costs about a third of a cent per active learner a month at a million learners: $3,500 a month against $17,400 for the design as written. The hosted agent, if a quarter of learners use it on our key, costs 15 to 400 times as much as everything else combined.

| Monthly active learners | Cloudflare, current design | Cloudflare, recommended | Hosted agent on Haiku 5.5 | Hosted agent on Sonnet 5.5 | Total, recommended + Haiku |
| --- | --- | --- | --- | --- | --- |
| 1,000 | $11 | $5 | $78 | $1,340 | $83 |
| 10,000 | $123 | $18 | $775 | $13,400 | $793 |
| 100,000 | $1,640 | $300 | $7,750 | $134,000 | $8,050 |
| 1,000,000 | $17,360 | $3,520 | $77,500 | $1,340,000 | $81,000 |

How the rows are built:

- Each active learner brings three registered learners in total; idle ones pay storage and, in the current design, alarm wake-ups.
- Cloudflare figures include the $5 base fee and every included allowance, so the 1,000-learner row is almost all base fee.
- The current design assumes 30% of MCP traffic still uses the legacy session lane and that each session object stays awake for the length of a session, as it would while holding an SSE stream or an Effect timer. Without that assumption the current design's bill at a million learners falls to about $6,400, still nearly twice the recommended one.
- Hosted agent figures assume 25% of actives use it on our key, from Hosted agent LLM cost. Learners on their own agent or their own key add nothing.
- Per active learner, the recommended design costs $0.005 at 1,000 learners and $0.0035 at a million on Cloudflare. A hosted-agent learner adds $0.31 on Haiku 5.5 or $5.36 on Sonnet 5.5.

The model is a Python script in the project folder at research/cost-model/cost.py; change the assumptions there and rerun it.

## Biggest cost drivers

Outside the hosted agent, the bill at a million learners comes from Durable Objects kept awake, rows written and storage. Requests and CPU, the usual worry on Workers, are under 2% of it.

| Line at 1,000,000 active learners | Current design | Recommended | What drives it |
| --- | --- | --- | --- |
| Durable Object duration | $10,990 | $13 | Legacy session objects awake through a session; alarm wake-ups for idle learners |
| Durable Object rows written | $3,520 | $1,870 | 12 rows per check, setAlarm on every write, alarm writes for idle learners |
| Durable Object storage | $1,350 | $1,350 | 3 million registered learners at 2 MB, hosted-agent chat history at 5 MB |
| D1 | $1,250 | $0 | A token lookup and a last-used write on every MCP request |
| Workers requests and CPU | $170 | $170 | 380 requests per learner at 8 ms CPU |
| Durable Object requests | $80 | $57 | The legacy lane's extra hop; alarms |
| Workers KV | $0 | $60 | OAuth token checks by workers-oauth-provider |
| Total | $17,360 | $3,520 |  |

Two drivers aren't money but matter more:

- **D1 throughput.** A million learners make about 325 million MCP requests a month, 125 a second on average and several hundred at the evening peak. With a D1 read and write on each, one D1 database, which runs one query at a time at about 1,000 a second, would be near its ceiling and start returning overloaded errors. Taking D1 off the request path removes that ceiling.
- **Hibernation is easy to break in Effect.** A Durable Object is billed for every second it can't hibernate. A forked fiber with a schedule, an Effect.sleep, a long-lived McpServer holding a session, an open SSE response or a WebSocket accepted without the Hibernation API each keep it awake. At $12.50 per million GB-s that is $4.05 per object kept awake around the clock for a month, which at a million learners is the whole budget many times over.

## Architecture recommendations

Eight changes, in order of what they save. Savings are at a million monthly active learners unless stated.

| # | Change | Saves | Cost of doing it |
| --- | --- | --- | --- |
| 1 | Hosted agent: own agent as the default path, Haiku 5.5 chosen by eval, cached prompt prefix, per-learner budget | $1.26M a month against Sonnet 5.5 with caching (94%); caching alone cuts any model's bill by 70 to 75% | An eval of 50 transcripts; metering code in the learner object |
| 2 | Serve every MCP protocol version statelessly; drop the legacy session object | $10,990 a month, 63% of the Cloudflare bill | Older clients' session id becomes a signed value checked per request |
| 3 | Resolve tokens in the learner object, not D1 | $1,250 a month and the D1 throughput ceiling | Token format carries the object id; token table moves into the object |
| 4 | Alarms only when a nudge or delayed final is pending; no hourly sweep over all learners | 60 million alarm wake-ups a month for idle learners and a setAlarm on every write, about $420 | Due reviews are computed when read, as they already can be |
| 5 | Fewer rows per write | About $1,240 a month (12 rows per check down to 7) | Table design; see the last section |
| 6 | Keep objects hibernatable | Avoids $4.05 per object per month for any object kept awake | A lint rule and a test |
| 7 | Static and public responses from the edge, never an object | Small, but keeps floods away from objects | Cache headers |
| 8 | Move cold chat history and old payload text to R2 | $0.185 per GB-month (R2 is 13 times cheaper than object storage); about $1,000 a month once learners average 5 MB | A later optimization, not for M0 |

### 1. Hosted agent

The details are in Hosted agent LLM cost. The architectural point is that the hosted agent is the only part of the system whose cost scales with tutoring minutes rather than with rows. Keep it off the default path, meter it per learner in the learner object, and give the platform key its own Anthropic workspace and spend limit.

### 2. Stateless MCP for every protocol version

The current design routes clients on older protocol versions to a session object running a long-lived McpServer. That object must stay in memory to keep the session, so it either breaks after hibernation (the design's open risk) or is kept awake and billed for duration.

Instead, serve all versions from the Worker with a request-scoped McpServer:

- Answer initialize with an Mcp-Session-Id that is a signed value (protocol version, client, issued time), checked on each request. Nothing is kept in memory between requests.
- Answer every POST with application/json, never an SSE stream. The spec allows either.
- Answer GET on /mcp with 405. No tool sends server-initiated messages, so no standing stream is needed.

This is the stateless mode the MCP spec and SDKs support, and it makes a timed-out call safe to retry because writes are already idempotent.

### 3. Tokens resolved in the learner object

Today every MCP request reads D1 to find the token and, to show last-used time, likely writes it too. Put the learner object's id in the token instead (stp\_, then the object id, then 30 random characters and the CRC32). The Worker checks the CRC offline, rejects garbage without touching storage, and routes straight to the object, which holds its own token hashes, checks the hash and scopes, and records last-used at most once an hour. Revoking stays instant because it's a write in the same object. EU jurisdiction should come free, because an object id made in a jurisdiction carries it; confirm that in M0.

OAuth access tokens are checked by workers-oauth-provider, which keeps its state in Workers KV (a binding named OAUTH\_KV), not D1. Put the learner object id in the grant's props so the same direct routing works. KV reads cost $0.50 per million, about $60 a month at a million learners.

### 4. Alarms only when something will happen

Due reviews don't need an alarm: get\_due\_reviews and the Today page compute what's due from skill\_state when asked. An alarm is only needed to send a nudge (off by default) or to open the delayed final. So:

- Set an alarm only when one of those is pending, and only when its time changes, since each setAlarm is a row written.
- Re-arm on any wake if the alarm is missing.
- Replace the hourly sweep with a daily cron over a small D1 table of learners with nudges on, written only when that setting changes.

### 5. Fewer rows per write

Rows written are the main per-request storage cost and the only one that grows with use. The table-design thread should aim for 7 rows per record\_check, mainly by dropping secondary indexes on hot tables and folding the audit row into events. Details are in the last section.

### 6. Keep objects hibernatable

Add a lint rule and a test: no Effect.fork with a schedule, no Effect.sleep and no setTimeout inside object code; the live socket uses the Hibernation API with setWebSocketAutoResponse for heartbeats, so pings neither wake the object nor bill a request. Long work (text checks, email) runs in the Worker or a queue, never in the object.

### 7. Keep the edge in front

OAuth metadata, the skill file, the tool list and the web app are the same for everyone. Serve the web app as static assets (free) and the metadata with Cache-Control so they never reach an object. Reads of learner data should still go to the learner object: a cached projection in KV would cost $5 per million writes on every change, far more than the $0.15 per million object request it saves. D1 read replicas aren't needed once D1 is off the request path.

### 8. Cold storage later

Object storage at $0.20 per GB-month is the largest line that doesn't shrink. Once chat history and payload text grow, move turns older than 30 days to R2 at $0.015 and keep only summaries in the object. Not worth building before storage passes a few hundred dollars a month.

## Hosted agent LLM cost

A hosted-agent learner costs $0.31 a month on Claude Haiku 5.5 and $5.36 on Claude Sonnet 5.5, with prompt caching. That is 60 to 1,500 times what the same learner costs on Cloudflare, so the hosted agent is the only line that matters at scale.

| Model | Per session, cached | Per learner-month, cached | Per learner-month, no caching |
| --- | --- | --- | --- |
| Claude Haiku 5.5 | $0.024 | $0.31 | $1.07 |
| Claude Sonnet 5.5 | $0.41 | $5.36 | $21.45 |
| Claude Opus 5.5 | $0.82 | $10.72 | $42.90 |

Prices are Anthropic first-party list prices read on the pricing page on 2026-12-01. The session shape is in Usage assumptions: 50 calls, 15,000 tokens of context each, 1,000 new tokens per call written to a 5-minute cache, 2 full cache misses per session when the learner pauses past 5 minutes, and 300 output tokens per call including thinking at low effort.

What keeps it cheap:

1. **Make the learner's own agent the default path.** Claude Code, claude.ai and Cursor over MCP cost us nothing for inference. Bring-your-own-key on the Chat page costs us nothing either. The hosted agent on our key is a convenience for learners without one.
2. **Pick the model by eval, starting with Haiku 5.5.** It is 17 times cheaper than Sonnet 5.5 per session. Run the same 50 tutoring transcripts through both, grade them on the rules in SKILL.md, and use Sonnet only if Haiku falls short. Set effort to low; tutoring turns are short and effort mostly buys thinking tokens.
3. **Cache a stable prefix.** Order the request as tools, then SKILL.md as the system prompt, then the conversation, with nothing that changes per request (dates, learner state, ids) before the last cache breakpoint. Learner state goes in tool results or a mid-conversation system message, which leaves the cached prefix intact. Caching cuts the bill by 70 to 75%. Built 2026-12-24 (`packages/agent/src/prompt.ts` and `clientMap.ts`); until then nothing was cached.
4. **Keep prompts under 100,000 tokens on Haiku 5.5.** Above that its price rises fivefold for the whole request. Cap a chat at one topic session and start the next session from a short summary rather than the full history.
5. **Choose the cache lifetime from real gaps.** Learners pause to think. If logs show most pauses run 5 to 60 minutes, the 1-hour cache (2× write instead of 1.25×) is cheaper than repeated misses; if most are under 5 minutes, stay on the default.
6. **Meter every call in the learner's object.** Record input, cache and output tokens from each response, enforce a monthly budget per learner (warn at 80%, stop at 100%), and run the platform key in its own Anthropic workspace with a spend limit. A $1 monthly budget on Haiku 5.5 covers about 40 sessions.

The Batch API's 50% discount doesn't apply: tutoring is interactive. Message threads (beta) shrink requests but not the price.

## Free tier, abuse and rate limiting

Run on Workers Paid from the first deploy, offer learners a free tier on their own agent, and stop abuse at the cheapest layer that can recognize it.

**Our Cloudflare plan.** Workers Free allows 100,000 requests a day and 10 ms of CPU per request. An Effect 4 Worker that decodes Schema and hashes a token can pass 10 ms on a cold start, and a few hundred learners would hit the daily cap. Paid is $5 a month and covers the first 10,000 learners almost entirely.

**A free tier for learners.** A learner on their own agent costs under half a cent a month to serve, so the MCP path can be free with the quotas the design already has (2,000 topics, 500,000 events, 200 MB). The hosted agent on our key is the only part that needs a limit: either bring-your-own-key only on the free tier, or a small monthly budget on Haiku 5.5 (25 cents covers about 10 sessions).

**One free lesson, built 2026-12-24.** Someone new, with no agent and no key, couldn't be taught at all. So each account gets one lesson on our key, and can't have more than we mean to give:

- *Each account* gets 10 cents, once, for life (`BILLING_FREE_CENTS`). At our estimate of 5 to 7 cents that is a lesson and a little more. It isn't a monthly allowance, so an account that stays free costs nothing after it.
- *Everyone together* gets $20 a month (`BILLING_FREE_MONTH_CENTS`), about 300 first lessons. Past it the lesson page offers an agent, a plan or a key instead, and the Worker logs a warning once. This is what holds when someone makes accounts by the hundred.
- *Drafting a course* costs about a tenth of a cent and comes out of the same money. An account that pays nothing gets ten drafts, so a script can't spend its lesson on them.

Either amount can be 0, which turns the free lesson off. The estimate has to be checked against the real API's usage on the `dev` stage before the amounts are trusted.

**Signing up costs almost nothing.** A Durable Object exists only once something is written to it, so create the learner's object on their first write, not at sign-up. An account that never tutors costs one D1 row.

Abuse controls, cheapest first:

1. **WAF rate limiting rules** on the three hostnames for floods by IP. Requests blocked there never reach the Worker.
2. **Token checks with no storage.** The CRC32 in every token lets the Worker reject a malformed or guessed token before any D1, KV or object call. Requests with no token get HTTP 401 from the Worker alone.
3. **The Rate Limiting binding per token** (120 a minute, as designed). It counts per location, so it's approximate; it exists to keep a runaway agent from waking the object hundreds of times a second.
4. **Exact limits in the learner object**, checked inside the write transaction, for the rules that must hold (writes per minute per token, daily quotas).
5. **Turnstile and a send limit on magic links**, since each email costs money and can be used to spam an address.
6. **The hosted agent's own guard rails:** per-learner monthly budget, a cap on turns per session, a max\_tokens on every call and a spend limit on the platform workspace.

**Watch the bill.** Workers Logs moves to Cloudflare Observability pricing today, 2026-12-01. Sample request logs rather than logging every MCP call, and add an alert on Durable Object duration: it should stay near zero, and a rise means something stopped hibernating.

## What this changes

### In the system design

| Area | Change |
| --- | --- |
| MCP lanes | One stateless lane for every protocol version: request-scoped McpServer, signed session ids for older clients, JSON responses only, 405 on GET. The legacy session object class goes, and so does the M0 spike on it. |
| Auth on the request path | Personal tokens carry the learner object id and are checked inside the learner object. D1 is no longer read on MCP requests. |
| OAuth state | Lives in Workers KV, where workers-oauth-provider keeps it, with the learner object id in each grant's props. Not in D1. |
| Background work | Alarms only for a pending nudge or delayed final, set only when their time changes. A daily cron over learners with nudges on replaces the hourly sweep. |
| Durable Object code | Must stay hibernatable: no timers, scheduled fibers or long-lived servers; live socket on the Hibernation API with auto-response heartbeats. Enforced by a lint rule and a test. |
| Learner object creation | On first write, not at sign-up. |
| Hosted agent | Haiku 5.5 unless an eval says otherwise, effort low, cached prefix, per-learner token metering and budget, own workspace and spend limit. |
| Edge | WAF rate limiting rules in front; static assets and cached metadata never reach an object. |
| Observability | Sampled logs; an alert on Durable Object duration. |

### For the table-design thread

These follow from pricing and should shape the tables; the tables themselves are that thread's call.

1. **A row written costs 1,000 times a row read** ($1.00 against $0.001 per million) in both the learner object and D1, and every index on a written column adds a row written. On per-learner tables, which hold hundreds or thousands of rows, prefer a scan to a secondary index. Index only what a hot read can't do without: events by event\_id, skill\_state by skill.
2. **Target 7 rows written per record\_check**, down from about 12. The events table can be the audit log, since it already records the actor. The stored result for an event\_id can live on the event row, leaving the idempotency table for derived keys only. Rate-bucket state can be written only when a bucket is close to its limit.
3. **Rows are counted, not bytes.** One wider row with a JSON column costs the same to write as a narrow one, so prefer one row per fact over child rows.
4. **Token table moves into the learner object:** hash, prefix, last four, scopes, expiry, last-used written at most hourly. D1 keeps accounts, identities, email to learner object id, jurisdiction and tombstones, and the small nudges-on list for the daily cron. No token hashes and no mirror of due dates in D1.
5. **Keep D1 small.** Its storage is $0.75 per GB-month against $0.20 in a Durable Object, and the database is capped at 10 GB.
6. **setAlarm and deletes count as rows written.** Expire idempotency rows a few at a time inside existing write transactions, not with a sweep or an alarm of their own.
7. **Plan for cold storage.** Keep chat turns and payload text separate from the rows the projection reads, so they can later move to R2 without touching the event log.

## Sources

All pages opened on 2026-12-01; the date in brackets is the page's own last-updated date where it shows one.

- [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) (2026-11-18)
- [Workers limits](https://developers.cloudflare.com/workers/platform/limits) (2026-11-25)
- [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing) (2026-11-13)
- [Durable Objects limits](https://developers.cloudflare.com/durable-objects/platform/limits) (2026-11-13)
- [Durable Objects SQLite storage billing changelog](https://developers.cloudflare.com/changelog/2026-01-07-durable-objects-sqlite-storage-billing)
- [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) (2026-10-30)
- [D1 limits](https://developers.cloudflare.com/d1/platform/limits) (2026-11-30)
- [D1 read replication](https://developers.cloudflare.com/d1/best-practices/read-replication/) (2026-08-10)
- [Workers KV limits](https://developers.cloudflare.com/kv/platform/limits) (2026-10-30) and [how KV works](https://developers.cloudflare.com/kv/reference/how-kv-works/) (2026-04-21)
- [R2 pricing](https://developers.cloudflare.com/r2/pricing/) (2026-10-30)
- [Queues pricing](https://developers.cloudflare.com/queues/platform/pricing/) (2026-10-30)
- [Workflows pricing](https://developers.cloudflare.com/workflows/reference/pricing) (2026-11-04)
- [Rate Limiting binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) (2026-11-12)
- [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) (2026-11-18)
- [Claude API pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- [workers-oauth-provider README](https://raw.githubusercontent.com/cloudflare/workers-oauth-provider/main/README.md)
- [Socratic tutor: system design](system-design.md), the design this costs
- The cost model: research/cost-model/cost.py in the project folder

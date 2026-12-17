# Effect 4.2.1: questions only the owner can settle

From the first pass over every effect export (notes/effect.jsonl, 2026-12-15). Each has a recommended answer. When the owner answers, the matching notes rows get `decided` and any design-doc change is listed for the system design.

## Most important (answered 2026-12-16)

The owner took the recommended answer on all 8. The settled rows in notes/effect.jsonl carry `decided: 2026-12-16`. Answer 2 is a convention rather than a row: a module row's `use` means its exports are approved to call as needed, and only specific export rows add patterns or avoids.

1. ✓ **Keep effect/cluster and effect/workflow as avoid, with no spike of running them on Durable Objects through @effect/platform-cloudflare?** Recommend yes. Alarms, the queue, cron and one Cloudflare Workflow already cover every durable need, and the Learner object is already the single writer (system design L120).
2. ✓ **Does module-level "use" mean "approved, call any export as needed"?** Recommend yes. Otherwise every Array or Schema helper would need its own row; specific rows still carry the patterns and the avoids.
3. ✓ **Ban effect/Data with a lint rule, next to the four Ratstack rules?** Recommend yes. Data types have no codec, and every domain type crosses the events table, the live socket, MCP or HttpApi. Use Schema.TaggedError, Schema.TaggedStruct with TaggedUnion, and UiSchema.TaggedEnum for UI messages.
4. ✓ **Build the web app's queries and Commands with UiHttpApi (new in 4.2.1) instead of writing them by hand?** Recommend yes. QueryService and CommandService come straight from TutorApi endpoints; LearnerLive stays a hand-written StreamService.
5. ✓ **Allow `style-src-attr 'unsafe-inline'` in the web app's CSP?** Recommend yes. The kit's Meter, Progress, Dialog, Menu, Select, Toast and VirtualList set style attributes, so the CSP as written (L711) breaks them. Inline scripts stay blocked.
6. ✓ **Count text caps in code points (Schema.isMaxCodePoints) rather than isMaxLength?** Recommend yes. isMaxLength counts UTF-16 units, but the JSON Schema maxLength agents see counts code points.
7. ✓ **Schema-encode everything that crosses the Learner object's RPC stub, and use TaggedStruct (not TaggedClass) for events?** Recommend yes. Structured clone drops classes, so TaggedError and DateTime instances arrive as plain objects.
8. ✓ **Add a time zone field to record_check (or take it from the learner's settings) for the one-rating-per-local-day rule (L558)?** Recommend a field on the check, TimeZoneNamedFromString, falling back to the learner's setting.

## Server and data (answered 2026-12-16)

The owner took the recommended answer on all of 9 to 32. Rows they touch in notes/effect.jsonl carry `decided: 2026-12-16`; questions 9, 11 and 29 change the design rather than any one row.

9. ✓ Should ReviewScheduler expose a pure function that takes `now`, so the projection can run inside transactionSync? Recommend yes; an Effect-returning `next` can't be called there.
10. ✓ Does the L220 ban on hand-rolled surfaces cover only the HttpApi builders (HttpApi.make, groups, endpoints, HttpApiBuilder), leaving HttpApiClient.make in apps/web and HttpApiMiddleware tags in core? Recommend yes; the design itself puts HttpApiClient.make in apps/web.
11. ✓ Move TutorApi out of core/src/surfaces.ts into a browser-safe module? Recommend yes; surfaces.ts also builds handlers, which apps/web must not import.
12. ✓ Keep typed errors on the web API rather than RFC 9457 problem bodies, with decode failures mapped to TextRejected 422? Recommend yes.
13. ✓ Should capability hold the error to HTTP status map, so domain never imports http-api? Recommend yes.
14. ✓ Should every limit, including a hosted-agent free tier, live in the object's rate_buckets rather than effect RateLimiter? Recommend yes.
15. ✓ Must EventId be strict UUIDv7? Recommend any UUID (isUUID with no version); order comes from seq and agents often mint malformed v7s.
16. ✓ Should the server validate skill-map prerequisites (same topic, no cycles) and compute next_skill from them with effect/Graph? Recommend yes, in a pure domain function; the design mentions prerequisites but never says where they are checked.
17. ✓ Option inside domain code, converted to null at contract edges? Recommend yes.

## MCP and the hosted agent (answered 2026-12-16)

18. ✓ Should the hosted agent's toolkit leave out manage tools? Recommend yes, via a scope filter in capability; there is no step-up inside the chat.
19. ✓ Which older protocol versions should the legacy lane accept? Recommend 2025-11-25 only, unless the client check (L1170) finds older ones; from 2025-11-25 bad input comes back as isError, as L42 needs.
20. ✓ Store chat history as Chat exportJson in chat_turns through LearnerStore, rather than Chat.Persistence? Recommend yes; it exports and deletes with the learner.
21. ✓ Hosted agent replies: SSE on the SendTurn response rather than the live socket? Recommend SSE; the agent runs in the Api Worker, not the object.
22. ✓ Render hosted-agent replies as plain text, not Markdown? Recommend plain text; Effect UI's Markdown allows https images and links, a way out for injected text.
23. ✓ Automatic fallback from a BYO key to the platform key in M4? Recommend no; it spends platform money silently.

## Auth and crypto (answered 2026-12-16)

24. ✓ CSRF on the OAuth consent page as an HMAC-signed token (effect/crypto Mac)? Recommend yes; the design says CSRF there is ours (L695).
25. ✓ Separate Config.Redacted secrets rather than one root secret with HKDF? Recommend separate.
26. ✓ Should apps/cli call the web API over HTTP rather than run handlers locally? Recommend HTTP; apps/cli may not import cartridges (L213-215).

## Observability (answered 2026-12-16)

27. ✓ Workers Logs plus a log-based alert for cron failures and the DLQ in M0, then OTLP export (Otlp.layerJson with the Flusher drained in waitUntil) once there is a backend? Recommend yes; without an exporter, Effect.fn spans and Metric values are invisible.
28. ✓ No error tracker through ErrorReporter in M0? Recommend no tracker yet.

## Frontend (answered 2026-12-16)

29. ✓ Name UI messages for intent (RequestedRaiseLevel) rather than gesture (ClickedRaiseLevel)? Recommend yes; a click on the web is a key press in the terminal UI. Affects the replan.
30. ✓ Use AlertDialog for void, revoke and delete confirms? Recommend yes.
31. ✓ Write our own static pages (marketing, help, a SKILL.md page) in Markdown compiled at build time with MarkdownVite? Recommend yes if we write any; it never touches stored text.
32. ✓ Should L959 say plays (not scenes) render with TestHost? Recommend yes; a Scene is pure, HtmlPlay mounts on TestHost.

## Notes that aren't questions

- Effect UI modules are marked experimental from 4.2.1, so they can break in patch releases; the exact pin matters even more.
- The iOS export looks best served by @effect/ui-native, which already implements Renderer.Host; that belongs to the Effect UI replan.

# The other 27 libraries: questions only the owner can settle

From marking what the M0 code uses (usage/m0.json, made by tools/m0-usage.mjs on 2026-12-17) in every library except effect and @alchemy.run/cloudflare, which were settled on 2026-12-16. Each question has a recommended answer. When the owner answers, the matching notes rows get `decided` and any design change is listed for the system design.

M0 imports from 9 of the 29 libraries: effect, @alchemy.run/cloudflare, alchemy, @alchemy.run/better-auth, better-auth, @cloudflare/workers-oauth-provider, @effect/sql-d1, @effect/vitest and @cloudflare/workers-types. 188 exports in all. Every export it uses is now `use` in the notes, with where, how and the file and line. The rest carry the earlier proposals, plus a module row for each library saying what it's for or why we skip it.

## Questions

1. **Keep M0's hand-written SQL migrations and drop Drizzle from the plan?** Recommend yes. The design's Stack table says "Drizzle 1.0.0-rc.5 for migrations only", but M0 writes both sets of migrations by hand (packages/learner-store/src/migrations.ts for the Learner object, packages/auth/src/schema.ts for D1) and imports nothing from Drizzle. The schema is small, the Learner object already applies its steps on first wake, and the risks table flags Drizzle's release-candidate API. A yes removes drizzle-orm, drizzle-kit, @alchemy.run/drizzle and @better-auth/drizzle-adapter from libraries.json and from the M0 package.json files, and changes the Stack row and the Drizzle risk row.
2. **Add CloudflareTracer.layer from @effect/platform-cloudflare in M0?** Recommend yes. It sends every Effect.fn span to Cloudflare's own Workers traces, so spans are visible before any OTLP backend exists (settled Effect question 27 keeps OTLP for later). It's one Layer in the Worker and the Learner object, marked experimental. The rest of that package runs effect/cluster or effect/workflow, which stay avoided (settled Effect question 1).
3. **Accept three fixes where M0 departs from rows settled on 2026-12-16?** Recommend yes to all three.
   - `Cloudflare.WorkerExecutionContext` is settled as skip, but M0 needs it to hand the raw env and context to workers-oauth-provider (apps/api/src/worker.ts:104). Change the row to use, for that purpose only.
   - `Effect.promise` is settled as avoid, and M0 wraps the OAuth library's fetch in it (apps/api/src/worker.ts:158), so a rejection there becomes a defect rather than a 503. M0 switches to `Effect.tryPromise`.
   - `DateTime.formatIsoDateUtc` is settled as avoid, and M0 uses it when no time zone is known (packages/domain/src/rules.ts:51). Allow it only as the last fallback, after the check's zone and the learner's setting (settled Effect question 8), and say so on the row.

## Found while marking, no decision needed

- The design's `Test.make({ dev: true })` is `make` in `@alchemy.run/test/Vitest`. M0 lists @alchemy.run/test but has no deployed-stage tests yet; those wait on Cloudflare credentials.
- ts-fsrs 5.4.2 seeds fuzz from the review time, reps and difficulty times stability, so the same card and time give the same interval on replay. That answers the design's open question on fuzz. It was read from the package source, not run.
- @alchemy.run/frontend-frameworks is used only through `Cloudflare.Website.EffectUI`; M0 imports nothing from it directly, but the site build needs it.
- M0 sends mail with one fetch to Resend's REST endpoint, so the `resend` SDK is marked skip.
- @open-spaced-repetition/binding is a native Node addon and can't run in a Worker, so it's marked avoid.

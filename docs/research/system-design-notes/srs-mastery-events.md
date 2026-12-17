# SRS, mastery estimation, and learning-record storage: research notes

Slice: learning-science algorithms and how to store learning records, for the hosted Socratic tutor. Every fact has a source next to it.
Tags: **[read]** = taken from the cited page. **[inf]** = my inference or design judgment. **[mem]** = standard textbook result checked against the cited source where I could.

---

## 1. SM-2 vs FSRS

### SM-2 (as Anki implements it)
- Each graduated card has an ease. **Default 2.5** [read] https://docs.ankiweb.net/faqs/what-spaced-repetition-algorithm
- On each answer [read, same URL]:
  - Good: interval × ease, ease unchanged.
  - Hard: interval × 1.2 (hard interval).
  - Easy: interval × ease × easy bonus, and ease goes up.
  - Again: card goes to relearning, ease −20 percentage points.
- Problems [inf]:
  - It has no model of recall probability, so it can't target a retention level.
  - "Ease hell": repeated lapses push ease down and leave it there.
  - Nothing to fit per user.

### FSRS: DSR model
- Each card has a memory state of three values [read] https://docs.ankiweb.net/faqs/what-spaced-repetition-algorithm:
  - **D** difficulty, 1–10
  - **S** stability: days until R falls to 90%
  - **R** retrievability: probability of recall now
- R changes daily. D and S change only on a review. You set a **desired retention**, and a higher value means more reviews [read].
- Grades are 1=Again, 2=Hard, 3=Good, 4=Easy [read] https://github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm

**FSRS-6 formulas** (wiki above, plus Expertium's walkthrough https://expertium.github.io/Algorithm.html):

- **Forgetting curve:** `R(t,S) = (1 + factor·t/S)^(−w20)`, with `factor = 0.9^(−1/w20) − 1`, so R(S,S) = 0.9 [read].
  - w20 is trainable in FSRS-6, range 0.1–0.8, and under 0.2 for most users [read, Expertium].
  - FSRS-4.5/5 used a fixed DECAY = −0.5, FACTOR = 19/81 [read, wiki].
- **Interval for desired retention r:** `I(r,S) = S/factor · (r^(−1/w20) − 1)`. I(0.9,S) = S. [inf: inverted from R; Expertium confirms interval = S at 90%]
- **Initial stability:** `S0(G) = w[G−1]`, i.e. w0..w3 [read]. Fitted from retention at the second review, grouped by first grade [read, Expertium].
- **Initial difficulty:** `D0(G) = w4 − e^(w5·(G−1)) + 1`, clamped to [1,10] [read, FSRS-5 section].
- **Difficulty update:** `ΔD = −w6·(G−3)`; `D' = D + ΔD·(10−D)/9` (linear damping); `D'' = w7·D0(4) + (1−w7)·D'` (mean reversion toward D0(Easy)) [read]. D does not depend on R, which Expertium calls a flaw [read].
- **Stability after recall:** `S' = S·(1 + e^w8 · (11−D) · S^(−w9) · (e^(w10·(1−R)) − 1) · hardPenalty(w15 if G=2) · easyBonus(w16 if G=4))`. SInc ≥ 1 always [read; written out in the v4 section, carried forward].
  - Low R at review time (a successful recall that was "hard to retrieve") gives a bigger stability gain. That is the spacing effect.
- **Stability after lapse:** `S'f = w11 · D^(−w12) · ((S+1)^w13 − 1) · e^(w14·(1−R))`, capped at min(S'f, S) [read].
- **Same-day (short-term) stability (FSRS-6):** `S' = S · e^(w17·(G−3+w18)) · S^(−w19)` [read]. SInc ≥ 1 is enforced when G ≥ 3, so Hard can lower S here [read, Expertium].
- **FSRS-6 default parameters (21):** `[0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542]` [read, wiki].
- **FSRS-7** (new, 2026) [read] https://hackage-content.haskell.org/package/haskell-fsrs:
  - 34 weights.
  - **Two memory traces** per card (slow S plus `stabilityFast`). R is a stability-weighted mixture of two power laws, and it depends on D.
  - Intervals are continuous (minutes are fractions of a day), so there is no same-day flag.
  - No closed-form interval: it needs a root-find.
  - Post-lapse S no longer depends on D.
  - Reference implementation: fsrs-rs.
  - **ts-fsrs main branch now defaults `DefaultScheduler` to FSRS-7** and ships models fsrs-3 through fsrs-7 [read] https://open-spaced-repetition.github.io/ts-fsrs/api/ts-fsrs/

### Optimizer and the data it needs
- The optimizer fits parameters to the user's review history with ML (log-loss, gradient descent, since each review is pass/fail). w0–w3 are pretrained from first and second reviews [read] https://expertium.github.io/Algorithm.html
- FSRS "only uses interval lengths and grades" [read] https://docs.ankiweb.net/faqs/frequently-asked-questions-about-fsrs
- How much data:
  - Any number of reviews is accepted from Anki 24.06.3 on [read, same FAQ].
  - Pretraining starts at about 8 reviews and full optimization at about 64 (Expertium, hedged "IIRC") [read] https://forums.ankiweb.net/t/how-many-reviews-for-accurate-optimization/53320
  - Stable averages "require thousands of reviews" [read, Expertium].
- How often: monthly, or each time the review count doubles [read, FAQ].
- Same-day reviews are needed to fit w17–w19 [read, Expertium].
- ts-fsrs optimizer [read] https://github.com/open-spaced-repetition/ts-fsrs/blob/main/packages/binding/README.md:
  - Package `@open-spaced-repetition/binding` (fsrs-rs via napi-rs/WASI). Public beta.
  - `computeParameters(items, {enableShortTerm, numRelearningSteps, timeout, progress})`.
  - `convertCsvToFsrsItems(csv, nextDayStartsAtHour?, timeZone, offsetFn)`. [inf: the `4` argument looks like Anki's next-day-starts-at hour]
  - Items are lists of `FSRSBindingReview(rating, delta_t)` [inf from the examples].
  - Takeaway [inf]: per-user optimization needs, for each skill, the ordered (timestamp, rating) pairs, plus the user's **time zone and day boundary**, because elapsed days are counted in local days.

### Anki revlog schema (prior art for the review log)
[read] https://github-wiki-see.page/m/ankidroid/Anki-Android/wiki/Database-Structure

| col | meaning |
|---|---|
| id | epoch **ms** of the review (also the PK) |
| cid | card id |
| usn | update sequence number; −1 = must push |
| ease | button 1–4 (learn/relearn 1–3) |
| ivl | new interval; negative = seconds, positive = days |
| lastIvl | previous interval (not necessarily the real gap) |
| factor | ease in permille; **FSRS difficulty (100–1100) when FSRS is on** |
| time | answer duration in ms, capped at 60 000 |
| type | 0 learn, 1 review, 2 relearn, 3 filtered, 4 manual, 5 rescheduled |

- [inf] Only `id` (timestamp), `cid`, `ease` (rating) and `type` matter to the optimizer. The rest are schedule outputs kept for audit and stats.
- [inf] Types 4 and 5 (manual changes, reschedules) are not memory evidence and must be excluded from fitting. ts-fsrs likewise skips `Rating.Manual` (0) during replay [read, below].

### ts-fsrs history APIs
Two APIs exist:
- **v5 (npm 5.4.x)** [read] https://cdn.jsdelivr.net/npm/ts-fsrs@5.4.1/README.md:
  - `fsrs({request_retention, maximum_interval, enable_fuzz, enable_short_term, learning_steps, relearning_steps, w})`
  - `repeat()` previews all four outcomes; `next(card, now, rating)` returns `{card, log}`.
  - `get_retrievability`.
  - `rollback(card, log)`, `forget(card, now, reset_count?)`, `reschedule(card, reviews, options?)`, described as "for replaying imported review logs or rebuilding state from persistence".
- **main/new API** [read] https://open-spaced-repetition.github.io/ts-fsrs/api/ts-fsrs/scheduler and .../reschedule:
  - `scheduler.review({card, grade, now})` returns `{card, revlog}` and never mutates its input.
  - `rollback({card, revlog})` restores the card from before the review, so the revlog must be kept. `forget({card, now})`.
  - `reschedule.replay({history, initialState?})` returns `memoryState` and `memoryStates[]`.
  - `reschedule.reschedule({history, initialCard?})` returns a `card` and `revlog` per review.
  - History entries are `{rating, reviewTime}`. `{sortHistory:false}` turns sorting off.
  - **Manual ratings are skipped; at least one non-manual review is required.**
  - Card fields: `stability, difficulty, dueAt, lastReviewAt, state, scheduleStatus`.
- [inf] This fits a derived design well. Keep only (skill, ts, rating). Rebuild card state any time with `replay`. Changing parameters, desired retention or FSRS version becomes a re-projection, not a migration. Pin the ts-fsrs version and FSRS model version in the projection metadata, because v5→main is a breaking API change and FSRS-6→7 changes outputs.

### Does FSRS fit "concepts reviewed by an LLM asking a fresh question"? [inf unless marked]
- **Items vary.** FSRS assumes repeated retrieval of the *same* card. Fresh questions on one concept add item-difficulty variance: an easy question passed is weaker evidence than a hard one. FSRS has no per-item difficulty term, so this shows up as rating noise and pushes fitted D toward the middle.
  - Mitigation: tag each check with `item_difficulty` (LLM-estimated or calibrated). Optionally downgrade the rating (correct on an easy item → Hard) before it feeds FSRS.
  - BKT's KT-IDEM (per-item guess/slip) and Elo (per-item d) model this directly [read: pyBKT https://ar5iv.labs.arxiv.org/html/2105.00385; Pelánek https://www.fi.muni.cz/~xpelanek/publications/CAE-elo.pdf].
- **Grader noise.** The LLM picks the outcome, so ratings are noisier than self-rated buttons. Anki users self-grade too, so FSRS is used to noisy grades. Its log-loss fitting only needs the pass/fail split to be reliable (Again vs not-Again matters most). Consequences:
  - Keep **wrong→Again** strict.
  - Treat Hard/Good/Easy as weaker signals.
  - Grader prompts should state the rubric for "partial".
- **Same-day reviews.** One tutoring session holds many checks on one skill, so many same-day reviews.
  - FSRS-5/6 model them only through the short-term S formula (w17–19). Anki staff say "FSRS has no model for short-term (intraday) memory … a comprehensive short-term memory model is not yet available" [read] https://forums.ankiweb.net/t/fsrs-short-term-scheduling/55504/3
  - FSRS-7's dual traces are designed for exactly this [read, haskell-fsrs].
  - Recommendation: feed FSRS **one rating per skill per local day** (the first check of the day, or the worst outcome). Keep all checks in the evidence log for level rules and BKT. Optionally pass same-day checks with `enable_short_term` once FSRS-7 is stable.
- **Prompted answers.** A check passed only after hints is not unaided retrieval. Map prompted-correct → Hard; never Good or Easy.
- **Cold start.** A new user has a handful of checks per skill and few skills. Use **global defaults**, or population-fitted parameters per topic family, until the user has a few hundred skill-day reviews [inf, based on the 64-review full-optimization threshold].
  - Possible pooling [inf]: fit parameters across all users for a topic (concepts, not cards), then fine-tune per user.

---

## 2. Knowledge tracing / mastery estimation

### BKT (Corbett & Anderson 1995)
Equations [read, pyBKT paper https://ar5iv.labs.arxiv.org/html/2105.00385; Wikipedia lists the same 4 params https://en.wikipedia.org/wiki/Bayesian_knowledge_tracing]:
- Parameters: prior P(L0), learn P(T), guess P(G), slip P(S). Forget P(F) = 0 in standard BKT.
- Correct: `P(L|1) = P(L)(1−S) / [P(L)(1−S) + (1−P(L))G]`
- Wrong: `P(L|0) = P(L)S / [P(L)S + (1−P(L))(1−G)]`
- Transition: `P(L_{t+1}) = P(L|obs) + (1−P(L|obs))·T`
- Prediction: `P(correct) = P(L)(1−S) + (1−P(L))G`
- Mastery is commonly declared at P(L) ≥ 0.95 [mem; Cognitive Tutor convention, threshold not shown on the pages read].
- pyBKT extensions [read]: `multigs` (KT-IDEM, per-item guess/slip), `multiprior`, `forgets`, `multilearn`, `multipair`.
- [inf] BKT is binary (known/unknown), so it can't represent 6 levels on its own. Run one BKT per (skill, level-band), or use it as the "is level L secure?" estimator.

### IRT / Elo (Pelánek 2016)
[read] https://www.fi.muni.cz/~xpelanek/publications/CAE-elo.pdf
- Model: `P(correct) = σ(θ_s − d_i)` (Rasch form).
- Updates: `θ += K(correct − P)`, `d += K(P − correct)`, both starting at 0.
- Uncertainty schedule `K = U(n) = a/(1+b·n)` (a=1, b=0.05 in practice).
- Multiple choice with k options: `P = 1/k + (1−1/k)σ(θ−d)`.
- Extensions: multivariate (correlated knowledge components); PFAE with separate γ/δ for correct and wrong answers; response time; a short-term forgetting boost of w/t.
- Pros: online updates, one parameter per student and per item, matches JMLE under adaptive item selection.
- Cons: no statistical guarantees, and it needs about 100 students to get good item difficulties.
- [inf] Elo fits fresh LLM questions well:
  - θ per (user, skill) is the ability estimate.
  - d per question *template or level* can be population-calibrated, or set from the LLM's difficulty tag.
  - θ moves continuously. That suits "partial" (use correct = 0.5) and hint-scaled K.

### Duolingo half-life regression (Settles & Meeder, ACL 2016)
[read] https://aclanthology.org/P16-1174.pdf; code https://www.github.com/duolingo/halflife-regression
- Model: `p = 2^(−Δ/h)`, `ĥ = 2^(Θ·x)`.
- Features: √(seen), √(correct), √(wrong), plus about 20k lexeme-tag indicators.
- Loss: `(p−p̂)² + α(h−ĥ)² + λ‖Θ‖²`, with α=0.01, λ=0.1, AdaGrad.
- Offline: MAE 0.128 vs Leitner 0.235 and Pimsleur 0.445. Dropping the h term more than doubled MAE.
- Online: HLR (no lexeme features) vs HLR gave +9.5% practice-session retention and +12% any-activity retention, both significant.
- Data: about 13M traces.
- [inf] HLR is the ancestor of the "fit a forgetting curve from features" idea. FSRS is stronger for per-card memory state. HLR's lesson: **feature-based, population-trained** models work at scale, and sqrt-count features are robust.

### Duolingo Birdbrain
- Estimates learner proficiency and exercise difficulty, predicts P(correct) for an exercise, and feeds the Session Generator to pick exercises "at the right difficulty". It complements a separate per-word memory model. Over 20% of lessons were personalized as of 2020 [read] https://blog.duolingo.com/learning-how-to-help-you-learn-introducing-birdbrain
- [inf / widely reported, not on that page] V1 was Elo/IRT-like; later versions are neural.
- Lesson [inf]: Duolingo runs **two models side by side**: an ability/difficulty model for selection and a memory model for when to review. That matches "level vs retention".

### Khan Academy mastery
- Levels: Not started → Attempted → Familiar → Proficient → Mastered. Practice, quizzes, unit tests and course challenges can move levels up *or down*. Only Proficient and Mastered count toward unit and course mastery % [read] https://support.khanacademy.org/hc/en-us/articles/115002552631 and https://support.khanacademy.org/hc/en-us/articles/48411237993357
- The exact point thresholds are not on the current help pages [read: absent]. [mem, unverified] Historically: 100 mastery points per skill; Mastered reachable only via quiz/unit test/challenge; wrong answers demote.
- [inf] Khan's design is **rule-based, visible levels with demotion**, earned through mixed-skill assessments. That is close to the tutor's 0–5 ladder. Khan proves rule-based levels are user-understandable at scale.

### Mapping to the 0–5 levels [inf]
- Level is a claim about **depth** (can teach, handles edge cases). BKT, Elo and HLR estimate the **probability of a correct answer** at some difficulty. That maps naturally to levels 2–4 (follow / with help / independent), but not to 5 (teachback, edge cases), which needs qualitatively different evidence.
- Keep the rule ladder as the **authoritative, explainable level**. Add a probabilistic estimate as **advisory**:
  - `p_known[skill, level+1]`: BKT over checks targeting the next level, with guess raised for prompted checks and slip raised for high-confidence-wrong (calibration flag).
  - Or Elo θ per skill, with question difficulty anchored per level (d_L ≈ L on a logit scale).
- How to use the advisory estimate:
  - (a) Choose the next question's difficulty (Birdbrain-style).
  - (b) Flag disagreement with the ladder: rules say level 4 but p < 0.6 → schedule a probe; p > 0.95 but rules block → suggest an edge-case or teachback check.
  - (c) Never move level directly.
- FSRS stays the retention clock for skills at level ≥ 2. A retention lapse (R low plus a wrong review) should **trigger a level re-check**, not an automatic demotion. Khan demotes; the tutor could demote one level after 2 wrong unprompted checks on different days [inf].

---

## 3. Event sourcing vs CRUD for learning records

- Fowler's points [read] https://martinfowler.com/eaaDev/EventSourcing.html:
  - **Complete rebuild** ("re-running the events … on an empty application").
  - **Temporal query** (state as of a past time).
  - **Event replay** to fix past errors and handle out-of-order events.
  - **Snapshots** ("state is purely derivable from the event log, you can cache it anywhere").
  - Replays must **not re-trigger external effects**: wrap externals in gateways and record external responses so replays see the original values.
  - New features and bug fixes: change code, reprocess.
  - Business rules that change over time: select the strategy by event date so old events run with the old rules.
- Greg Young on versioning [read] https://www.infoq.com/news/2017/07/versioning-event-sourcing/ (book https://leanpub.com/esversioning/read):
  - **Never update a stored event.**
  - Adding fields is safe. Prefer a **weak schema** (JSON, defaults for missing fields; no renames; no change of meaning).
  - **Upcast** old versions to the latest on read.
  - A change of meaning means a **new event type**.
  - Large fixes: **copy-transform** to a new stream.
- GDPR erasure:
  - **Forgettable payloads** (PII in a separate deletable store, events hold references) [read] https://verraes.net/2019/05/eventsourcing-patterns-forgettable-payloads/
  - **Crypto-shredding** (per-subject key; delete the key) [read] https://verraes.net/2019/05/eventsourcing-patterns-throw-away-the-key/. Caveat cited there: encrypted personal data is still personal data per EC guidance, so key deletion may not count as erasure. Forgettable payloads suit personal data better.
- **xAPI** as prior art [read] https://github.com/adlnet/xAPI-Spec/blob/master/xAPI-Data.md:
  - A statement is actor / verb (IRI) / object (activity), plus `result {score{scaled −1..1, raw, min, max}, success, completion, response, duration (ISO 8601), extensions}` and `context {registration UUID, instructor, contextActivities parent/grouping/category/other, extensions}`.
  - It has `timestamp` (when the experience happened) vs `stored` (when the LRS saved it), `authority`, and an id (UUID; the sender should supply it).
  - **"Statements are immutable"**. The only undo is **voiding** via another statement, a voiding statement can't itself be voided, and a corrected statement is reissued under a new id.
  - The LRS is effectively an append-only event store for learning.
- **Hybrid vs full ES** [inf]:
  - The tutor doesn't need aggregate-level ES with command handlers.
  - What it needs: (1) an **append-only evidence log** (checks, plus a few lifecycle events) as the source of truth; (2) **derived tables** (skill_state: level, FSRS card, p_known, due) rebuilt by a pure reducer; (3) ordinary CRUD tables for non-evidence data (topics, skill maps, user profile, session transcripts).
  - That is "event-sourced where it matters".
  - Replay is cheap: a heavy learner has thousands of checks, not millions, so recompute per user on demand.
  - Snapshots matter only for the global re-projection job. Store `projection_version` + `last_event_seq` on skill_state.

---

## 4. Anki sync as prior art for multiple writers

- Every row has a `usn`. **−1 = dirty, must push.** `col.ls` is the last sync time. `col.scm` is the schema mod time: if server and client differ, a **full sync is required** [read] https://github-wiki-see.page/m/ankidroid/Anki-Android/wiki/Database-Structure
- Full (one-way) sync happens on the first sync, after detected inconsistencies, and after unmergeable changes (e.g. adding a field changes scm). The user picks Upload or Download, and "only changes on one end can be preserved" [read] https://docs.ankiweb.net/manual/syncing.md; dae on scm https://forums.ankiweb.net/t/merge-conflicts-when-syncing-where-to-read-source-code/29610
- Normal sync merges. If one card is reviewed on two devices, **both reviews appear in the review history**, and the card keeps "the state it was when it was most recently answered" [read, manual].
- Cards and notes are **newest-mtime-wins** (`rslib/src/sync/collection/chunks.rs`). Review history is merged [read; user post citing source] https://forums.ankiweb.net/t/show-and-resolve-per-card-per-note-conflicts-during-normal-sync-instead-of-silently-keeping-the-newest/71321
- Users report losing card state to LWW when one device made a non-review edit [read] https://forums.ankiweb.net/t/losing-review-data-when-syncing-without-warning/43493
- Lessons for multiple agents [inf]:
  1. Make **evidence append-only and union-merged**. Revlog never conflicts because each row is an immutable fact with a globally unique id (ms timestamp; use a UUIDv7 or ULID instead). Anki's pain comes entirely from *mutable derived state* (card due, ease) being synced with LWW.
  2. **Never sync derived state.** Recompute it from the merged evidence log. Two agents grading the same skill concurrently then just produce two checks, and the projection orders them by `occurred_at`.
  3. Keep `occurred_at` (agent clock) and `recorded_at` (server) separate, like xAPI timestamp/stored. Order by occurred_at plus a tiebreak, and tolerate late arrivals by re-projecting the affected skill.
  4. A per-user monotonically increasing `seq` (server-assigned) works like a usn and serves as an incremental cursor for clients and caches.
  5. A schema change works like `scm`: bump `projection_version` and re-project everything, rather than forcing a "full sync".
  6. Use idempotency keys (check id generated by the agent) so retries don't duplicate evidence.

---

## Recommendations for the tutor

1. **Scheduler.** FSRS through ts-fsrs, **FSRS-6 model pinned** for now (21 params, stable; closed-form intervals).
   - Track FSRS-7 (the ts-fsrs main default) and switch by re-projecting once it is out of beta. Dual traces suit intra-session checks.
   - desired_retention = 0.90, configurable per user or topic. Fuzz on. maximum_interval about 365 days.
   - Global default params until about 64+ skill-day reviews, then per-user optimization monthly or when the count doubles (Anki guidance), with population priors per topic family.
2. **Rating mapping** (refines the current one):
   - wrong → Again.
   - partial → Hard.
   - correct + prompted → Hard.
   - correct unprompted → Good.
   - correct + unprompted + high confidence → Easy, *only if* the item was at or above the skill's current level.
   - high-confidence wrong → Again, plus a calibration flag for BKT/UX.
   - Feed FSRS **at most one rating per skill per local day**: the first unprompted check that day, falling back to the first check. Every check still feeds the level rules and p_known.
   - teachback/edge_case checks count as FSRS reviews only if graded on recall. final counts as a normal review.
3. **Review-log schema (evidence; append-only).** Mirrors revlog and xAPI:
   - Columns: `check_id (UUIDv7, agent-generated, idempotency key)`, `user_id`, `topic_id`, `skill_id`, `occurred_at`, `recorded_at`, `user_tz`, `kind`, `outcome`, `prompted`, `hint_count`, `confidence?`, `target_level` (the level the item probes), `item_difficulty?`, `item_ref` (question template / content hash), `grader {agent_id, model, prompt_version}`, `response_ms?`, `session_id`, `schema_version`, `payload_ref` (forgettable PII: question and answer text).
   - FSRS training rows are derived as `(skill, local_day, rating)`. Exclude manual and admin events, like Anki types 4/5 and ts-fsrs `Rating.Manual`.
4. **Mastery estimate.** Keep the rule ladder authoritative (it is explainable, like Khan's). Store alongside it:
   - (a) `p_next_level`: BKT per (skill, next level), defaults P(L0)=0.2, T=0.1, G=0.2 (0.35 if prompted), S=0.1. Fit them per topic family later with pyBKT.
   - (b) Optionally Elo θ per skill with d per template/level, for question selection.
   - Use these for item selection and as "probe / promote-candidate" flags. Never auto-change level from them.
   - A lapse in FSRS on a level ≥4 skill schedules a level re-check. Demote one level on 2 wrong unprompted checks on different days.
5. **Event schema.**
   - Append-only `learning_events` table: `seq (per-user monotonic)`, `event_id`, `type ∈ {CheckRecorded, CheckVoided, SkillMapDefined/Revised, LevelOverridden (manual, with reason), ParamsOptimized, RetentionTargetChanged, LearnerErasureRequested}`, `schema_version`, `occurred_at`, `recorded_at`, `actor`, `data jsonb`.
   - Corrections use **void plus reissue** (xAPI style). Never UPDATE.
   - Projections: `skill_state(user, skill, level, level_reason, fsrs_card jsonb, due_at, p_next_level, theta, last_event_seq, projection_version)`, as a pure reducer `fold(events) → state`.
6. **Replay and versioning.**
   - Weak-schema JSON events with upcasters per `schema_version` (add fields with defaults; a change of meaning means a new type).
   - The projection is keyed by `projection_version = hash(ladder_rules_v, rating_map_v, fsrs_model_v, ts-fsrs semver, params_id)`.
   - Changing any of these triggers background re-projection per user via `reschedule.replay` / `reschedule.reschedule`. That is cheap at thousands of events per user, so snapshots are optional.
   - Date-dependent rules select the rule version by event date (Fowler), so old promotions stay valid if desired.
   - Projection runs have no side effects; notifications come from a separate outbox.
   - Keep the optimized params as an event (`ParamsOptimized{params, n_reviews, logloss, rmse}`) for audit and rollback.
7. **GDPR.** Keep free text (questions, answers, transcripts) out of events, in a payload store keyed by event id: forgettable payloads. Erasure deletes payloads and the user's events (hard delete per user is acceptable: the log is per-user and nothing else depends on it), plus projections and backups on rotation. Crypto-shredding alone may not satisfy erasure per the EC note cited by Verraes.
8. **Multi-agent writes.** Agents only append checks with agent-generated ids. The server assigns `seq`, and the projection orders by `occurred_at`. Late or concurrent checks re-project that skill. Never let agents write derived state (avoids Anki's LWW data loss).

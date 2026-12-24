import { DateTime } from "effect"
import { type Card as TsCard, fsrs, generatorParameters, type Grade, Rating as TsRating, State } from "ts-fsrs"
import { type Card, type FsrsCard, type FsrsState, type LadderCard, newFsrsCard, type Rating } from "@tutor/domain"
import { LADDER_DAYS } from "./ladder.ts"

/** Target recall at review time, and the longest interval: settled for M4 in the system design. */
export const FSRS6_RETENTION = 0.9
export const FSRS6_MAXIMUM_INTERVAL_DAYS = 365

/**
 * The FSRS-6 default weights of ts-fsrs 5.4.2, copied so an upgrade can't move intervals without a change here. The
 * last one is FSRS-6's trainable decay.
 */
export const FSRS6_WEIGHTS = [
  0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483,
  0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542
] as const

/**
 * The scheduler. Fuzz is off: ts-fsrs seeds it from the clock when no seed is given, and a projection has to rebuild
 * the same card from the same events every time. Short-term steps are off too: they schedule minutes ahead, and the
 * projection moves a card at most once per local day, so FSRS plans in whole days from the first rating.
 */
const scheduler = fsrs(
  generatorParameters({
    w: [...FSRS6_WEIGHTS],
    request_retention: FSRS6_RETENTION,
    maximum_interval: FSRS6_MAXIMUM_INTERVAL_DAYS,
    enable_fuzz: false,
    enable_short_term: false
  })
)

const grades: Record<Rating, Grade> = {
  again: TsRating.Again,
  hard: TsRating.Hard,
  good: TsRating.Good,
  easy: TsRating.Easy
}

const states: Record<State, FsrsState> = {
  [State.New]: "new",
  [State.Learning]: "learning",
  [State.Review]: "review",
  [State.Relearning]: "relearning"
}

const toState: Record<FsrsState, State> = {
  new: State.New,
  learning: State.Learning,
  review: State.Review,
  relearning: State.Relearning
}

const DAY_MS = 86_400_000

/** The ladder rung an interval is nearest to from below, so the ladder can carry on from an FSRS card. */
export const ladderStepFor = (days: number): number =>
  LADDER_DAYS.reduce((step, rung, i) => (days >= rung ? i : step), 0)

const toDate = (at: DateTime.Utc) => DateTime.toDate(at)
const fromDate = (date: Date) => DateTime.makeUnsafe(date.getTime())

/** The card as ts-fsrs takes it. A card never rated is due when it is first reviewed. */
const toTs = (card: FsrsCard, at: DateTime.Utc): TsCard => {
  const due = card.due ?? at
  const base = {
    due: toDate(due),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsedDays,
    scheduled_days: card.scheduledDays,
    learning_steps: card.learningSteps,
    reps: card.reps,
    lapses: card.lapses,
    state: toState[card.state]
  }
  return card.lastReview === null ? base : { ...base, last_review: toDate(card.lastReview) }
}

/**
 * Back from ts-fsrs. ts-fsrs keeps later grades a day apart even past its maximum interval, so the cap is applied
 * here: no review is scheduled more than 365 days after the one that set it.
 */
const fromTs = (card: TsCard, at: DateTime.Utc): FsrsCard => {
  const scheduledDays = Math.min(card.scheduled_days, FSRS6_MAXIMUM_INTERVAL_DAYS)
  const capped = DateTime.add(at, { days: FSRS6_MAXIMUM_INTERVAL_DAYS })
  const due = fromDate(card.due)
  return {
    _tag: "Fsrs",
    step: ladderStepFor(scheduledDays),
    due: DateTime.isGreaterThan(due, capped) ? capped : due,
    stability: card.stability,
    difficulty: card.difficulty,
    // oxlint-disable-next-line typescript/no-deprecated -- our cards keep it, and ts-fsrs still works it out until 6.0
    elapsedDays: card.elapsed_days,
    scheduledDays,
    learningSteps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: states[card.state],
    lastReview: card.last_review === undefined ? null : fromDate(card.last_review)
  }
}

/** The difficulty FSRS-6 gives a card first rated good: what a ladder card is assumed to have had. */
const FIRST_GOOD_DIFFICULTY = scheduler.init_difficulty(TsRating.Good)

/**
 * A ladder card as FSRS-6 would hold it. One never rated is new. Otherwise it is in review with the stability of its
 * rung (the interval FSRS would give it at 90% recall), last reviewed one rung before its due date, and it keeps its
 * due date, reps and lapses, so switching schedules changes nothing until the next rating.
 */
export const fromLadder = (card: LadderCard): FsrsCard => {
  if (card.step < 0 || card.due === null) return { ...newFsrsCard, reps: card.reps, lapses: card.lapses }
  const days = LADDER_DAYS[Math.min(card.step, LADDER_DAYS.length - 1)] ?? 1
  const lastReview = DateTime.subtract(card.due, { days })
  return {
    _tag: "Fsrs",
    step: card.step,
    due: card.due,
    stability: days,
    difficulty: FIRST_GOOD_DIFFICULTY,
    elapsedDays: 0,
    scheduledDays: days,
    learningSteps: 0,
    reps: card.reps,
    lapses: card.lapses,
    state: "review",
    lastReview
  }
}

/** Any card as an FSRS card. */
export const asFsrs = (card: Card): FsrsCard => (card._tag === "Fsrs" ? card : fromLadder(card))

/** FSRS-6: the next card after a rating at `at`. Pure and deterministic, so a replay gives byte-identical cards. */
export const fsrs6Schedule = (card: Card, rate: Rating, at: DateTime.Utc): FsrsCard =>
  fromTs(scheduler.next(toTs(asFsrs(card), at), toDate(at), grades[rate]).card, at)

/**
 * How likely the learner is to recall the skill at `now`, from 0 to 1, on FSRS-6's forgetting curve: 1 just after a
 * review, falling with time. A card never rated has nothing to recall yet, so it is 0. For `RetentionCurve`.
 */
export const retrievability = (card: Card, now: DateTime.Utc): number => {
  const fsrsCard = asFsrs(card)
  if (fsrsCard.state === "new" || fsrsCard.lastReview === null) return 0
  const elapsed = Math.max(0, DateTime.toEpochMillis(now) - DateTime.toEpochMillis(fsrsCard.lastReview)) / DAY_MS
  const r = scheduler.forgetting_curve(elapsed, fsrsCard.stability)
  return Number.isFinite(r) ? Math.min(1, Math.max(0, r)) : 0
}

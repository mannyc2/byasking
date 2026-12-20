import { Layer } from "effect"
import { Digest, SecureRandom } from "effect/crypto"
import { LearnerCommands } from "./commands.ts"
import { BeatsRepo, LearnerSql } from "./repos/beats.ts"
import { DiagramsRepo } from "./repos/diagrams.ts"
import { SkillMapsRepo } from "./repos/skillMaps.ts"
import { Reminders } from "./reminders.ts"
import { CredentialsRepo } from "./repos/credentials.ts"
import { EventJournal } from "./repos/events.ts"
import { IdempotencyRepo } from "./repos/idempotency.ts"
import { JobRepo } from "./repos/jobs.ts"
import { LearnerSettingsRepo } from "./repos/learnerSettings.ts"
import { OutboxRepo } from "./repos/outbox.ts"
import { ProjectionStore } from "./repos/projection.ts"
import { RateGate } from "./repos/rateGate.ts"
import { SessionRepo } from "./repos/sessions.ts"
import { TranscriptRepo } from "./repos/transcripts.ts"
import { LearnerTx } from "./tx.ts"

/** Every repository over the learner's database. */
export const learnerRepositories = Layer.mergeAll(
  LearnerSettingsRepo.layer,
  CredentialsRepo.layer,
  EventJournal.layer,
  ProjectionStore.layer.pipe(Layer.provide(SessionRepo.layer)),
  IdempotencyRepo.layer,
  RateGate.layer,
  SessionRepo.layer,
  JobRepo.layer,
  TranscriptRepo.layer,
  OutboxRepo.layer
)

/**
 * The stage, the diagrams and the skill maps: written through the same transaction as the log, on the same database.
 * Diagrams announce themselves on the live sockets, so these need the object's `LiveHub`.
 */
export const learnerBoard = Layer.mergeAll(
  BeatsRepo.layer.pipe(Layer.provide(LearnerSql)),
  DiagramsRepo.layer.pipe(Layer.provide(SessionRepo.layer)),
  SkillMapsRepo.layer
)

/**
 * The repositories, the write boundary, the commands and the board, with Web Crypto. Needs the database
 * (`LearnerDb`), the analytics key, the review scheduler and the live hub: the Durable Object and the tests each bring
 * their own.
 */
export const learnerServices = Layer.mergeAll(LearnerCommands.layer, learnerBoard).pipe(
  Layer.provideMerge(LearnerTx.layer),
  Layer.provideMerge(Reminders.layer),
  Layer.provideMerge(learnerRepositories),
  Layer.provide(Layer.mergeAll(Digest.layerWebCrypto, SecureRandom.layerWebCrypto))
)

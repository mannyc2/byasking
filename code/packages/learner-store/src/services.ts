import { Layer } from "effect"
import { Digest, SecureRandom } from "effect/crypto"
import { LearnerCommands } from "./commands.ts"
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
 * The repositories, the write boundary and the commands, with Web Crypto. Needs the database (`LearnerDb`), the
 * analytics key and the review scheduler: the Durable Object and the tests each bring their own.
 */
export const learnerServices = LearnerCommands.layer.pipe(
  Layer.provideMerge(LearnerTx.layer),
  Layer.provideMerge(Reminders.layer),
  Layer.provideMerge(learnerRepositories),
  Layer.provide(Layer.mergeAll(Digest.layerWebCrypto, SecureRandom.layerWebCrypto))
)

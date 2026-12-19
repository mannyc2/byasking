import { Effect, Layer, Option } from "effect"
import { SqlClient } from "effect/sql"
import * as D1Client from "@effect/sql-d1/D1Client"
import { LearnerContacts } from "./services.ts"

/** A learner's address, from the user Better Auth keeps in the same database as the directory. */
export const learnerContactsOver = (db: D1Database) =>
  Layer.effect(
    LearnerContacts,
    Effect.map(SqlClient.SqlClient, (sql) => ({
      emailOf: Effect.fn("LearnerContacts.emailOf")((learnerId) =>
        sql<{ readonly email: string }>`
          SELECT u.email FROM learners l JOIN "user" u ON u.id = l.user_id WHERE l.learner_id = ${learnerId}
        `.pipe(
          Effect.orDie,
          Effect.map((rows) => Option.map(Option.fromNullishOr(rows[0]), ({ email }) => email))
        )
      )
    }))
  ).pipe(Layer.provide(Layer.orDie(D1Client.layer({ db }))))

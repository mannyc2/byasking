import { Effect, Layer, Option, Schema } from "effect"
import { SqlClient, SqlSchema } from "effect/sql"
import { LearnerId } from "@tutor/domain"
import * as D1Client from "@effect/sql-d1/D1Client"
import { LearnerContacts } from "./services.ts"

/** A learner's address, from the user Better Auth keeps in the same database as the directory. */
export const learnerContactsOver = (db: D1Database) =>
  Layer.effect(
    LearnerContacts,
    Effect.map(SqlClient.SqlClient, (sql) => {
      const find = SqlSchema.findOneOption({
        Request: LearnerId,
        Result: Schema.Struct({ email: Schema.String }),
        execute: (learnerId) => sql`
          SELECT u.email FROM learners l JOIN "user" u ON u.id = l.user_id WHERE l.learner_id = ${learnerId}
        `
      })
      return {
        emailOf: Effect.fn("LearnerContacts.emailOf")((learnerId) =>
          find(learnerId).pipe(Effect.orDie, Effect.map(Option.map(({ email }) => email)))
        )
      }
    })
  ).pipe(Layer.provide(Layer.orDie(D1Client.layer({ db }))))

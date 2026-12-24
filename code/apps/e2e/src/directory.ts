import { AUTH_MIGRATIONS_DIR } from "@tutor/auth/db/memory"
import type { User } from "@tutor/api/services"
import { fakeD1, migrated } from "@tutor/api/testing/sqlite"

/** The people who sign in, by the name a test calls them. */
export const USERS = {
  ada: { id: "user_ada", email: "ada@example.com" },
  bob: { id: "user_bob", email: "bob@example.com" },
  cy: { id: "user_cy", email: "cy@example.com" }
} satisfies Record<string, User>
export type Person = keyof typeof USERS

export const isPerson = (name: string): name is Person => Object.hasOwn(USERS, name)

/** Better Auth's own tables, as its schema makes them: the rows that hold a person's address and sign-ins. */
const SIGN_IN_TABLES = `
CREATE TABLE "user" ("id" text PRIMARY KEY, "name" text NOT NULL, "email" text NOT NULL UNIQUE,
  "emailVerified" integer NOT NULL, "createdAt" date NOT NULL, "updatedAt" date NOT NULL);
CREATE TABLE "session" ("id" text PRIMARY KEY, "expiresAt" date NOT NULL, "token" text NOT NULL UNIQUE,
  "createdAt" date NOT NULL, "updatedAt" date NOT NULL, "userId" text NOT NULL REFERENCES "user" ("id"));
CREATE TABLE "account" ("id" text PRIMARY KEY, "accountId" text NOT NULL, "providerId" text NOT NULL,
  "userId" text NOT NULL REFERENCES "user" ("id"), "createdAt" date NOT NULL, "updatedAt" date NOT NULL);
`

/**
 * The global database on node:sqlite behind a D1 binding: the directory's tables from the migrations a deploy applies,
 * and Better Auth's sign-in tables beside them. `sql` reads it directly, for what a test has to see for itself.
 */
export const globalDatabase = () => {
  const sql = migrated(AUTH_MIGRATIONS_DIR)
  sql.exec(SIGN_IN_TABLES)

  /** What Better Auth writes when a person signs in by magic link: them, the email account, and a new session. */
  const recordSignIn = ({ email, id }: User, at: number) => {
    sql.prepare(`INSERT OR IGNORE INTO "user" VALUES (?, ?, ?, 1, ?, ?)`).run(id, email, email, at, at)
    sql
      .prepare(`INSERT OR IGNORE INTO "account" VALUES (?, ?, 'magic-link', ?, ?, ?)`)
      .run(`acc_${id}`, email, id, at, at)
    sql
      .prepare(`INSERT OR IGNORE INTO "session" VALUES (?, ?, ?, ?, ?, ?)`)
      .run(`ses_${id}_${at}`, at + 7 * 86_400_000, `tok_${id}_${at}`, at, at, id)
  }
  /** How many rows still name the person in Better Auth's tables. */
  const signInRows = (who: Person) => {
    const { id } = USERS[who]
    const count = (query: string) => Number(sql.prepare(query).get(id)?.n ?? 0)
    return (
      count(`SELECT count(*) AS n FROM "user" WHERE "id" = ?`) +
      count(`SELECT count(*) AS n FROM "session" WHERE "userId" = ?`) +
      count(`SELECT count(*) AS n FROM "account" WHERE "userId" = ?`)
    )
  }
  return { d1: fakeD1(sql).d1, sql, recordSignIn, signInRows }
}

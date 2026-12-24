// @effect-diagnostics unstableApiUsage:off -- Effect's command line is still marked unstable
/** `byasking` on the command line: the app itself, and the quick questions a script or a prompt can ask without it. */
import { CourseList } from "@tutor/core/capabilities/courses"
import { DueReviews } from "@tutor/core/views"
import { agentNames, dueOf } from "@tutor/ui/logic"
import { Console, Context, DateTime, Effect, Option, Redacted, Result, Schema } from "effect"
import { Argument, Command, Flag } from "effect/cli"
import { MOST_DUE } from "@tutor/client/reads"
import { Auth, CredentialStore } from "./auth.ts"
import { APP_NAME, Server } from "./config.ts"
import { ApiClient, type ApiFailed, asApiFailed } from "@tutor/core/client"
import { THEMES, type Theme } from "./look.ts"
import { TuiRoute } from "./routes.ts"

export const VERSION = "0.1.0"

/**
 * Opens the app at an address of its own, in `theme` if one was asked for. It's apart, so the other commands never
 * load a terminal renderer.
 */
export class Launcher extends Context.Service<
  Launcher,
  { readonly open: (url: string, theme?: Theme) => Effect.Effect<void> }
>()("@tutor/tui/commands/Launcher") {}

/** A command that can't do its job. The message says what to do, and the command exits with 1. */
export class CommandFailed extends Schema.TaggedError<CommandFailed, { readonly brand: unique symbol }>()(
  "CommandFailed",
  { message: Schema.String }
) {}

const SIGN_IN = `You're not signed in. Run ${APP_NAME} login.`

const whyNot = ({ status }: ApiFailed): CommandFailed => {
  if (status === 401) {
    return new CommandFailed({
      message: `The tutor didn't accept this sign-in. Run ${APP_NAME} login to sign in again.`
    })
  }
  return new CommandFailed({
    message: status === 0 ? "The tutor didn't answer. Check your connection." : `The tutor answered with ${status}.`
  })
}

/** Something only a signed-in learner can ask. With no token at all, the server isn't asked. */
const asLearner = <A, E>(ask: (client: ApiClient["Service"]) => Effect.Effect<A, E>) =>
  Effect.gen(function* () {
    const { source } = yield* Auth
    if ((yield* source) === "none") return yield* new CommandFailed({ message: SIGN_IN })
    return yield* Effect.mapError(asApiFailed(ask(yield* ApiClient)), whyNot)
  })

const readDue = (read: ApiClient["Service"]["read"]) => read.get_due_reviews({ query: { limit: MOST_DUE } })

/** Rows in columns, each as wide as its longest cell. */
export const columns = (rows: ReadonlyArray<ReadonlyArray<string>>): string => {
  const widths = (rows[0] ?? []).map((_, at) => Math.max(...rows.map((row) => (row[at] ?? "").length)))
  return rows
    .map((row) =>
      row
        .map((cell, at) => cell.padEnd(widths[at] ?? 0))
        .join("  ")
        .trimEnd()
    )
    .join("\n")
}

const asJson = Flag.Boolean("json").pipe(Flag.withDescription("Print it as JSON"), Flag.withDefault(false))

const printed = <A, I>(schema: Schema.Codec<A, I>, value: A) =>
  Effect.flatMap(Effect.orDie(Schema.encodeEffect(schema)(value)), (encoded) =>
    Console.log(JSON.stringify(encoded, null, 2))
  )

/** A theme for this run only. The one picked in Settings is kept for the next. */
const theme = Flag.Literals("theme", THEMES).pipe(
  Flag.withDescription("Light, dark, or system to follow the terminal, for this run only"),
  Flag.optional
)

const open = (url: string, picked: Option.Option<Theme>) =>
  Effect.flatMap(Launcher, (launcher) => launcher.open(url, Option.getOrUndefined(picked)))

const login = Command.make(
  "login",
  {
    token: Flag.Redacted("token").pipe(
      Flag.withDescription("A personal token from your settings. It starts with stp_."),
      Flag.optional
    )
  },
  Effect.fn(function* ({ token }) {
    const auth = yield* Auth
    const { origin } = yield* Server
    const { place } = yield* CredentialStore
    if ((yield* auth.source) === "environment") {
      return yield* new CommandFailed({
        message: "You're signed in with TUTOR_TOKEN. Unset that to sign in another way."
      })
    }
    if (Option.isSome(token)) {
      yield* auth.useToken(Redacted.value(token.value))
      // A token that doesn't work is worse than none, so it's tried before this says it's signed in.
      const tried = yield* Effect.result(Effect.flatMap(ApiClient, (client) => asApiFailed(client.open.get_me())))
      if (Result.isFailure(tried)) {
        if (tried.failure.status === 401) {
          yield* auth.signOut
          return yield* new CommandFailed({ message: "The tutor didn't accept that token, so it isn't kept." })
        }
        return yield* Console.log(`The token is in ${place}. The tutor didn't answer, so it hasn't been tried yet.`)
      }
    } else {
      const code = yield* auth.requestCode
      yield* Console.log(
        `To sign in, open ${code.verification_uri} and enter this code:\n\n    ${code.user_code}\n\nWaiting for you to approve it.`
      )
      yield* auth.waitForApproval(code)
    }
    yield* Console.log(`You're signed in to ${origin}. The token is in ${place}, which only you can read.`)
  })
).pipe(
  Command.withDescription("Sign in with a code you approve in a browser, or with a personal token"),
  Command.withExamples([
    { command: `${APP_NAME} login`, description: "Show a code to approve in a browser" },
    { command: `${APP_NAME} login --token stp_...`, description: "Keep a personal token from your settings" }
  ])
)

const logout = Command.make(
  "logout",
  {},
  Effect.fn(function* () {
    const auth = yield* Auth
    if ((yield* auth.source) === "none") return yield* Console.log("You weren't signed in.")
    yield* auth.signOut
    yield* Console.log("You're signed out, and the token is gone from this computer.")
  })
).pipe(Command.withDescription("Sign out and delete the kept token"))

const status = Command.make(
  "status",
  {},
  Effect.fn(function* () {
    const { source } = yield* Auth
    const { origin } = yield* Server
    const { place } = yield* CredentialStore
    const from = yield* source
    if (from === "none") {
      yield* Console.log(columns([["Server", origin]]))
      return yield* new CommandFailed({ message: SIGN_IN })
    }
    const { agents, due, me } = yield* asLearner((client) =>
      Effect.all(
        { me: client.open.get_me(), due: readDue(client.read), agents: client.read.list_agents() },
        { concurrency: "unbounded" }
      )
    )
    yield* Console.log(
      columns([
        ["Server", origin],
        ["Signed in as", me.email ?? "A learner with no email"],
        ["Token from", from === "environment" ? "TUTOR_TOKEN" : place],
        ["Due now", String(due.dueNow.length)],
        ["Due later today", String(due.dueLaterToday.length)],
        [
          "Agents",
          agents.agents.length === 0 ? "None connected" : agents.agents.map((agent) => agentNames[agent]).join(", ")
        ]
      ])
    )
  })
).pipe(Command.withDescription("Show who's signed in, what's due and which agents are connected"))

const due = Command.make(
  "due",
  { json: asJson },
  Effect.fn(function* ({ json }) {
    const { courses, reviews } = yield* asLearner(({ read }) =>
      Effect.all({ reviews: readDue(read), courses: read.list_courses() }, { concurrency: "unbounded" })
    )
    if (json) return yield* printed(DueReviews, reviews)
    const all = [...reviews.dueNow, ...reviews.dueLaterToday]
    if (all.length === 0) return yield* Console.log("Nothing is due today.")
    const now = yield* DateTime.nowInCurrentZone
    const titles = new Map(courses.courses.map(({ courseId, title }) => [courseId, title]))
    yield* Console.log(
      columns([
        ["Skill", "Course", "Level", "Review"],
        ...all.map(({ courseId, dueAt, level, name }) => {
          const when = dueOf({ at: dueAt, now })
          return [
            name,
            titles.get(courseId) ?? courseId,
            String(level),
            when._tag === "Said" ? when.words : DateTime.formatIsoDate(when.at)
          ]
        })
      ])
    )
  })
).pipe(Command.withDescription("List the reviews due today"))

const courses = Command.make(
  "courses",
  { json: asJson },
  Effect.fn(function* ({ json }) {
    const list = yield* asLearner(({ read }) => read.list_courses())
    if (json) return yield* printed(CourseList, list)
    if (list.courses.length === 0) return yield* Console.log(`You have no courses yet. Run ${APP_NAME} to start one.`)
    yield* Console.log(
      columns([
        ["Course", "Id", "Skills", "Due", "Next"],
        ...list.courses.map(({ courseId, due: waiting, nextSkill, skills, title }) => [
          title,
          courseId,
          String(skills),
          String(waiting),
          nextSkill === null ? "Nothing" : nextSkill.name
        ])
      ])
    )
  })
).pipe(Command.withDescription("List your courses"))

const start = Command.make(
  "start",
  {
    courseId: Argument.String("courseId").pipe(Argument.withDescription(`An id from ${APP_NAME} courses`)),
    theme
  },
  Effect.fn(function* ({ courseId, theme: picked }) {
    const list = yield* asLearner(({ read }) => read.list_courses())
    const course = list.courses.find((each) => each.courseId === courseId)
    if (course === undefined) {
      return yield* new CommandFailed({
        message: `You have no course with the id ${courseId}. Run ${APP_NAME} courses to see yours.`
      })
    }
    yield* open(TuiRoute.Session.href({ params: { courseId: course.courseId } }), picked)
  })
).pipe(
  Command.withDescription("Open a course's session"),
  Command.withExamples([{ command: `${APP_NAME} start meno`, description: "Go straight into the session for Meno" }])
)

/** With nothing after it, the app opens: on Today, or on signing in when nobody is. */
export const byasking = Command.make(
  APP_NAME,
  { theme },
  Effect.fn(function* ({ theme: picked }) {
    const { source } = yield* Auth
    yield* open((yield* source) === "none" ? TuiRoute.Login.href() : TuiRoute.Today.href(), picked)
  })
).pipe(
  Command.withDescription("Your tutor in the terminal"),
  Command.withExamples([{ command: `${APP_NAME} --theme dark`, description: "Open the app in the dark theme" }]),
  Command.withSubcommands([login, logout, status, due, courses, start])
)

export const runArgs = Command.runWith(byasking, { version: VERSION })

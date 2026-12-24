import { Context, Effect, Layer, Option, Result, Schema } from "effect"
import { CourseId, LearnerId, TokenId } from "@tutor/domain"
import { LiveChange, Principal } from "@tutor/core"

/**
 * The session page's live socket, on the learner's object. The Api Worker checks the sign-in cookie and forwards
 * the upgrade to `/api/live` here with the learner's principal, JSON encoded, in this header. A Durable Object is
 * reachable only through its bindings, so only the Worker can set it; the Worker drops any copy a browser sends.
 */
export const LIVE_PRINCIPAL_HEADER = "x-tutor-live-principal"

/** The hibernation tag on every live socket, so the object finds them all again after it wakes. */
export const LIVE_TAG = "live"

/** The most pages of one learner that can follow live at once: a page that keeps reopening can't pile up sockets. */
export const MAX_LIVE_SOCKETS = 32

/** Kept with each socket through hibernation: whose it is, and the course it follows (null: all of them). */
export const LiveAttachment = Schema.Struct({
  learnerId: LearnerId,
  tokenId: TokenId,
  courseId: Schema.NullOr(CourseId)
})
export type LiveAttachment = typeof LiveAttachment.Type

export interface LiveRefusal {
  readonly status: 401 | 404 | 426 | 429
  readonly message: string
}

const decodePrincipal = Schema.decodeUnknownOption(Schema.fromJsonString(Principal))
const decodeCourse = Schema.decodeUnknownOption(CourseId)
const decodeAttachment = Schema.decodeUnknownOption(LiveAttachment)
const encodeChange = Schema.encodeSync(Schema.fromJsonString(LiveChange))

/**
 * Reads a forwarded upgrade: what to attach to the socket, or the status to refuse it with. `open` is how many live
 * sockets the object holds already.
 */
export const readLiveRequest = (
  url: URL,
  header: (name: string) => string | null,
  open: number
): Result.Result<LiveAttachment, LiveRefusal> => {
  if ((header("upgrade") ?? "").toLowerCase() !== "websocket") {
    return Result.fail({ status: 426, message: "Open this as a WebSocket." })
  }
  const principal = decodePrincipal(header(LIVE_PRINCIPAL_HEADER))
  if (Option.isNone(principal)) return Result.fail({ status: 401, message: "Sign in to follow this session." })
  const course = url.searchParams.get("course")
  const courseId = course === null ? Option.some(null) : decodeCourse(course)
  if (Option.isNone(courseId)) return Result.fail({ status: 404, message: "No such course." })
  if (open >= MAX_LIVE_SOCKETS) {
    return Result.fail({ status: 429, message: "Too many pages are open. Close one, then reload this one." })
  }
  return Result.succeed({
    learnerId: principal.value.learnerId,
    tokenId: principal.value.tokenId,
    courseId: courseId.value
  })
}

const MAX_REASON_BYTES = 123
const utf8 = new TextEncoder()

/**
 * The close to answer a page's close with. Only 1000 and 3000 to 4999 are an application's to send. The others are the
 * protocol's own, and some of them (1005 and 1006, for a page that went without a word) throw when sent. Those get a
 * plain 1000, which lets go of the socket as well.
 */
export const closeReply = (code: number, reason: string): { readonly code: number; readonly reason: string } =>
  code === 1000 || (code >= 3000 && code <= 4999)
    ? { code, reason: utf8.encode(reason).length <= MAX_REASON_BYTES ? reason : "" }
    : { code: 1000, reason: "" }

/** The part of a hibernatable WebSocket the hub uses. Alchemy's `Cloudflare.WebSocket` has it. */
export interface LiveSocket {
  send(data: string): Effect.Effect<void>
  deserializeAttachment<T>(): T | null
}

/** Whether a socket following `attachment` wants `change`. Jobs aren't tied to a course: every socket gets them. */
export const concerns = (attachment: LiveAttachment, change: LiveChange): boolean => {
  if (attachment.courseId === null || change._tag === "JobChanged") return true
  return change.courseId === null || change.courseId === attachment.courseId
}

/**
 * Sends `change` to every socket that wants it. A socket without a readable attachment is skipped, and one that fails
 * to send (it closed between the lookup and the send) doesn't stop the others. Returns how many were sent.
 */
export const deliver = (sockets: Iterable<LiveSocket>, change: LiveChange): Effect.Effect<number> => {
  const data = encodeChange(change)
  const targets = Array.from(sockets).filter((socket) =>
    Option.match(decodeAttachment(socket.deserializeAttachment()), {
      onNone: () => false,
      onSome: (a) => concerns(a, change)
    })
  )
  return Effect.forEach(
    targets,
    (socket) =>
      socket.send(data).pipe(
        Effect.as(1),
        Effect.catchCause(() => Effect.succeed(0))
      ),
    { concurrency: 1 }
  ).pipe(Effect.map((sent) => sent.reduce((n, s) => n + s, 0)))
}

/**
 * Fans the object's changes out to its live sockets. Methods publish after their write commits, and each change has
 * been sent to the sockets open at that moment once `publish` is done, so an object that hibernates as soon as it has
 * answered owes nobody a message. The page then fetches what moved.
 */
export class LiveHub extends Context.Service<
  LiveHub,
  {
    readonly publish: (changes: Iterable<LiveChange>) => Effect.Effect<void>
  }
>()("@tutor/learner-store/live/LiveHub") {
  static readonly layer = (sockets: Effect.Effect<Iterable<LiveSocket>>) =>
    Layer.succeed(
      LiveHub,
      LiveHub.of({
        publish: Effect.fn("LiveHub.publish")(function* (changes) {
          for (const change of changes) yield* deliver(yield* sockets, change)
        })
      })
    )
}

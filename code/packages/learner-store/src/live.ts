import { DateTime, Result, Schema } from "effect"
import { getSession, LiveChange, Principal } from "@tutor/core"
import type { LearnerEngine } from "./engine.ts"

/**
 * The session page's live socket, on the learner's object. The Api Worker checks the sign-in cookie and forwards
 * the upgrade here with the learner's principal in this header. A Durable Object is reachable only through its
 * bindings, so only the Worker can set it; the Worker drops any copy a browser sends.
 */
export const LIVE_PRINCIPAL_HEADER = "x-tutor-live-principal"

/** The hibernation tag on every live socket, so the object finds them all again after it wakes. */
export const LIVE_TAG = "live"

/** Close code for a course the learner isn't enrolled in. The page stops retrying on it. */
export const CLOSE_UNKNOWN_COURSE = 4404

/** The part of a workerd WebSocket the live socket uses. */
export interface LiveSocketLike {
  send(data: string): void
  close(code?: number, reason?: string): void
  serializeAttachment(value: unknown): void
  deserializeAttachment(): unknown
}

/** Kept with each socket through hibernation: whose it is, which course it follows, and the last seq it got. */
interface Attachment {
  readonly courseId: string
  readonly principal: unknown
  readonly sent: number
}

const COURSE = /^[a-z0-9][a-z0-9-]{0,63}$/
const decodePrincipal = Schema.decodeUnknownSync(Principal)
const encodeChange = Schema.encodeSync(LiveChange)

/** Reads a forwarded upgrade: the course and the principal the Worker set, or the status to refuse it with. */
export const readLiveRequest = (
  url: string,
  headers: { get(name: string): string | null }
): { readonly courseId: string; readonly principal: unknown } | { readonly status: number; readonly message: string } => {
  if ((headers.get("upgrade") ?? "").toLowerCase() !== "websocket") return { status: 426, message: "Open this as a WebSocket." }
  const courseId = new URL(url).searchParams.get("course") ?? ""
  if (!COURSE.test(courseId)) return { status: 404, message: "No such course." }
  const raw = headers.get(LIVE_PRINCIPAL_HEADER)
  if (raw === null) return { status: 401, message: "Sign in to follow this session." }
  try {
    const principal = JSON.parse(raw) as unknown
    decodePrincipal(principal)
    return { courseId, principal }
  } catch {
    return { status: 401, message: "Sign in to follow this session." }
  }
}

/**
 * Whether the learner has the course. The object checks before it accepts a socket, and answers 404 for a course
 * the learner doesn't have, so the page learns it at once rather than from a close.
 */
export const hasCourse = (engine: LearnerEngine, principal: unknown, courseId: string, now: DateTime.Utc): boolean =>
  Result.isSuccess(engine.handle(decodePrincipal(principal), getSession, { courseId } as any, now))

/** Marks a newly accepted socket with its course and principal. Nothing has been sent on it yet. */
export const attach = (socket: LiveSocketLike, courseId: string, principal: unknown): void =>
  socket.serializeAttachment({ courseId, principal, sent: -1 } satisfies Attachment)

/**
 * Sends one socket its course's view, if the store has moved since the view it last got. A course that has gone
 * since the socket opened closes it with {@link CLOSE_UNKNOWN_COURSE}.
 */
export const sendView = (engine: LearnerEngine, socket: LiveSocketLike, now: DateTime.Utc): void => {
  const a = socket.deserializeAttachment() as Attachment | null
  if (a === null || typeof a !== "object") return
  const result = engine.handle(decodePrincipal(a.principal), getSession, { courseId: a.courseId } as any, now)
  if (Result.isFailure(result)) {
    socket.close(CLOSE_UNKNOWN_COURSE, "You aren't enrolled in this course.")
    return
  }
  const view = result.success
  if (view.seq === a.sent) return
  socket.send(JSON.stringify(encodeChange({ _tag: "SessionChanged", view })))
  socket.serializeAttachment({ ...a, sent: view.seq } satisfies Attachment)
}

/** Sends every open socket its view. One socket that fails to send doesn't stop the others. */
export const broadcast = (engine: LearnerEngine, sockets: Iterable<LiveSocketLike>, now: DateTime.Utc): void => {
  for (const socket of sockets) {
    try {
      sendView(engine, socket, now)
    } catch {
      // A socket that closed between the lookup and the send; the runtime drops it.
    }
  }
}

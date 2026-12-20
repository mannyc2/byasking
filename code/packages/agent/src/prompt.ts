/**
 * What our hosted tutor is told each turn: the same skill every agent gets, what is different here, and which course
 * the page is on. The thread keeps only the talk, so a change to these words reaches every thread at its next turn.
 */
import { Option } from "effect"
import { Prompt } from "effect/ai"
import { SKILL_MD } from "@tutor/core/skill"
import type { CourseId, SessionHandle } from "@tutor/domain"

const skill = SKILL_MD.replace(/^---[\s\S]*?---\n+/u, "")

const HOSTED = `## In this app

You are the tutor built into the Socratic Tutor website. What you write appears as you write it, as plain text:
no Markdown, no headings, no links. A drawing of what you say is added to the stage for you, so don't describe one.

You don't grade answers here. When the learner answers a question you asked, call \`record_answer\` instead of
\`record_check\`, with the question as you asked it, word for word. The app gives the grader the learner's answer
itself; the grader decides the outcome and the misconceptions, and neither the question nor the answer is stored.
If it says the answer wasn't graded, ask the question again in other words.

Only the tools listed are available. For anything else, such as deleting a course or adding a key, send the learner
to Settings.`

/** The context of one turn: the course on the page, and its session if one is open. */
export interface TurnContext {
  readonly courseId: CourseId
  readonly sessionId: Option.Option<SessionHandle>
}

/** The system prompt for one turn. */
export const systemPrompt = (context: TurnContext): string =>
  [
    skill.trimEnd(),
    HOSTED,
    `## Now\n\nThe learner is on course \`${context.courseId}\`. ${Option.match(context.sessionId, {
      onNone: () => "No session is open: call `start_session` before the first question.",
      onSome: (id) => `Session \`${id}\` is open.`
    })}`
  ].join("\n\n")

/**
 * The thread cut to at most `max` messages, from a message of the learner's, so no reply or tool result is left
 * without what it answers. A thread too long to cut that way is kept whole.
 */
export const trimThread = (thread: Prompt.Prompt, max: number): Prompt.Prompt => {
  const messages = thread.content
  if (messages.length <= max) return thread
  const start = messages.findIndex((message, index) => index >= messages.length - max && message.role === "user")
  return start < 0 ? thread : Prompt.fromMessages(messages.slice(start))
}

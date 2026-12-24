/**
 * What our hosted tutor is told each turn: the same skill every agent gets, what is different here, and which course
 * the page is on. The thread keeps only the talk, so a change to these words reaches every thread at its next turn.
 */
import { Option } from "effect"
import { Prompt } from "effect/ai"
import { SKILL_MD } from "@tutor/core/skill"
import type { CourseId, SessionHandle } from "@tutor/domain"
import { CACHE_MARK } from "./clientMap.ts"

const skill = SKILL_MD.replace(/^---[\s\S]*?---\n+/u, "")

const HOSTED = `## In this app

You are the tutor built into the Socratic Tutor website. What you write appears as you write it, as plain text:
no Markdown, no headings, no links. Your words are the captions of a stage, so keep to a few short sentences.

You don't grade answers here. When the learner answers a question you asked, call \`record_answer\` instead of
\`record_check\`, with the question as you asked it, word for word. The app gives the grader the learner's answer
itself; the grader decides the outcome and the misconceptions, and neither the question nor the answer is stored.
If it says the answer wasn't graded, ask the question again in other words.

Only the tools listed are available. For anything else, such as deleting a course or adding a key, send the learner
to Settings.

## The stage

Show at most one thing for each reply, and only when seeing it helps. Look before you draw:

1. Call \`find_beats\` for the course and the skill first, every time. Beats saved with a shared course were made to be
   used again. If one fits, show it with \`show_beat\`, changing only what this learner needs.
2. If none fits and a picture would help, \`guide_diagram\` says which of the 33 types suits it. Check yours with
   \`check_diagram\`, then call \`show_diagram\`. Give each diagram the skill it is for.
3. If what is up already says it, change that: \`update_stage\` marks parts of a beat or points at one, and
   \`patch_diagram\` changes a diagram at the revision you last saw.

If you show nothing, the app may draw your reply itself. Don't describe a picture, and don't ask for one.

Before you quote or rely on a text of the course, find it with \`search_corpus\` and read it with \`get_passage\`. Quote
it exactly and cite its ref. If it isn't there, say so instead of quoting from memory.

When the learner answers on the stage, their message says so in words, and \`read_answer\` has the parts they picked by
id. If they picked parts of a diagram, keep that with \`record_board_action\`.

When a tool for the stage or the texts fails, its answer says how to fix the call. Try once more, or go on in words.`

/** The context of one turn: the course on the page, and its session if one is open. */
export interface TurnContext {
  readonly courseId: CourseId
  readonly sessionId: Option.Option<SessionHandle>
}

/** What every turn is told, whoever is learning. The tools come before it in a request, so its mark caches both. */
const ALWAYS = Prompt.systemMessage({
  content: `${skill.trimEnd()}\n\n${HOSTED}`,
  options: { anthropic: { cacheControl: CACHE_MARK } }
})

/** The system prompt for one turn, with what differs between turns last. */
export const systemPrompt = (context: TurnContext): ReadonlyArray<Prompt.SystemMessage> => [
  ALWAYS,
  Prompt.systemMessage({
    content: `## Now\n\nThe learner is on course \`${context.courseId}\`. ${Option.match(context.sessionId, {
      onNone: () => "No session is open: call `start_session` before the first question.",
      onSome: (id) => `Session \`${id}\` is open.`
    })}`
  })
]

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

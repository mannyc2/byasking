import { Effect, Schema } from "effect"
import { type CourseId, type LearnerId, Refusal } from "@tutor/domain"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { BeatCheck } from "../beatCheck.ts"
import { type AuthoredBeat, checkedWords, decodeDraft, draftOf, encodePayload } from "./beatPayload.ts"

/** A beat that isn't one the stage could show: too long a caption, too many parts and the like. */
export class BeatRefused extends Refusal<BeatRefused, { readonly brand: unique symbol }>()(
  "BeatRefused",
  {
    title: Schema.String,
    reason: Schema.String
  },
  ({ reason, title }) => `"${title}" can't be saved: ${reason}`
) {}

/**
 * Saves a beat for its course, version and skill, once BeatCheck has found every citation in the course's texts and
 * every quotation word for word. `added` is false when the same beat was saved already.
 */
export const saveCheckedBeat = Effect.fn("saveCheckedBeat")(function* ({
  beat,
  courseId,
  owner
}: {
  readonly courseId: CourseId
  readonly owner: LearnerId
  readonly beat: AuthoredBeat
}) {
  const store = yield* CourseStore
  const refuse = (error: Schema.SchemaError) => new BeatRefused({ title: beat.title, reason: error.message })
  const draft = yield* decodeDraft(draftOf(beat)).pipe(Effect.mapError(refuse))
  const words = checkedWords(beat)
  const refs = yield* BeatCheck.use((check) => check.check({ courseId, viewer: owner, text: words }))
  const payload = yield* encodePayload({ kind: draft.scene._tag, words, draft }).pipe(Effect.mapError(refuse))
  const { pinned = false, title } = beat
  const { skillId } = draft
  const had = yield* store.findBeats({ courseId, viewer: owner, skillId }).pipe(Effect.orDie)
  const same = had.find((one) => one.title === title && JSON.stringify(one.payload) === JSON.stringify(payload))
  if (same !== undefined && same.pinned === pinned) return { beat: same, added: false }
  const saved = yield* store.saveBeat({ courseId, owner, skillId, title, refs, payload, pinned })
  return { beat: saved, added: same === undefined }
})

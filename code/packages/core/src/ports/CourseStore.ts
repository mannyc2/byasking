import { Context, type Effect } from "effect"
import type { CourseId, InvalidSkillMap, LearnerId, SkillId, SkillSeed, UnknownCourse } from "@tutor/domain"
import type * as Catalogue from "../capabilities/catalogue.ts"
import type { SavedBeat } from "../capabilities/corpus.ts"
import type * as Corpus from "./CorpusSearch.ts"
import type { CountEvent } from "./courseRules.ts"

/** Who is asking. Null is a visitor who isn't signed in, and sees what anyone with the link sees. */
export type Viewer = LearnerId | null

interface Seen {
  readonly courseId: CourseId
  readonly viewer: Viewer
}
interface Owned {
  readonly courseId: CourseId
  readonly owner: LearnerId
}
/** It names the course and no one on it. */
interface Counted {
  readonly courseId: CourseId
  readonly event: CountEvent
}

/** A learner who asked to be shown on a course, under the name they gave for it. */
export interface ShownLearner {
  readonly learnerId: LearnerId
  readonly name: string
  /** The skill they're on. Null once there's nothing left to teach. */
  readonly skillId: SkillId | null
  /** How many of its skills they have learned. */
  readonly learned: number
}

type NotMine = UnknownCourse | Corpus.NotCourseOwner

/**
 * The shared catalogue: courses, their versions, texts and saved beats. Nothing a learner does is in it, but for those
 * who ask to be shown on a course: their row is there from when they ask until they stop. A course someone may not see is `UnknownCourse`, the same as one that isn't there. Sources added since the last publish stay the
 * owner's own until the next one, since that is when the owner says they may be shared.
 */
export class CourseStore extends Context.Service<
  CourseStore,
  {
    /** Puts an owner's course in the catalogue, private, with its first version a draft. Doing it again changes nothing. */
    readonly createSharedCourse: (
      input: Owned & { readonly title: string; readonly description: string; readonly skills: ReadonlyArray<SkillSeed> }
    ) => Effect.Effect<Catalogue.SharedCourse, InvalidSkillMap | NotMine>
    readonly getSharedCourse: (input: Seen) => Effect.Effect<Catalogue.SharedCourse, UnknownCourse>
    /** Public courses, newest first, whose title or description has every word of `query`. */
    readonly listPublicCourses: (input: {
      readonly query: string
      readonly after?: CourseId | undefined
      readonly limit: number
    }) => Effect.Effect<Catalogue.CataloguePage>
    readonly publishCourse: (
      input: Catalogue.PublishInput
    ) => Effect.Effect<Catalogue.SharedCourse, NotMine | Corpus.RightsNotConfirmed | InvalidSkillMap>
    /** The latest published version to learn from, which no later publish changes. It keeps no trace of who asked. */
    readonly copyCourse: (input: Seen) => Effect.Effect<Catalogue.CourseCopy, UnknownCourse>
    /** Every version that was shared, newest first. */
    readonly listCourseVersions: (input: Seen) => Effect.Effect<ReadonlyArray<Catalogue.CourseEdition>, UnknownCourse>
    readonly getOwnerCounts: (input: Owned) => Effect.Effect<Catalogue.OwnerCounts, NotMine>
    /** Counts for a course that's gone are dropped. */
    readonly recordAnonymousCountEvent: (input: Counted) => Effect.Effect<void>
    /** Keeps what was said, and not who said it. */
    readonly reportCourse: (
      input: Seen & { readonly reason: Catalogue.ReportReason; readonly details: string }
    ) => Effect.Effect<void, UnknownCourse>
    /** Who asked to be shown on a course: the viewer first, if they did, then the last to move. */
    readonly listLearners: (
      input: Seen & { readonly limit: number }
    ) => Effect.Effect<ReadonlyArray<ShownLearner>, UnknownCourse>
    /** Shows a learner on a course, or brings their row up to date. Only for one who asked. */
    readonly showLearner: (input: ShownLearner & Pick<Seen, "courseId">) => Effect.Effect<void, UnknownCourse>
    readonly hideLearner: (input: Pick<Seen, "courseId"> & Pick<ShownLearner, "learnerId">) => Effect.Effect<void>
    /** Takes a learner off every course, for an account that is going. */
    readonly forgetLearner: (learnerId: LearnerId) => Effect.Effect<void>
    readonly addSource: (
      input: Corpus.NewSource
    ) => Effect.Effect<Corpus.SourceAdded, NotMine | Corpus.SourceUnreadable>
    readonly listSources: (input: Seen) => Effect.Effect<ReadonlyArray<Corpus.SourceView>, UnknownCourse>
    readonly getPassage: (
      input: Seen & Corpus.RefRange & { readonly sourceId: Corpus.SourceId }
    ) => Effect.Effect<Corpus.Passage, UnknownCourse | Corpus.UnknownSource | Corpus.UnknownPassage>
    /** A source from its first unit to its last. One that isn't ready has none yet. */
    readonly readSource: (
      input: Seen & { readonly sourceId: Corpus.SourceId }
    ) => Effect.Effect<Corpus.Passage, UnknownCourse | Corpus.UnknownSource>
    /** Saves a beat to the course's latest version. Check its citations first: the store takes `refs` as given. */
    readonly saveBeat: (
      input: Owned & Pick<SavedBeat, "skillId" | "title" | "refs" | "payload" | "pinned">
    ) => Effect.Effect<SavedBeat, NotMine>
    /** Pinned ones first, then the newest. */
    readonly findBeats: (
      input: Seen & { readonly skillId?: SkillId | undefined; readonly ref?: string | undefined }
    ) => Effect.Effect<ReadonlyArray<SavedBeat>, UnknownCourse>
  }
>()("@tutor/core/ports/CourseStore") {}

/** What a page asks our model, for `draft_course`, `propose_map_changes` and `describe_text`. None saves anything. */
import { Effect, Layer } from "effect"
import { CourseAuthor } from "@tutor/agent"
import {
  authoredCourse,
  CurrentPrincipal,
  describeText,
  draftCourse,
  LearnerStore,
  proposeMapChanges
} from "@tutor/core"
import { withCatalogue } from "@tutor/core/capabilities/catalogue"

const Drafts = draftCourse.layer(
  Effect.map(
    CourseAuthor,
    (author) =>
      ({ goal }) =>
        Effect.flatMap(CurrentPrincipal, ({ learnerId }) => author.draft({ learnerId, goal: goal.trim() }))
  )
)

/** Over the learner's own copy, as `edit_skill_map` is, so a course someone else shared can be made one's own too. */
const Proposals = proposeMapChanges.layer(
  Effect.map(CourseAuthor, (author) =>
    Effect.fnUntraced(function* ({ courseId, earlier, message }: typeof proposeMapChanges.spec.input.Type) {
      const { learnerId } = yield* CurrentPrincipal
      const { skills, title, version } = yield* LearnerStore.use((store) => store.getCourse({ courseId }))
      const seeds = skills.map(({ name, prerequisites, skillId }) => ({ id: skillId, name, prerequisites }))
      const map = { courseId, title, version, skills: seeds }
      const { changes, say } = yield* author.propose({ learnerId, map, message, earlier })
      return { say, version, changes }
    })
  )
)

const Descriptions = describeText.layer(
  Effect.flatMap(CourseAuthor, (author) =>
    withCatalogue(
      Effect.fnUntraced(function* ({ courseId, fileName, opening }: typeof describeText.spec.input.Type) {
        const { learnerId } = yield* CurrentPrincipal
        yield* authoredCourse(courseId)
        return yield* author.describe({ learnerId, fileName, opening })
      })
    )
  )
)

/** Needs the catalogue and `CourseAuthor`. */
export const Authoring = Layer.mergeAll(Drafts, Proposals, Descriptions)

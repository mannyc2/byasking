/** What the studio asks our model, for `propose_map_changes` and `describe_text`. Both read the course, and save nothing. */
import { Effect, Layer } from "effect"
import { CourseAuthor } from "@tutor/agent"
import { authoredCourse, CurrentPrincipal, describeText, LearnerStore, proposeMapChanges } from "@tutor/core"
import { withCatalogue } from "@tutor/core/capabilities/catalogue"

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
export const Authoring = Layer.mergeAll(Proposals, Descriptions)

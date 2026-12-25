import { seedMeno } from "../../../../packages/course/test/meno.ts"
import { CourseId, EventId, SkillId, TokenId } from "@tutor/domain"
import { learnerPorts } from "@tutor/learner-store"
import { appForTest, type TestAppOptions } from "./harness.ts"

export const eventId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`

/** The whole app: Ada with a course of her own called "logic", and the Meno in the catalogue as hers. */
export const startStudio = async (options: TestAppOptions = {}) => {
  const app = appForTest(options)
  const ada = await app.learnerFor("ada")
  const { own: store } = learnerPorts(app.objectOf(ada.learnerId), {
    learnerId: ada.learnerId,
    tokenId: TokenId.make("web:test"),
    client: "web",
    agent: "web",
    scopes: ["tutor:manage"],
    jurisdiction: "g"
  })
  await app.runtime.runPromise(
    store.createCourse({
      eventId: EventId.make(eventId(900)),
      courseId: CourseId.make("logic"),
      title: "Logic",
      skills: [{ id: SkillId.make("tables"), name: "Truth tables", prerequisites: [] }]
    })
  )
  await app.runtime.runPromise(seedMeno(ada.learnerId))
  return { ada, app }
}

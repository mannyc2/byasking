import { CourseId, SkillId } from "@tutor/domain"
import { REPUBLIC_514A_521B } from "../texts/republicText.ts"
import { republicBeats } from "./republicBeats.ts"
import { ascent, dividedLine, roundTrip, theDen } from "./republicDiagrams.ts"
import { republicGoodBeats } from "./republicGoodBeats.ts"
import { skill, type StarterCourse } from "./types.ts"

/**
 * The allegory of the cave, Republic VII 514a to 521b: appearance and reality, the ascent to the good, education as
 * turning the soul, and the duty to go back down. Cited by Stephanus page and section, `[[Republic 517b]]`.
 */
const skills = [
  skill("cave-image", "Describe the den, its prisoners, the fire and the wall"),
  skill("shadows", "Say why the prisoners take shadows for the truth", "cave-image"),
  skill("release", "Explain why turning towards the light hurts", "shadows"),
  skill("ascent", "Order the stages of the ascent, up to the sun", "release"),
  skill("return", "Explain why the one who returns looks ridiculous to the prisoners", "ascent"),
  skill("divided-line", "Map the allegory onto the world of sight and the intellectual world", "ascent"),
  skill("conversion", "Explain education as turning the whole soul", "divided-line", "release"),
  skill("descent", "Weigh the case that philosophers must go back down to rule", "conversion", "return")
]

const s = (id: string) => SkillId.make(id)

export const republic: StarterCourse = {
  courseId: CourseId.make("plato-republic-cave"),
  title: "Plato's Republic: The Allegory of the Cave",
  description:
    "Prisoners who take shadows for the truth, the painful ascent to the sun, and the return to the den: Book VII's image of education, appearance and reality, and why those who see the good must rule.",
  summary:
    "The first version: Jowett's Republic from 514a to 521b with Stephanus numbers, the den and the ascent drawn, and argument maps.",
  skills,
  sources: [
    {
      title: "Republic",
      edition:
        "Project Gutenberg ebook 1497, Book VII 514a to 521b, Stephanus sections placed from Burnet's Greek on Perseus",
      translator: "Benjamin Jowett",
      licence: "Public domain (Jowett died 1893)",
      format: "stephanus",
      text: REPUBLIC_514A_521B
    }
  ],
  diagrams: [
    { id: "the-den", skillId: s("cave-image"), title: theDen.label, source: theDen },
    { id: "ascent", skillId: s("ascent"), title: ascent.label, source: ascent },
    { id: "divided-line", skillId: s("divided-line"), title: dividedLine.label, source: dividedLine },
    roundTrip
  ],
  beats: [...republicBeats, ...republicGoodBeats]
}

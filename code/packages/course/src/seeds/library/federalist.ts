import { CourseId, SkillId } from "@tutor/domain"
import { FEDERALIST_10, FEDERALIST_51 } from "../texts/federalist.ts"
import { federalistBeats } from "./federalistBeats.ts"
import { compound, remedies, sphere, twoPapers } from "./federalistDiagrams.ts"
import { skill, type StarterCourse } from "./types.ts"

/**
 * Madison on faction and on the structure that checks it: No. 10's argument for a large republic, then No. 51's
 * separation of powers. Each paper is cited by paragraph, `[[Federalist No. 10 sec-1.5]]` for its fifth.
 */
const skills = [
  skill("faction", "Define a faction as Madison does"),
  skill("causes", "Explain why the causes of faction cannot be removed", "faction"),
  skill("democracy-republic", "Tell a pure democracy from a republic", "causes"),
  skill(
    "extended-sphere",
    "Argue that a large republic controls faction better than a small one",
    "democracy-republic"
  ),
  skill("separation", "Explain why each department needs the means to resist the others", "causes"),
  skill("legislature", "Say why the legislature is divided and the executive fortified", "separation"),
  skill("double-security", "Explain the double security of the compound republic", "separation", "extended-sphere")
]

const s = (id: string) => SkillId.make(id)
const paper = (number: 10 | 51, text: string) => ({
  title: `Federalist No. ${number}`,
  edition: "The Federalist Papers, Project Gutenberg ebook 1404, the body of the paper",
  translator: "James Madison (original English)",
  licence: "Public domain (published 1787 and 1788)",
  format: "heading" as const,
  text
})

export const federalist: StarterCourse = {
  courseId: CourseId.make("federalist-10-51"),
  title: "The Federalist Nos. 10 and 51",
  description:
    "Why faction cannot be cured at its causes, why a large republic controls its effects, and why ambition must be made to counteract ambition: Madison's two papers read as one argument.",
  summary:
    "The first version: both papers word for word, cited by paragraph, with argument maps and the structure of the compound republic drawn.",
  skills,
  sources: [paper(10, FEDERALIST_10), paper(51, FEDERALIST_51)],
  diagrams: [
    { id: "remedies", skillId: s("causes"), title: remedies.label, source: remedies },
    { id: "sphere", skillId: s("extended-sphere"), title: sphere.label, source: sphere },
    { id: "compound", skillId: s("double-security"), title: compound.label, source: compound },
    { id: "two-papers", skillId: s("double-security"), title: "Nos. 10 and 51 as one argument", source: twoPapers }
  ],
  beats: federalistBeats
}

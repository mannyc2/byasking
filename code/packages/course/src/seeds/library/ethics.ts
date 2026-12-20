import { CourseId, SkillId } from "@tutor/domain"
import { ETHICS_1094A_1098B } from "../texts/ethicsText.ts"
import { ethicsBeats } from "./ethicsBeats.ts"
import { ethicsLifeBeats } from "./ethicsLifeBeats.ts"
import { kindsOfLife, masterArts } from "./ethicsDiagrams.ts"
import { skill, type StarterCourse } from "./types.ts"

/**
 * Nicomachean Ethics I, chapters 1 to 8: from ends and the arts that serve them to the chief good, the three lives, the
 * marks of a final end, and the function argument that defines happiness. Cited by Bekker page, column and line.
 */
const skills = [
  skill("ends", "Tell ends that are activities from ends that are products"),
  skill("master-arts", "Rank the arts under the master art each one serves", "ends"),
  skill("chief-good", "Argue that there is a chief good, desired for its own sake", "master-arts"),
  skill("politics", "Say why politics is the science of the good for man", "chief-good"),
  skill("precision", "Ask of each subject only the precision it admits", "politics"),
  skill("three-lives", "Weigh the lives of enjoyment, politics and contemplation", "chief-good"),
  skill("final-good", "Test happiness as final and self-sufficient", "three-lives"),
  skill("function-argument", "Reconstruct the function argument", "final-good"),
  skill(
    "eudaimonia",
    "Define happiness as activity of soul in accordance with virtue, in a complete life",
    "function-argument"
  )
]

const s = (id: string) => SkillId.make(id)

export const ethics: StarterCourse = {
  courseId: CourseId.make("aristotle-ethics-1"),
  title: "Aristotle's Nicomachean Ethics, Book I",
  description:
    "What is the good for man? From every art aiming at some good, through the chief good and the three lives, to the function argument: happiness as activity of soul in accordance with virtue.",
  summary:
    "The first version: Ross's Book I, chapters 1 to 8, with Bekker numbers, argument maps for each step and the function argument drawn.",
  skills,
  sources: [
    {
      title: "Nicomachean Ethics",
      edition: "Book I, 1094a1 to 1098b, as the MIT Internet Classics Archive has it, Bekker numbers from Perseus",
      translator: "W. D. Ross",
      licence: "Public domain in the United States (Oxford, 1908)",
      format: "bekker",
      text: ETHICS_1094A_1098B
    }
  ],
  diagrams: [
    { id: "master-arts", skillId: s("master-arts"), title: masterArts.label, source: masterArts },
    { id: "kinds-of-life", skillId: s("function-argument"), title: kindsOfLife.label, source: kindsOfLife },
    {
      id: "ends-ladder",
      skillId: s("final-good"),
      title: "Ends chosen for the sake of others, and the end chosen for itself",
      source: {
        _tag: "Mermaid",
        text: [
          "flowchart BT",
          '  W["Wealth, flutes, instruments"] -->|chosen for the sake of| V["Honour, pleasure, reason, every virtue"]',
          '  V -->|chosen also for the sake of| H["Happiness"]',
          '  H -->|chosen for| H2["Itself alone: final without qualification"]'
        ].join("\n")
      }
    }
  ],
  beats: [...ethicsBeats, ...ethicsLifeBeats]
}

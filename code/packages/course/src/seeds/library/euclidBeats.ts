import { SkillId } from "@tutor/domain"
import type { AuthoredBeat } from "../../studio/beatPayload.ts"
import { equilateral } from "./euclidDiagrams.ts"
import { diagramScene } from "./types.ts"

const s = (id: string) => SkillId.make(id)
const words = (text: string) => ({ _tag: "Words" as const, says: { text } })
const source = (id: string, text: string) => ({ id, text, madeBy: "source" as const })

const firstPrinciples: AuthoredBeat = {
  skillId: s("first-principles"),
  title: "What Euclid asks you to grant",
  says: [
    {
      text: "Euclid begins with what cannot be divided: “A point is that which has no part.”",
      cite: "Elements sec-1.1"
    },
    {
      text: "A circle is fixed by one property, that “all the straight lines falling upon it from one point among those lying within the figure are equal to one another.”",
      cite: "Elements sec-1.15"
    },
    {
      text: "The third postulate lets you “describe a circle with any centre and distance.”",
      cite: "Elements sec-2.3"
    },
    {
      text: "And the first common notion is the rule I.1 will lean on: “Things which are equal to the same thing are also equal to one another.”",
      cite: "Elements sec-3.1"
    }
  ],
  ask: words("Which of these could you check with a ruler and compass, and which do you simply have to grant?"),
  scene: {
    _tag: "Passage",
    label: "Euclid's starting points",
    source: "Elements",
    units: [
      { ref: "sec-1.1", heading: "Def. I.1", text: "A point is that which has no part." },
      {
        ref: "sec-1.15",
        heading: "Def. I.15",
        text: "A circle is a plane figure contained by one line such that all the straight lines falling upon it from one point among those lying within the figure are equal to one another;"
      },
      { ref: "sec-2.3", heading: "Post. 3", text: "To describe a circle with any centre and distance." },
      {
        ref: "sec-3.1",
        heading: "C.N. 1",
        text: "Things which are equal to the same thing are also equal to one another."
      }
    ],
    phrases: [
      { ref: "sec-1.15", words: "are equal to one another", signal: { link: "link1" } },
      { ref: "sec-3.1", words: "equal to the same thing", signal: { link: "link1" } }
    ]
  },
  pinned: true
}

const prop1: AuthoredBeat = {
  skillId: s("prop-1"),
  title: "Two circles make an equilateral triangle",
  says: [
    {
      text: "The first proposition sets a task: “On a given finite straight line to construct an equilateral triangle.”",
      cite: "Elements sec-4.1"
    },
    {
      text: "Two circles do the work, one “with centre A and distance AB” and one with centre B, and C is where they cut.",
      cite: "Elements sec-4.1"
    },
    {
      text: "The definition of a circle gives AC equal to AB and BC equal to BA, and then “things which are equal to the same thing are also equal to one another.”",
      cite: "Elements sec-4.1"
    },
    {
      text: "So “the triangle ABC is equilateral; and it has been constructed on the given finite straight line AB.”",
      cite: "Elements sec-4.1"
    }
  ],
  ask: {
    _tag: "Choice",
    says: { text: "Which of Euclid's starting points says that the two circles meet at C?" },
    choices: [
      { value: "post-1", label: "Postulate 1" },
      { value: "post-3", label: "Postulate 3" },
      { value: "def-15", label: "Definition 15" },
      { value: "none", label: "None of them", detail: "The proof takes the meeting point from the figure." }
    ]
  },
  scene: diagramScene(equilateral),
  pinned: true
}

const prop4: AuthoredBeat = {
  skillId: s("prop-4"),
  title: "Side-angle-side by laying one triangle on the other",
  says: [
    {
      text: "I.4 says two sides and the angle they contain settle the rest: the triangles “will also have the base equal to the base”.",
      cite: "Elements sec-4.4"
    },
    {
      text: "Euclid proves it by moving one triangle onto the other: “if the triangle ABC be applied to the triangle DEF”, with A on D and AB along DE.",
      cite: "Elements sec-4.4"
    },
    {
      text: "The proof rests on a common notion: “Things which coincide with one another are equal to one another.”",
      cite: "Elements sec-3.4"
    }
  ],
  ask: words("Moving a triangle is supposed not to change it. Which postulate or common notion grants that?"),
  scene: {
    _tag: "ArgumentMap",
    label: "I.4 by superposition",
    layout: "chain",
    premises: [
      source("b-on-e", "A placed on D and AB along DE puts B on E, because AB equals DE"),
      source("c-on-f", "AC falls along DF, because angle BAC equals angle EDF, so C falls on F"),
      source("bases", "Two straight lines cannot enclose a space, so BC coincides with EF")
    ],
    conclusion: {
      ...source("equal", "The bases, the triangles and the remaining angles are equal"),
      signal: { state: "agree" }
    },
    edges: [
      { from: "b-on-e", to: "c-on-f" },
      { from: "c-on-f", to: "bases" },
      { from: "bases", to: "equal", words: "C.N. 4" }
    ]
  }
}

const prop5: AuthoredBeat = {
  skillId: s("prop-5"),
  title: "Why the base angles of an isosceles triangle are equal",
  says: [
    {
      text: "I.5 states that “In isosceles triangles the angles at the base are equal to one another”.",
      cite: "Elements sec-4.5"
    },
    {
      text: "Euclid extends the equal sides, takes F on BD, cuts off AG equal to AF, and joins FC and GB, so that I.4 has triangles to work on.",
      cite: "Elements sec-4.5"
    },
    {
      text: "I.4 is used twice: first “the base FC is equal to the base GB”, then for the triangles BFC and CGB.",
      cite: "Elements sec-4.5"
    },
    {
      text: "Taking equal angles from equal angles leaves “the remaining angle ABC is equal to the remaining angle ACB”.",
      cite: "Elements sec-4.5"
    }
  ],
  ask: words("Why doesn't Euclid just turn the triangle over and lay it on itself?"),
  scene: {
    _tag: "ArgumentMap",
    label: "I.5, the bridge of asses",
    layout: "converging",
    premises: [
      source("isosceles", "AB equals AC, and the sides are produced to D and E"),
      { ...source("cut-off", "AG is cut off equal to AF"), name: "I.3" },
      { ...source("first", "Triangle AFC equals triangle AGB"), name: "I.4", signal: { link: "link1" } },
      { ...source("second", "Triangle BFC equals triangle CGB"), name: "I.4", signal: { link: "link1" } }
    ],
    conclusion: { ...source("base-angles", "Angle ABC equals angle ACB"), signal: { state: "agree" } }
  }
}

/** Beats from the first principles to I.5, each checked against Heath's words before the course is published. */
export const euclidBeats: ReadonlyArray<AuthoredBeat> = [firstPrinciples, prop1, prop4, prop5]

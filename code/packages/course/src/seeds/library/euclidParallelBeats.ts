import { SkillId } from "@tutor/domain"
import type { AuthoredBeat } from "../../studio/beatPayload.ts"
import { angleSum, pythagoras } from "./euclidDiagrams.ts"
import { diagramScene } from "./types.ts"

const s = (id: string) => SkillId.make(id)
const words = (text: string) => ({ _tag: "Words" as const, says: { text } })
const source = (id: string, text: string) => ({ id, text, madeBy: "source" as const })

const parallels: AuthoredBeat = {
  skillId: s("parallels"),
  title: "Parallels and the fifth postulate",
  says: [
    {
      text: "Parallels are defined by what never happens: they are lines which, “being produced indefinitely in both directions, do not meet one another in either direction.”",
      cite: "Elements sec-1.23"
    },
    {
      text: "The fifth postulate says when lines do meet: “the two straight lines, if produced indefinitely, meet on that side on which are the angles less than the two right angles”.",
      cite: "Elements sec-2.5"
    },
    {
      text: "I.27 gets parallels from equal alternate angles without it: “the straight lines will be parallel to one another.”",
      cite: "Elements sec-4.27"
    },
    {
      text: "I.29 runs the other way, and is the first proposition to need the postulate: “A straight line falling on parallel straight lines makes the alternate angles equal to one another”.",
      cite: "Elements sec-4.29"
    }
  ],
  ask: words("I.27 manages without the fifth postulate and I.29 does not. What does I.29 claim that I.27 does not?"),
  scene: {
    _tag: "Passage",
    label: "From the definition to I.29",
    source: "Elements",
    units: [
      {
        ref: "sec-1.23",
        heading: "Def. I.23",
        text: "Parallel straight lines are straight lines which, being in the same plane and being produced indefinitely in both directions, do not meet one another in either direction."
      },
      {
        ref: "sec-4.27",
        heading: "Prop. I.27",
        text: "If a straight line falling on two straight lines make the alternate angles equal to one another, the straight lines will be parallel to one another."
      },
      {
        ref: "sec-4.29",
        heading: "Prop. I.29",
        text: "A straight line falling on parallel straight lines makes the alternate angles equal to one another, the exterior angle equal to the interior and opposite angle, and the interior angles on the same side equal to two right angles."
      }
    ],
    phrases: [
      { ref: "sec-4.27", words: "make the alternate angles equal to one another", signal: { link: "link1" } },
      { ref: "sec-4.29", words: "makes the alternate angles equal to one another", signal: { link: "link2" } }
    ]
  }
}

const prop32: AuthoredBeat = {
  skillId: s("prop-32"),
  title: "The angles of a triangle make two right angles",
  says: [
    {
      text: "The famous half of I.32 is that “the three interior angles of the triangle are equal to two right angles.”",
      cite: "Elements sec-4.32"
    },
    {
      text: "The proof opens with a parallel: “let CE be drawn through the point C parallel to the straight line AB.”",
      cite: "Elements sec-4.32"
    },
    {
      text: "Then I.29 carries the angle at A over to C, since “the alternate angles BAC, ACE are equal to one another.”",
      cite: "Elements sec-4.32"
    },
    {
      text: "Adding ACB to each, “the angles ABC, BCA, CAB are also equal to two right angles.”",
      cite: "Elements sec-4.32"
    }
  ],
  ask: words("Where in this proof does the fifth postulate do its work?"),
  scene: diagramScene(angleSum),
  pinned: true
}

const areas: AuthoredBeat = {
  skillId: s("areas"),
  title: "A parallelogram is double the triangle in the same parallels",
  says: [
    {
      text: "I.41 is the tool I.47 needs: “If a parallelogram have the same base with a triangle and be in the same parallels, the parallelogram is double of the triangle.”",
      cite: "Elements sec-4.41"
    }
  ],
  ask: words("Why does it matter that the triangle's apex lies on the far parallel, and not just anywhere?"),
  scene: {
    _tag: "ArgumentMap",
    label: "I.41",
    layout: "converging",
    premises: [
      source("base", "The parallelogram and the triangle stand on the same base"),
      source("between", "Both lie between the same parallels")
    ],
    conclusion: { ...source("double", "The parallelogram is double of the triangle"), signal: { state: "agree" } }
  }
}

const prop47: AuthoredBeat = {
  skillId: s("prop-47"),
  title: "The theorem of Pythagoras, as Euclid proves it",
  says: [
    {
      text: "I.47 says that “the square on the side subtending the right angle is equal to the squares on the sides containing the right angle.”",
      cite: "Elements sec-4.47"
    },
    {
      text: "Joining AD and FC, I.4 gives that “the triangle ABD is equal to the triangle FBC.”",
      cite: "Elements sec-4.47"
    },
    {
      text: "Then I.41 doubles each: “the parallelogram BL is double of the triangle ABD”, and the square GB is double of FBC.",
      cite: "Elements sec-4.47"
    },
    {
      text: "Doing the same on the other side, “the whole square BDEC is equal to the two squares GB, HC.”",
      cite: "Elements sec-4.47"
    }
  ],
  ask: words("The proof never measures a length. What is it comparing instead?"),
  scene: diagramScene(pythagoras),
  pinned: true
}

/** Beats from the parallel postulate to the theorem of Pythagoras, checked against Heath's words. */
export const euclidParallelBeats: ReadonlyArray<AuthoredBeat> = [parallels, prop32, areas, prop47]

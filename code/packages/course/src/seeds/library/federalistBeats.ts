import { SkillId } from "@tutor/domain"
import type { AuthoredBeat } from "../../studio/beatPayload.ts"
import { compound, remedies, sphere } from "./federalistDiagrams.ts"
import { diagramScene } from "./types.ts"

const s = (id: string) => SkillId.make(id)
const words = (text: string) => ({ _tag: "Words" as const, says: { text } })
const ten = (place: string) => `Federalist No. 10 ${place}`
const fiftyOne = (place: string) => `Federalist No. 51 ${place}`
const part = (id: string, text: string) => ({ id, text, madeBy: "source" as const })
const agreed = (id: string, text: string) => ({ ...part(id, text), signal: { state: "agree" as const } })

/** Beats for Nos. 10 and 51, cited by paragraph and checked against Madison's words. */
export const federalistBeats: ReadonlyArray<AuthoredBeat> = [
  {
    skillId: s("faction"),
    title: "What Madison means by a faction",
    says: [
      {
        text: "Madison defines it: “By a faction, I understand a number of citizens, whether amounting to a majority or a minority of the whole”.",
        cite: ten("sec-1.2")
      },
      {
        text: "They are “united and actuated by some common impulse of passion, or of interest, adversed to the rights of other citizens”.",
        cite: ten("sec-1.2")
      },
      {
        text: "There are “two methods of curing the mischiefs of faction: the one, by removing its causes; the other, by controlling its effects.”",
        cite: ten("sec-1.3")
      }
    ],
    ask: words(
      "By this definition, can a majority be a faction? What makes a group a faction rather than just a party?"
    ),
    scene: {
      _tag: "ArgumentMap",
      label: "The marks of a faction",
      layout: "converging",
      premises: [
        part("number", "A number of citizens, a majority or a minority"),
        part("impulse", "United by a common impulse of passion or of interest"),
        {
          ...part("adverse", "Adverse to the rights of others, or to the community's lasting interests"),
          signal: { link: "link1" as const }
        }
      ],
      conclusion: agreed("faction", "A faction")
    },
    pinned: true
  },
  {
    skillId: s("causes"),
    title: "Why the causes of faction cannot be removed",
    says: [
      {
        text: "One way to remove the causes is “destroying the liberty which is essential to its existence”.",
        cite: ten("sec-1.4")
      },
      {
        text: "That cure is worse than the disease: “Liberty is to faction what air is to fire”.",
        cite: ten("sec-1.5")
      },
      {
        text: "The other way cannot work, since “The latent causes of faction are thus sown in the nature of man”.",
        cite: ten("sec-1.7")
      },
      {
        text: "So “the CAUSES of faction cannot be removed, and that relief is only to be sought in the means of controlling its EFFECTS.”",
        cite: ten("sec-1.10")
      }
    ],
    ask: words("Why does Madison compare abolishing liberty to abolishing air?"),
    scene: diagramScene(remedies),
    pinned: true
  },
  {
    skillId: s("democracy-republic"),
    title: "A pure democracy and a republic",
    says: [
      {
        text: "A pure democracy, “a society consisting of a small number of citizens, who assemble and administer the government in person”, “can admit of no cure for the mischiefs of faction.”",
        cite: ten("sec-1.13")
      },
      {
        text: "A republic is “a government in which the scheme of representation takes place”.",
        cite: ten("sec-1.14")
      },
      {
        text: "The first difference is “the delegation of the government, in the latter, to a small number of citizens elected by the rest”.",
        cite: ten("sec-1.15")
      }
    ],
    ask: words("What in a pure democracy lets a majority act on a common passion at once?"),
    scene: {
      _tag: "ArgumentMap",
      label: "Why a republic promises the cure",
      layout: "converging",
      premises: [
        part("delegation", "Government delegated to a small number of citizens elected by the rest"),
        part("extent", "A greater number of citizens and a greater sphere of country")
      ],
      conclusion: agreed("cure", "A republic promises the cure a pure democracy cannot")
    }
  },
  {
    skillId: s("extended-sphere"),
    title: "Extend the sphere",
    says: [
      {
        text: "“The smaller the society, the fewer probably will be the distinct parties and interests composing it”.",
        cite: ten("sec-1.20")
      },
      {
        text: "“Extend the sphere, and you take in a greater variety of parties and interests”.",
        cite: ten("sec-1.20")
      },
      {
        text: "Then it is “less probable that a majority of the whole will have a common motive to invade the rights of other citizens”.",
        cite: ten("sec-1.20")
      }
    ],
    ask: words("Could a large republic still fall to a majority faction? What would have to happen?"),
    scene: diagramScene(sphere),
    pinned: true
  },
  {
    skillId: s("separation"),
    title: "Ambition must counteract ambition",
    says: [
      {
        text: "To keep the powers separate, “each department should have a will of its own”.",
        cite: fiftyOne("sec-1.2")
      },
      {
        text: "The means are personal motives: “Ambition must be made to counteract ambition.”",
        cite: fiftyOne("sec-1.4")
      },
      {
        text: "Madison admits why: “If men were angels, no government would be necessary.”",
        cite: fiftyOne("sec-1.4")
      },
      {
        text: "Dependence on the people comes first, “but experience has taught mankind the necessity of auxiliary precautions.”",
        cite: fiftyOne("sec-1.4")
      }
    ],
    ask: words("Why isn't dependence on the people enough to keep a government in check?"),
    scene: {
      _tag: "ArgumentMap",
      label: "Why each department needs the means to resist",
      layout: "chain",
      premises: [
        part("angels", "Men are not angels, and government is administered by men over men"),
        part("both", "Government must control the governed, and then control itself"),
        part("motives", "Each department gets the means and the motives to resist the others")
      ],
      conclusion: agreed("counteract", "Ambition is made to counteract ambition")
    },
    pinned: true
  },
  {
    skillId: s("legislature"),
    title: "Dividing the strongest branch",
    says: [
      {
        text: "The departments cannot be equal: “In republican government, the legislative authority necessarily predominates.”",
        cite: fiftyOne("sec-1.6")
      },
      { text: "The remedy “is to divide the legislature into different branches”.", cite: fiftyOne("sec-1.6") }
    ],
    ask: words("Why does Madison hesitate to give the executive an absolute negative on the legislature?"),
    scene: {
      _tag: "ArgumentMap",
      label: "Weighting the departments",
      layout: "converging",
      premises: [
        part("predominates", "The legislative authority necessarily predominates"),
        part("weak", "The executive is weaker, and an absolute negative might be abused")
      ],
      conclusion: agreed("divide", "Divide the legislature, and fortify the executive with care")
    }
  },
  {
    skillId: s("double-security"),
    title: "The double security",
    says: [
      {
        text: "“In the compound republic of America, the power surrendered by the people is first divided between two distinct governments”.",
        cite: fiftyOne("sec-1.9")
      },
      { text: "“Hence a double security arises to the rights of the people.”", cite: fiftyOne("sec-1.9") },
      {
        text: "No. 51 then returns to No. 10, taking in “so many separate descriptions of citizens as will render an unjust combination of a majority of the whole very improbable”.",
        cite: fiftyOne("sec-1.10")
      },
      { text: "“Justice is the end of government.”", cite: fiftyOne("sec-1.10") }
    ],
    ask: words("Where does the argument of No. 10 come back in the last paragraphs of No. 51?"),
    scene: diagramScene(compound)
  }
]

import { simple } from "./types.ts"

/** No. 10, paragraphs 3 to 10: the two cures for faction, and the two ways of removing its causes, each refused. */
export const remedies = simple({
  label: "Curing the mischiefs of faction",
  direction: "down",
  nodes: [
    { id: "mischiefs", text: "The mischiefs of faction", madeBy: "source" },
    { id: "causes", text: "Remove its causes", madeBy: "source" },
    { id: "liberty", text: "Destroy the liberty essential to its existence", madeBy: "source" },
    { id: "same", text: "Give every citizen the same opinions, passions and interests", madeBy: "source" },
    { id: "effects", text: "Control its effects", madeBy: "source" }
  ],
  edges: [
    { from: "mischiefs", to: "causes" },
    { from: "mischiefs", to: "effects" },
    { from: "causes", to: "liberty" },
    { from: "causes", to: "same" }
  ],
  signals: {
    liberty: { state: "conflict" },
    same: { state: "conflict" },
    effects: { state: "agree" },
    "mischiefs>effects": { link: "link1" }
  }
})

/** No. 10, paragraph 20: why a larger sphere makes an oppressive majority less likely. */
export const sphere = simple({
  label: "Extend the sphere",
  direction: "down",
  nodes: [
    { id: "extend", text: "More citizens and a greater extent of territory", madeBy: "source" },
    { id: "variety", text: "A greater variety of parties and interests", madeBy: "source" },
    { id: "motive", text: "Less probable that a majority shares a motive to invade others' rights", madeBy: "source" },
    {
      id: "unison",
      text: "Harder for those who share it to discover their strength and act in unison",
      madeBy: "source"
    },
    { id: "controlled", text: "The effects of faction are controlled", madeBy: "source" }
  ],
  edges: [
    { from: "extend", to: "variety" },
    { from: "variety", to: "motive" },
    { from: "variety", to: "unison" },
    { from: "motive", to: "controlled" },
    { from: "unison", to: "controlled" }
  ],
  signals: { variety: { link: "link1" }, controlled: { state: "agree" } }
})

/** No. 51, paragraph 9: the power the people surrender, divided twice over. */
export const compound = simple({
  label: "The double security of the compound republic",
  direction: "down",
  nodes: [
    { id: "people", text: "The power surrendered by the people", madeBy: "source" },
    { id: "federal", text: "The general government", madeBy: "source" },
    { id: "states", text: "The state governments", madeBy: "source" },
    { id: "federal-depts", text: "Its distinct and separate departments", madeBy: "source" },
    { id: "state-depts", text: "Their distinct and separate departments", madeBy: "source" },
    { id: "security", text: "Each government controls the other, and each is controlled by itself", madeBy: "source" }
  ],
  edges: [
    { from: "people", to: "federal", words: "divided between" },
    { from: "people", to: "states", words: "divided between" },
    { from: "federal", to: "federal-depts", words: "subdivided among" },
    { from: "states", to: "state-depts", words: "subdivided among" },
    { from: "federal-depts", to: "security" },
    { from: "state-depts", to: "security" }
  ],
  signals: { federal: { link: "link1" }, states: { link: "link1" }, security: { state: "agree" } }
})

/** The two papers as one argument: No. 10's remedy for faction, and No. 51's structure that holds it. */
export const twoPapers = {
  _tag: "Mermaid" as const,
  text: [
    "flowchart LR",
    '  F["Faction sown in the nature of man"] --> E["Control its effects, not its causes"]',
    '  E --> R["A republic: representation"]',
    '  R --> S["A large republic: extend the sphere"]',
    '  N["Men are not angels"] --> A["Ambition must counteract ambition"]',
    '  A --> D["Separate departments, divided legislature"]',
    '  S --> C["Compound republic: a double security"]',
    "  D --> C"
  ].join("\n")
}

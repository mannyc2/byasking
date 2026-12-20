import { SkillId } from "@tutor/domain"
import { simple, type StarterDiagram } from "./types.ts"

const LINE = "From the divided line (509d to 511e), which 517b says this allegory is to be appended to."

/** 514a to 515a: the den as Socrates lays it out, from the prisoners at the bottom to the mouth open to the light. */
export const theDen = simple({
  label: "The den",
  direction: "up",
  nodes: [
    { id: "prisoners", text: "Prisoners chained from childhood, seeing only before them", madeBy: "source" },
    { id: "shadows", text: "Shadows on the wall of the cave", madeBy: "source" },
    { id: "wall", text: "A low wall, and men carrying vessels, statues and figures along it", madeBy: "source" },
    { id: "fire", text: "A fire blazing above and behind them", madeBy: "source" },
    { id: "mouth", text: "The mouth of the den, open towards the light", madeBy: "source" }
  ],
  edges: [
    { from: "prisoners", to: "shadows", words: "can see only" },
    { from: "wall", to: "shadows", words: "cast by the fire" },
    { from: "fire", to: "wall", words: "lights" },
    { from: "fire", to: "mouth", words: "behind it, the way up" }
  ],
  signals: { shadows: { state: "attention" }, mouth: { link: "link1" } }
})

/** 515c to 516c: the freed prisoner's ascent, each stage before the next, up to the sun. */
export const ascent = simple({
  label: "The ascent out of the den",
  direction: "up",
  nodes: [
    { id: "turned", text: "Released, turned towards the fire: pain, and the shadows seem truer", madeBy: "source" },
    { id: "dragged", text: "Dragged up the steep and rugged ascent, dazzled", madeBy: "source" },
    { id: "reflections", text: "First shadows, then reflections in the water", madeBy: "source" },
    { id: "objects", text: "Then the objects themselves", madeBy: "source" },
    { id: "night", text: "The moon, the stars and the spangled heaven by night", madeBy: "source" },
    { id: "sun", text: "Last of all the sun, as he is, in his own place", madeBy: "source" },
    { id: "reason", text: "Then he reasons that the sun is the cause of all he saw", madeBy: "source" }
  ],
  edges: [
    { from: "turned", to: "dragged" },
    { from: "dragged", to: "reflections", words: "grows accustomed" },
    { from: "reflections", to: "objects" },
    { from: "objects", to: "night" },
    { from: "night", to: "sun" },
    { from: "sun", to: "reason" }
  ],
  signals: { turned: { state: "conflict" }, dragged: { state: "attention" }, sun: { state: "agree" } }
})

/** 517b: the prison-house as the world of sight, and the journey up as the soul's ascent, set on the divided line. */
export const dividedLine = simple({
  label: "The cave on the divided line",
  direction: "up",
  nodes: [
    { id: "images", text: "Images: the shadows on the wall", madeBy: "tutor", why: LINE },
    { id: "visible", text: "Visible things: the objects carried before the fire", madeBy: "tutor", why: LINE },
    { id: "sight", text: "The prison-house is the world of sight; its fire is the sun", madeBy: "source" },
    { id: "reasoning", text: "Reasoning: the reflections and things of the upper world", madeBy: "tutor", why: LINE },
    { id: "forms", text: "Understanding: the things themselves, by the light of the good", madeBy: "tutor", why: LINE },
    { id: "good", text: "The idea of good, seen last of all and only with an effort", madeBy: "source" }
  ],
  edges: [
    { from: "images", to: "visible" },
    { from: "visible", to: "sight", words: "together make" },
    { from: "sight", to: "reasoning", words: "the ascent of the soul" },
    { from: "reasoning", to: "forms" },
    { from: "forms", to: "good" }
  ],
  signals: { sight: { link: "link1" }, good: { state: "agree" }, "sight>reasoning": { link: "link2" } }
})

/** The whole allegory as one round trip: up from the den to the good, and back down to rule. */
export const roundTrip: StarterDiagram = {
  id: "round-trip",
  skillId: SkillId.make("descent"),
  title: "Up to the good, and back down to the den",
  source: {
    _tag: "Mermaid",
    text: [
      "flowchart LR",
      '  D["The den: shadows taken for truth"] -->|released and turned| F["The fire and the objects"]',
      '  F -->|dragged up the ascent| U["The upper world"]',
      '  U -->|last of all| S["The sun: the idea of good"]',
      "  S -->|compelled to descend| D"
    ].join("\n")
  }
}

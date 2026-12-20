import { simple } from "./types.ts"

/** 1094a9 to 1094b4: each art falls under a higher one, and all of them under politics. */
export const masterArts = simple({
  label: "Which arts fall under which",
  direction: "up",
  nodes: [
    { id: "bridle", text: "Bridle-making and the arts of horse equipment", madeBy: "source" },
    { id: "riding", text: "The art of riding", madeBy: "source" },
    { id: "strategy", text: "Strategy, whose end is victory", madeBy: "source" },
    { id: "medicine", text: "Medicine, whose end is health", madeBy: "source" },
    { id: "economics", text: "Economics, whose end is wealth", madeBy: "source" },
    { id: "politics", text: "Politics, which uses the rest of the sciences", madeBy: "source" },
    { id: "good", text: "The good for man", madeBy: "source" }
  ],
  edges: [
    { from: "bridle", to: "riding", words: "falls under" },
    { from: "riding", to: "strategy", words: "falls under" },
    { from: "strategy", to: "politics", words: "falls under" },
    { from: "economics", to: "politics", words: "falls under" },
    { from: "medicine", to: "politics", words: "ordained by" },
    { from: "politics", to: "good", words: "its end includes the others" }
  ],
  signals: { politics: { link: "link1" }, good: { state: "agree" } }
})

/** 1097b33 to 1098a3: the kinds of life, struck off until one is left that is peculiar to man. */
export const kindsOfLife = simple({
  label: "Looking for what is peculiar to man",
  direction: "down",
  nodes: [
    { id: "nutrition", text: "The life of nutrition and growth", madeBy: "source" },
    { id: "plants", text: "Common even to plants", madeBy: "source" },
    { id: "perception", text: "A life of perception", madeBy: "source" },
    { id: "animals", text: "Common to the horse, the ox and every animal", madeBy: "source" },
    { id: "rational", text: "An active life of the element that has a rational principle", madeBy: "source" },
    { id: "function", text: "The function of man", madeBy: "source" }
  ],
  edges: [
    { from: "plants", to: "nutrition", against: true, words: "so excluded" },
    { from: "animals", to: "perception", against: true, words: "so excluded" },
    { from: "nutrition", to: "perception", words: "next" },
    { from: "perception", to: "rational", words: "there remains" },
    { from: "rational", to: "function" }
  ],
  signals: { nutrition: { state: "conflict" }, perception: { state: "conflict" }, rational: { state: "agree" } }
})

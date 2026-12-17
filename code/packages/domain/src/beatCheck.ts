import { Result } from "effect"
import type { Answer, Ask, Beat, BeatInput, Cue, Item } from "./beat.ts"
import { normalize } from "./text.ts"

/**
 * The show_beat check, the same whoever wrote the beat. Each problem names its field and how to fix it, so an
 * agent can correct the beat in one go. Text is normalized as the store keeps it.
 */

const LIMITS = { captions: 6, caption: 300, nodes: 12, text: 120, why: 280, prompt: 200, options: 6 } as const
export const ANSWER_MAX = 500

/** Words as the stage counts them for cues: runs of non-space. */
export const wordsOf = (caption: string): ReadonlyArray<string> => caption.split(/\s+/).filter((w) => w.length > 0)

const citation = /\[\[[^\]]*\]\]/

interface Checker {
  readonly problems: Array<string>
  text(field: string, value: string, max: number): string
}

const checker = (): Checker => {
  const problems: Array<string> = []
  return {
    problems,
    text(field, value, max) {
      const r = normalize(value, { field, max })
      if (Result.isFailure(r)) {
        const p = r.failure
        problems.push(
          p._tag === "TooLong"
            ? `${field} is longer than ${p.max} characters; shorten it`
            : `${field} contains ${p.what === "url" ? "a link" : p.what === "image" ? "an image" : "markup"}; write plain text`
        )
        return value
      }
      if (r.success.text.length === 0) problems.push(`${field} is empty; write it out`)
      return r.success.text
    }
  }
}

const checkItem = (c: Checker, field: string, item: Item): Item => {
  const text = c.text(`${field}.text`, item.text, LIMITS.text)
  const why = c.text(`${field}.why`, item.why, LIMITS.why)
  let guess = item.guess
  if (guess !== undefined) {
    const stated = c.text(`${field}.guess.stated`, guess.stated, LIMITS.text)
    if (guess.alternatives.length < 1 || guess.alternatives.length > 4) {
      c.problems.push(`${field}.guess needs one to four alternatives; list what else the learner may have meant`)
    }
    const alternatives = guess.alternatives.map((a, i) => c.text(`${field}.guess.alternatives[${i}]`, a, LIMITS.text))
    guess = { stated, alternatives }
  }
  return {
    id: item.id,
    text,
    why,
    ...(item.signal !== undefined ? { signal: item.signal } : {}),
    ...(guess !== undefined ? { guess } : {}),
    ...(item.step !== undefined && item.step > 0 ? { step: item.step } : {})
  }
}

const unique = (c: Checker, field: string, ids: ReadonlyArray<string>) => {
  const seen = new Set<string>()
  for (const id of ids) {
    if (seen.has(id)) c.problems.push(`${field} uses the id "${id}" twice; give each one its own id`)
    seen.add(id)
  }
}

/** Checks a beat against its rules and the course's skills. Returns the stored form, or every problem found. */
export const checkBeat = (
  input: BeatInput,
  skills: ReadonlySet<string>
): Result.Result<Beat, ReadonlyArray<string>> => {
  const c = checker()

  if (!skills.has(input.skillId)) {
    c.problems.push(`skillId "${input.skillId}" isn't in this course; use a skill id from get_course`)
  }

  if (input.captions.length < 1 || input.captions.length > LIMITS.captions) {
    c.problems.push(`captions needs one to ${LIMITS.captions} captions; split or merge them`)
  }
  const captions = input.captions.map((caption, i) => {
    if (citation.test(caption)) {
      c.problems.push(
        `captions[${i}] has a citation in [[ ]], which can't be checked until the course has sources; quote the words instead`
      )
    }
    return c.text(`captions[${i}]`, caption, LIMITS.caption)
  })

  const scene = input.scene
  if (scene.nodes.length < 1 || scene.nodes.length > LIMITS.nodes) {
    c.problems.push(`scene.nodes needs one to ${LIMITS.nodes} nodes; keep the picture small`)
  }
  unique(c, "scene.nodes", scene.nodes.map((n) => n.id))
  const nodes = scene.nodes.map((n, i) => checkItem(c, `scene.nodes[${i}]`, n))
  const ids = new Set(nodes.map((n) => n.id))
  if (scene.joins.length > 1) {
    c.problems.push("scene.joins has more than one join, and this stage draws one for now; keep the main inference")
  }
  scene.joins.forEach((j, i) => {
    if (j.from.length < 1) c.problems.push(`scene.joins[${i}].from is empty; list the premises it joins`)
    for (const id of [...j.from, j.to]) {
      if (!ids.has(id)) c.problems.push(`scene.joins[${i}] names "${id}", which isn't a node; use a node id`)
    }
    if (j.from.includes(j.to)) c.problems.push(`scene.joins[${i}] joins "${j.to}" to itself; pick another conclusion`)
    unique(c, `scene.joins[${i}].from`, j.from)
  })

  const lastStep = Math.max(0, ...nodes.map((n) => n.step ?? 0))
  const cues: Array<Cue> = []
  input.cues.forEach((cue, i) => {
    const words = captions[cue.caption] === undefined ? undefined : wordsOf(captions[cue.caption]!)
    if (words === undefined) c.problems.push(`cues[${i}].caption is ${cue.caption}, and there's no such caption; count from 0`)
    else if (cue.word < 0 || cue.word >= words.length) {
      c.problems.push(`cues[${i}].word is ${cue.word}, and caption ${cue.caption} has ${words.length} words; count from 0`)
    }
    if (cue.step < 1 || cue.step > lastStep) {
      c.problems.push(`cues[${i}].step is ${cue.step}; use a step from 1 to ${lastStep}, the steps the nodes show at`)
    }
    cues.push(cue)
  })
  for (let i = 1; i < cues.length; i++) {
    const a = cues[i - 1]!, b = cues[i]!
    if (b.caption < a.caption || (b.caption === a.caption && b.word < a.word) || b.step < a.step) {
      c.problems.push(`cues[${i}] comes before cues[${i - 1}]; list cues in reading order with rising steps`)
    }
  }

  const prompt = c.text("ask.prompt", input.ask.prompt, LIMITS.prompt)
  let ask: Ask
  switch (input.ask._tag) {
    case "text":
      ask = { _tag: "text", prompt }
      break
    case "stage":
      ask = { _tag: "stage", prompt, pick: "node" }
      break
    case "choice": {
      const options = input.ask.options
      if (options.length < 2 || options.length > LIMITS.options) {
        c.problems.push(`ask.options needs two to ${LIMITS.options} options`)
      }
      unique(c, "ask.options", options.map((o) => o.id))
      ask = { _tag: "choice", prompt, options: options.map((o, i) => checkItem(c, `ask.options[${i}]`, o)) }
      break
    }
  }

  if (c.problems.length > 0) return Result.fail(c.problems)
  return Result.succeed({
    skillId: input.skillId,
    captions,
    scene: { _tag: "Diagram", nodes, joins: scene.joins },
    cues,
    ask,
    madeBy: "agent"
  })
}

/** Checks an answer against the beat it answers. Returns the stored form, or why it can't be taken. */
export const checkAnswer = (beat: Beat, answer: Answer): Result.Result<Answer, string> => {
  const raw = answer.text === null ? "" : answer.text
  const r = normalize(raw, { field: "answer", max: ANSWER_MAX })
  if (Result.isFailure(r)) {
    return Result.fail(
      r.failure._tag === "TooLong" ? `The answer is longer than ${ANSWER_MAX} characters` : "The answer can only be plain text"
    )
  }
  const text = r.success.text.length === 0 ? null : r.success.text
  const picked = [...new Set(answer.picked)]
  const ask = beat.ask
  switch (ask._tag) {
    case "text":
      if (text === null) return Result.fail("Type an answer first")
      if (picked.length > 0) return Result.fail("This question takes typed words, not a pick")
      break
    case "choice":
      if (picked.length !== 1 || !ask.options.some((o) => o.id === picked[0])) return Result.fail("Pick one of the options")
      break
    case "stage": {
      const ids = new Set(beat.scene.nodes.map((n) => n.id))
      if (picked.length === 0 && text === null) return Result.fail("Press a part of the picture, or type your answer")
      if (picked.length > 3 || picked.some((id) => !ids.has(id))) return Result.fail("Press up to three parts of the picture")
      break
    }
  }
  return Result.succeed({ text, picked })
}

/** The words of the items an answer picked, so whoever reads it doesn't need the beat. */
export const pickedText = (beat: Beat, picked: ReadonlyArray<string>): ReadonlyArray<string> => {
  const items = beat.ask._tag === "choice" ? beat.ask.options : beat.scene.nodes
  return picked.flatMap((id) => items.filter((i) => i.id === id).map((i) => i.text))
}

/** The stage's step once `revealed` words of caption `caption` are out: the last cue reached. */
export const stepAt = (cues: ReadonlyArray<Cue>, caption: number, revealed: number): number => {
  let step = 0
  for (const cue of cues) {
    if (cue.caption < caption || (cue.caption === caption && cue.word < revealed)) step = Math.max(step, cue.step)
  }
  return step
}

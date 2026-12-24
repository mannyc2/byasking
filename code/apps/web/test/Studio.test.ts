import { describe, expect, it } from "@effect/vitest"
import { CourseId, SkillId } from "@tutor/domain"
import { DateTime, Effect, Layer } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { HtmlLocator, HtmlPlay, TestFiles } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { afterEach, vi } from "vitest"
import { splitMarked } from "@tutor/core/corpus/markings"
import { StudioPage } from "../src/pages/Studio.ts"
import { askProblem, earlierOf } from "../src/studio/assistant.web.ts"
import { shareAction, skillChanges, summaryOf } from "../src/studio/share.logic.ts"
import { MOST_FILE_BYTES } from "../src/studio/texts.logic.ts"
import { separatorsIn } from "./support/records.ts"

// Every call goes through, and is counted.
vi.mock(import("@tutor/core/corpus/markings"), { spy: true })

const at = "2026-12-01T09:00:00.000Z"
const later = "2026-12-10T09:00:00.000Z"

const skill = (skillId: string, name: string, prerequisites: ReadonlyArray<string> = []) => ({
  skillId,
  name,
  prerequisites,
  level: 0,
  dueAt: null,
  misconceptions: []
})

const course = {
  courseId: "meno",
  title: "Plato's Meno",
  version: 2,
  skills: [skill("virtue", "What virtue is"), skill("recollection", "Recollection", ["virtue"])],
  nextSkill: null,
  activeAgent: null
}

const source = (title: string, createdAt: string) => ({
  sourceId: title.toLowerCase(),
  title,
  edition: "Jowett, 1871",
  translator: "Benjamin Jowett",
  licence: "Public domain",
  referenceScheme: "stephanus",
  includesOriginal: false,
  status: "ready",
  createdAt
})

const details = {
  course: {
    courseId: "meno",
    title: "Plato's Meno",
    description: "Whether virtue can be taught.",
    visibility: "link",
    version: 1,
    skills: [{ id: "virtue", name: "Virtue", prerequisites: [] }],
    publishedAt: at,
    mine: true
  },
  sources: [],
  versions: [{ version: 1, title: "Plato's Meno", summary: "First version.", publishedAt: at }]
}

const learners = (mine: boolean) => ({ visibility: "link", mine, shownAs: null, learners: [] })

type Answer = (body: unknown) => Response

/** The API as the studio sees it, with every request's body kept to look at. Unknown routes answer 404. */
const server = (more: Record<string, Answer> = {}, mine = true) => {
  vi.stubGlobal("location", new URL("https://tutor.test/"))
  const routes: Record<string, Answer> = {
    "GET /api/courses/meno": () => Response.json(course),
    "GET /api/courses/meno/learners": () => Response.json(learners(mine)),
    "GET /api/courses/meno/sources": () => Response.json({ sources: [source("Republic", at)] }),
    ...more
  }
  const sent: Array<{ readonly path: string; readonly method: string; readonly body: unknown }> = []
  const layer = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) =>
      Effect.sync(() => {
        const body = request.body._tag === "Uint8Array" ? JSON.parse(new TextDecoder().decode(request.body.body)) : null
        sent.push({ path: url.pathname, method: request.method, body })
        const route = routes[`${request.method} ${url.pathname}`]
        return HttpClientResponse.fromWeb(
          request,
          route?.(body) ?? Response.json({ _tag: "NotFound" }, { status: 404 })
        )
      })
    )
  )
  const page = Layer.mergeAll(layer, TestFiles.layer, DateTime.layerCurrentZoneNamed("Europe/Athens")).pipe(
    Layer.provideMerge(TestHost.layer())
  )
  const to = (path: string) =>
    sent.filter((request) => request.method === "POST" && request.path === path).map(({ body }) => body)
  return { page, sent, to }
}

/** The map as the server has it after a change, one version on each time. */
const saving = (...skills: ReadonlyArray<ReturnType<typeof skill>>): Answer => {
  let version = course.version
  return () =>
    Response.json({
      courseId: "meno",
      version: ++version,
      skills: [...course.skills, ...skills].map(({ name, prerequisites, skillId }) => ({
        id: skillId,
        name,
        prerequisites
      }))
    })
}

const button = (name: string | RegExp) => HtmlLocator.role("button", { name })
const dialog = HtmlLocator.role("dialog")
const inDialog = (locator: Locator.Locator) => Locator.inside(dialog, locator)
const openStudio = HtmlPlay.make(StudioPage, {
  courseId: CourseId.make("meno"),
  now: DateTime.makeZonedUnsafe(later, { timeZone: "Europe/Athens" }),
  narrow: false
})
const EDIT = "/api/courses/meno/skills"

describe("changing the skill map by hand", () => {
  afterEach(() => void vi.unstubAllGlobals())

  it.effect("adds a skill from its button, saved as the dialog closes and drawn at once", () => {
    const api = server({ [`POST ${EDIT}`]: saving(skill("teachers", "Teachers of virtue", ["recollection"])) })
    return Effect.gen(function* () {
      const play = yield* openStudio
      yield* play.click(button("Add skill"))
      yield* play.type(HtmlLocator.label("Name"), "Teachers of virtue")
      yield* play.click(HtmlLocator.role("checkbox", { name: "Recollection" }))
      yield* play.click(inDialog(button("Add skill")))
      expect(api.to(EDIT)).toMatchObject([
        {
          expectedVersion: 2,
          edit: { _tag: "AddSkill", skillId: "teachers-of-virtue", prerequisites: ["recollection"], after: null }
        }
      ])
      yield* play.expect(dialog).toBeAbsent()
      yield* play.expect(button("Edit Teachers of virtue")).toExist()
      expect(separatorsIn(play.root.text())).toEqual([])
    }).pipe(Effect.provide(api.page))
  })

  it.effect("opens a skill to rename it, and keeps the dialog open when the map changed somewhere else", () => {
    const api = server({
      [`POST ${EDIT}`]: () =>
        Response.json({ _tag: "VersionConflict", expectedVersion: 2, actualVersion: 5 }, { status: 409 })
    })
    return Effect.gen(function* () {
      const play = yield* openStudio
      yield* play.click(button("Edit Recollection"))
      yield* play.expect(HtmlLocator.label("Name")).toHaveValue("Recollection")
      // What virtue is comes before it, so that's all it can build on.
      yield* play.expect(HtmlLocator.role("checkbox", { name: "What virtue is" })).toExist()
      yield* play.type(HtmlLocator.label("Name"), "Learning as recollection")
      yield* play.click(button("Save"))
      yield* play.expect(Locator.text("This map was changed somewhere else", { exact: false })).toExist()
      yield* play.expect(HtmlLocator.label("Name")).toHaveValue("Learning as recollection")
    }).pipe(Effect.provide(api.page))
  })

  it.effect("splits a skill from its dialog, and refuses two parts with one name before sending", () => {
    const api = server({ [`POST ${EDIT}`]: saving() })
    return Effect.gen(function* () {
      const play = yield* openStudio
      yield* play.click(button("Edit Recollection"))
      yield* play.click(button("Split in two"))
      yield* play.type(HtmlLocator.label("First part"), "The slave boy")
      yield* play.type(HtmlLocator.label("Second part"), "The slave boy")
      yield* play.click(button("Split"))
      yield* play.expect(Locator.text("Give the two parts different names.")).toExist()
      expect(api.to(EDIT)).toEqual([])
      yield* play.type(HtmlLocator.label("Second part"), "True opinion")
      yield* play.click(button("Split"))
      // The parts, then the second narrowed to need the first: each against the version before it made.
      expect(api.to(EDIT)).toMatchObject([
        { expectedVersion: 2, edit: { _tag: "SplitSkill" } },
        { expectedVersion: 3, edit: { _tag: "UpdatePrerequisites", skillId: "true-opinion" } }
      ])
    }).pipe(Effect.provide(api.page))
  })
})

describe("asking for a change to the map", () => {
  afterEach(() => void vi.unstubAllGlobals())
  const PROPOSE = "/api/courses/meno/map/propose"
  const added = { _tag: "AddSkill", skillId: "proof", name: "Proof", prerequisites: ["recollection"], after: null }
  const proposal = () => Response.json({ say: "It ends too soon.", version: 2, changes: [added] })
  const box = HtmlLocator.role("textbox", { name: "What to change" })

  it.effect("draws what's proposed, saves nothing until it's applied, and then sends it", () => {
    const api = server({
      [`POST ${PROPOSE}`]: proposal,
      [`POST ${EDIT}`]: saving(skill("proof", "Proof", ["recollection"]))
    })
    return Effect.gen(function* () {
      const play = yield* openStudio
      yield* play.type(box, "What comes last?")
      yield* play.click(button("Send"))
      expect(api.to(PROPOSE)).toEqual([{ message: "What comes last?", earlier: [] }])
      yield* play.expect(Locator.text("It ends too soon.")).toExist()
      yield* play.expect(Locator.text("Add Proof, building on Recollection")).toExist()
      yield* play.expect(Locator.text("Proof", { exact: true })).toExist()
      yield* play.expect(Locator.text("Dashed skills are new or changed.", { exact: false })).toExist()
      // Nothing on the map can be pressed while it shows what isn't saved.
      yield* play.expect(button("Edit Recollection")).toBeAbsent()
      yield* play.expect(button("Add skill")).toBeAbsent()
      expect(api.to(EDIT)).toEqual([])

      yield* play.click(button("Apply"))
      expect(api.to(EDIT)).toMatchObject([{ expectedVersion: 2, edit: added }])
      yield* play.expect(Locator.text("Applied")).toExist()
      yield* play.expect(button("Edit Proof")).toExist()
      expect(separatorsIn(play.root.text())).toEqual([])
    }).pipe(Effect.provide(api.page))
  })

  it.effect("takes a proposal off the map when it's discarded, and tells the model so next time", () => {
    const api = server({ [`POST ${PROPOSE}`]: proposal })
    return Effect.gen(function* () {
      const play = yield* openStudio
      yield* play.click(button("What is missing from this map?"))
      yield* play.click(button("Discard"))
      yield* play.expect(Locator.text("Proof", { exact: true })).toBeAbsent()
      yield* play.expect(button("Edit Recollection")).toExist()
      yield* play.type(box, "Something else")
      yield* play.click(button("Send"))
      expect(api.to(PROPOSE)[1]).toEqual({
        message: "Something else",
        earlier: [
          { by: "author", text: "What is missing from this map?" },
          { by: "assistant", text: "It ends too soon.\nNot applied: Add Proof, building on Recollection." }
        ]
      })
      expect(api.to(EDIT)).toEqual([])
    }).pipe(Effect.provide(api.page))
  })

  it.effect("says when it needs a plan or a key, with the way there, and gives the words back", () => {
    const api = server({
      [`POST ${PROPOSE}`]: () => Response.json({ _tag: "NotEntitled", use: "turn" }, { status: 402 })
    })
    return Effect.gen(function* () {
      const play = yield* openStudio
      yield* play.type(box, "What comes last?")
      yield* play.click(button("Send"))
      yield* play.expect(Locator.text("The assistant needs a paid plan or your own Anthropic key.")).toExist()
      yield* play
        .expect(HtmlLocator.role("link", { name: "Open Settings" }))
        .toHaveAttributes({ href: "/settings?tab=connections" })
      yield* play.expect(box).toHaveValue("What comes last?")
    }).pipe(Effect.provide(api.page))
  })

  it("keeps each earlier message within what the server takes, and tells a lost line from no answer", () => {
    const long = { by: "assistant" as const, text: "a".repeat(3_000), changes: ["Add B"], fate: "applied" as const }
    const talk = earlierOf(Array.from({ length: 20 }, () => long))
    expect(talk).toHaveLength(12)
    expect(talk[0]?.text).toHaveLength(2_000)
    expect(askProblem(0, null).words).toBe("The assistant couldn't be reached. Try again.")
    expect(askProblem(503, "ModelUnavailable")).toEqual({
      words: "The assistant gave no answer. Try again.",
      settings: false
    })
  })
})

describe("adding a text", () => {
  afterEach(() => void vi.unstubAllGlobals())
  const DESCRIBE = "/api/courses/meno/sources/describe"
  const ADD = "/api/courses/meno/sources"
  const meno = "[80a] Can virtue be taught?\n\n[80b] Or is it got by practice?"
  const read = { title: "Meno", author: "Plato", translator: "Benjamin Jowett", edition: "", licence: "Public domain" }
  const box = HtmlLocator.label("Paste the text, or drop a file here")

  it.effect("works out what a pasted text is and how it's cited, and adds it with nothing typed", () => {
    const api = server({
      [`POST ${DESCRIBE}`]: () => Response.json(read),
      [`POST ${ADD}`]: () => Response.json({ source: source("Meno", later), reused: false })
    })
    return Effect.gen(function* () {
      const play = yield* openStudio
      yield* play
        .expect(HtmlLocator.role("link", { name: "Republic" }))
        .toHaveAttributes({ href: "/reader/meno/republic" })
      yield* play.click(button("Add text"))
      yield* play.click(button("Next"))
      yield* play.expect(Locator.text("Paste a text first.")).toExist()
      yield* play.type(box, meno)
      yield* play.click(button("Next"))
      expect(api.to(DESCRIBE)).toEqual([{ opening: meno }])
      yield* play.expect(inDialog(Locator.text("Translated by Benjamin Jowett"))).toExist()
      yield* play.expect(Locator.text("2 passages, cited by Stephanus page")).toExist()
      yield* play.expect(HtmlLocator.role("radio", { name: "I wrote it" })).toBeAbsent()
      yield* play.click(inDialog(button("Add text")))
      expect(api.to(ADD)).toEqual([
        {
          title: "Meno",
          translator: "Benjamin Jowett",
          licence: "Public domain",
          referenceScheme: "stephanus",
          text: meno
        }
      ])
      yield* play.expect(dialog).toBeAbsent()
      expect(separatorsIn(play.root.text())).toEqual([])
    }).pipe(Effect.provide(api.page))
  })

  it.effect(
    "asks only for what the text doesn't say when nothing could read it, and lets every detail be changed",
    () => {
      const api = server({
        [`POST ${DESCRIBE}`]: () => Response.json({ _tag: "ModelUnavailable" }, { status: 503 }),
        [`POST ${ADD}`]: () => Response.json({ source: source("Meno", later), reused: false })
      })
      return Effect.gen(function* () {
        const play = yield* openStudio
        yield* play.click(button("Add text"))
        yield* play.drop(box, { files: [new File([meno], "Meno.txt", { type: "text/plain" })] })
        // The file names it, so only its licence is missing.
        yield* play.expect(inDialog(Locator.text("Meno", { exact: true }))).toExist()
        yield* play.expect(HtmlLocator.label("What is it called?")).toBeAbsent()
        yield* play.click(inDialog(button("Add text")))
        yield* play.expect(Locator.text("Say why this course can use it.")).toExist()
        expect(api.to(ADD)).toEqual([])
        yield* play.click(HtmlLocator.role("radio", { name: "It's in the public domain" }))
        yield* play.click(button("Edit these details"))
        yield* play.expect(HtmlLocator.label("Licence")).toHaveValue("Public domain")
        yield* play.type(HtmlLocator.label("Title"), "Plato's Meno")
        yield* play.click(inDialog(button("Add text")))
        expect(api.to(ADD)).toMatchObject([{ title: "Plato's Meno", licence: "Public domain" }])
      }).pipe(Effect.provide(api.page))
    }
  )

  it.effect("splits a text again when how it's cited changes, and not for each letter of its title", () => {
    const api = server({ [`POST ${DESCRIBE}`]: () => Response.json(read) })
    return Effect.gen(function* () {
      const play = yield* openStudio
      yield* play.click(button("Add text"))
      yield* play.type(box, meno)
      yield* play.click(button("Next"))
      yield* play.click(button("Edit these details"))
      vi.mocked(splitMarked).mockClear()
      yield* play.type(HtmlLocator.label("Title"), "Plato's Meno")
      yield* play.expect(Locator.text("2 passages, cited by Stephanus page")).toExist()
      expect(splitMarked).not.toHaveBeenCalled()
      yield* play.change(HtmlLocator.label("Cited by"), "heading")
      yield* play.expect(Locator.text("2 passages, cited by section")).toExist()
      expect(splitMarked).toHaveBeenCalledTimes(1)
    }).pipe(Effect.provide(api.page))
  })

  it.effect("says why it won't take a file, and takes one from the picker", () => {
    const api = server({ [`POST ${DESCRIBE}`]: () => Response.json(read) })
    return Effect.gen(function* () {
      const play = yield* openStudio
      yield* play.click(button("Add text"))
      const big = new File([new Uint8Array(MOST_FILE_BYTES + 1)], "big.txt", { type: "text/plain" })
      yield* play.drop(box, { files: [big] })
      yield* play.expect(Locator.text('"big.txt" is larger than 2 MB', { exact: false })).toExist()
      yield* play.drop(box, { data: { "text/html": "<p>Can virtue be taught?</p>" } })
      yield* play.expect(Locator.text("That is a web page.", { exact: false })).toExist()
      yield* play.expect(box).toHaveValue("")
      yield* play.click(button("Choose a file"))
      yield* TestFiles.choose([new File([meno], "Meno.txt", { type: "" })])
      yield* TestHost.settle
      expect(api.to(DESCRIBE)).toEqual([{ opening: meno, fileName: "Meno.txt" }])
      yield* play.expect(Locator.text("2 passages, cited by Stephanus page")).toExist()
    }).pipe(Effect.provide(api.page))
  })

  it.effect("offers no texts and no sharing on a copy of someone else's course", () => {
    const api = server({}, false)
    return Effect.gen(function* () {
      const play = yield* openStudio
      yield* play.expect(button("Edit Recollection")).toExist()
      yield* play.expect(button("Share")).toBeAbsent()
      yield* play.expect(button("Add text")).toBeAbsent()
    }).pipe(Effect.provide(api.page))
  })
})

describe("sharing a course", () => {
  afterEach(() => void vi.unstubAllGlobals())
  const PUBLISH = "/api/catalogue/meno/publish"

  it.effect("says what's new, refuses everyone until the texts may be shared, sends it, and copies the link", () => {
    const copied: Array<string> = []
    const api = server({
      "GET /api/courses/meno/sources": () =>
        Response.json({ sources: [source("Republic", at), source("Meno", later)] }),
      "GET /api/catalogue/meno": () => Response.json(details),
      [`POST ${PUBLISH}`]: () =>
        Response.json({ ...details.course, visibility: "public", version: 2, publishedAt: later })
    })
    return Effect.gen(function* () {
      vi.stubGlobal("navigator", { clipboard: { writeText: async (text: string) => void copied.push(text) } })
      const play = yield* openStudio
      yield* play.click(button("Share"))
      yield* play.expect(Locator.text('Renames "Virtue" to "What virtue is".')).toExist()
      yield* play.expect(Locator.text('Adds "Recollection".')).toExist()
      yield* play.expect(Locator.text('Adds the text "Meno".')).toExist()
      yield* play.expect(Locator.text('Adds the text "Republic".')).toBeAbsent()
      yield* play.click(HtmlLocator.role("radio", { name: /^Everyone/ }))
      yield* play.click(inDialog(button("Share")))
      yield* play.expect(Locator.text("Tick the box first.", { exact: false })).toExist()
      expect(api.to(PUBLISH)).toEqual([])
      yield* play.click(HtmlLocator.role("checkbox", { name: /^I may share every text/ }))
      yield* play.click(inDialog(button("Share")))
      // The summary writes itself from what changed.
      expect(api.to(PUBLISH)).toEqual([
        {
          visibility: "public",
          rightsConfirmed: true,
          summary: 'Adds "Recollection". Renames "Virtue" to "What virtue is". Adds the text "Meno".'
        }
      ])
      yield* play.click(button("Copy link"))
      expect(copied).toEqual(["https://tutor.test/courses?start=meno"])
      yield* play.expect(button("Copied")).toExist()
      expect(separatorsIn(play.root.text())).toEqual([])
    }).pipe(Effect.provide(api.page))
  })

  it.effect("shares a course for the first time without a summary, since nothing changed for anyone", () => {
    const api = server({ [`POST ${PUBLISH}`]: () => Response.json(details.course) })
    return Effect.gen(function* () {
      const play = yield* openStudio
      yield* play.click(button("Share"))
      yield* play.click(HtmlLocator.role("radio", { name: /^Anyone with the link/ }))
      yield* play.click(inDialog(button("Share")))
      expect(api.to(PUBLISH)).toEqual([{ visibility: "link", rightsConfirmed: false }])
      yield* play.expect(button("Copy link")).toExist()
    }).pipe(Effect.provide(api.page))
  })

  it("lists renamed, added, removed and re-pointed skills", () => {
    const seed = (id: string, name: string, prerequisites: ReadonlyArray<string> = []) => ({
      id: SkillId.make(id),
      name,
      prerequisites: prerequisites.map((p) => SkillId.make(p))
    })
    const before = [seed("a", "A"), seed("b", "B", ["a"]), seed("c", "C")]
    const after = [seed("a", "Alpha"), seed("b", "B"), seed("d", "D", ["b"])]
    expect(skillChanges(before, after)).toEqual([
      'Adds "D".',
      'Removes "C".',
      'Renames "A" to "Alpha".',
      '"B" no longer needs "Alpha".'
    ])
  })

  it("offers to share only when that would do something, and keeps the summary to what the server takes", () => {
    expect(shareAction("private", "private", 3)).toBeUndefined()
    expect(shareAction("private", "link", 0)).toBe("Share")
    expect(shareAction("link", "link", 2)).toBe("Share the changes")
    expect(shareAction("public", "private", 0)).toBe("Stop sharing")
    const summary = summaryOf(Array.from({ length: 40 }, (_, i) => `Adds "A skill with a long name ${i}".`))
    expect(summary.length).toBeLessThanOrEqual(500)
    expect(summary.endsWith(".")).toBe(true)
  })
})

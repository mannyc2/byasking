import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Queue, Ref, Stream } from "effect"
import { Router } from "effect/ui"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { decodeFrameHash, encodeFrameHash, GalleryBridge, type SyncPayload } from "../src/core/protocol.ts"
import { GalleryRoute, hrefFor } from "../src/core/routes.ts"
import { FrameMessage, FramePage, FramePageNoDeps, TellGallery } from "../src/frame/FramePage.ts"
import { Gallery } from "../src/shell/Gallery.ts"

const button = (name: string) => HtmlLocator.role("button", { name })
const attrOf = (node: Locator.Node, name: string) => node.attrs?.[name]
const heading = (name: string) => HtmlLocator.role("heading", { name })

/** The gallery at an address, with a frame's side of the bridge in the test's hands. */
const open = (url: string) =>
  Effect.gen(function* () {
    const fromFrames = yield* Queue.unbounded<SyncPayload>()
    const services = yield* Layer.build(
      Layer.mergeAll(
        Router.memory({ routes: GalleryRoute, url }),
        Layer.succeed(GalleryBridge, {
          incomingSync: Stream.fromQueue(fromFrames),
          hashChanges: Stream.empty,
          currentHash: Effect.succeed(""),
          emitSync: () => Effect.void
        })
      ).pipe(Layer.provideMerge(TestHost.layer()))
    )
    const play = yield* HtmlPlay.make(Gallery, Router.props(GalleryRoute)).pipe(Effect.provideContext(services))
    const router = yield* Router.Router.pipe(Effect.provideContext(services))
    return { fromFrames, play, router }
  })

describe("the gallery", () => {
  it.effect("opens on the first exhibit, and finds another", () =>
    Effect.gen(function* () {
      const { play } = yield* open("/")
      yield* play.expect(heading("Session stage")).toExist()
      yield* play.type(HtmlLocator.label("Find an exhibit"), "press")
      yield* play
        .expect(HtmlLocator.role("link", { name: "Pressable" }))
        .toHaveAttributes({ href: "/exhibit/pressable" })
      yield* play.expect(HtmlLocator.role("link", { name: "Today screen" })).toBeAbsent()
    }).pipe(Effect.scoped)
  )

  it.effect("keeps what was picked from one view to the next, and starts over on another exhibit", () =>
    Effect.gen(function* () {
      const { play, router } = yield* open("/exhibit/pressable")
      yield* play.click(button("Disabled"))
      yield* play.click(button("Danger"))
      yield* router.navigate(hrefFor("surfaces", "pressable"))
      yield* play.expect(heading("Every state")).toExist()
      yield* play.expect(button("Disabled")).toHaveAttributes({ "aria-pressed": "true" })
      yield* play.expect(button("Danger")).toHaveAttributes({ "aria-pressed": "true" })
      yield* router.navigate(hrefFor("inspector", "text-field"))
      yield* router.navigate(hrefFor("inspector", "pressable"))
      yield* play.expect(button("Idle")).toHaveAttributes({ "aria-pressed": "true" })
      yield* play.expect(button("Primary")).toHaveAttributes({ "aria-pressed": "true" })
    }).pipe(Effect.scoped)
  )

  it.effect("follows what is pressed inside a frame, if it's the exhibit on show", () =>
    Effect.gen(function* () {
      const { fromFrames, play } = yield* open("/surfaces/pressable")
      yield* Queue.offer(fromFrames, { kind: "tutor-gallery-sync", exhibit: "text-field", state: "typing" })
      yield* Queue.offer(fromFrames, { kind: "tutor-gallery-sync", exhibit: "pressable", state: "pressed" })
      // The frames' messages arrive on a fiber of their own.
      yield* Effect.yieldNow
      yield* play.expect(button("Pressed")).toHaveAttributes({ "aria-pressed": "true" })
      yield* play.expect(button("Primary")).toHaveAttributes({ "aria-pressed": "true" })
    }).pipe(Effect.scoped)
  )

  it.effect("changes only the variant a frame names, and keeps the others as they were picked", () =>
    Effect.gen(function* () {
      const { fromFrames, play } = yield* open("/exhibit/pressable")
      yield* play.click(button("Small (36px)"))
      yield* play.click(button("Icon alone"))
      yield* Queue.offer(fromFrames, {
        kind: "tutor-gallery-sync",
        exhibit: "pressable",
        variants: { emphasis: "danger" }
      })
      yield* Effect.yieldNow
      for (const picked of ["Danger", "Small (36px)", "Icon alone"]) {
        yield* play.expect(button(picked)).toHaveAttributes({ "aria-pressed": "true" })
      }
    }).pipe(Effect.scoped)
  )

  it.effect("gives each state and each other variant a frame, for an exhibit that covers its page", () =>
    Effect.gen(function* () {
      const { play } = yield* open("/variants/connect-agent")
      const titles = play.root.all(Locator.tag("iframe")).map((frame) => attrOf(frame, "title"))
      const names = ["Waiting", "Copied", "Connected", "Closed", "Claude", "Another"]
      expect(titles).toEqual(names.map((name) => `ConnectAgent, ${name}`))
    }).pipe(Effect.scoped)
  )

  it.effect("filters whole frames for colour vision, so what opens over a page is seen the same way", () =>
    Effect.gen(function* () {
      const { play } = yield* open("/surfaces/dialog")
      yield* play.change(HtmlLocator.label("Colour vision"), "deuteranopia")
      const frames = play.root.all(Locator.tag("iframe"))
      expect(frames.length).toBeGreaterThan(0)
      for (const frame of frames) expect(attrOf(frame, "data-cvd")).toBe("deuteranopia")
    }).pipe(Effect.scoped)
  )

  it.effect("says when there is no such exhibit", () =>
    Effect.gen(function* () {
      const { play } = yield* open("/exhibit/sundial")
      yield* play.expect(Locator.text("Open the first one")).toExist()
    }).pipe(Effect.scoped)
  )
})

describe("a frame", () => {
  it.effect("shows what was pressed in it, and tells the gallery", () =>
    Effect.gen(function* () {
      const told = yield* Ref.make<ReadonlyArray<SyncPayload>>([])
      const hash = encodeFrameHash({ ...decodeFrameHash("", "pressable"), state: "idle" })
      const play = yield* HtmlPlay.make(FramePage, { hash }).pipe(
        Effect.provide(
          Layer.succeed(GalleryBridge, {
            incomingSync: Stream.empty,
            hashChanges: Stream.empty,
            currentHash: Effect.succeed(hash),
            emitSync: (payload) => Ref.update(told, (all) => [...all, payload])
          }).pipe(Layer.provideMerge(TestHost.layer()))
        )
      )
      yield* play.click(button("Start review"))
      yield* play.expect(button("Start review")).toHaveAttributes({ "aria-pressed": "true" })
      expect(yield* Ref.get(told)).toEqual([{ kind: "tutor-gallery-sync", exhibit: "pressable", state: "pressed" }])
    }).pipe(Effect.scoped)
  )

  it.effect("changes only the variant that was pressed, and keeps the others", () =>
    Effect.gen(function* () {
      const told = yield* Ref.make<ReadonlyArray<SyncPayload>>([])
      const hash = encodeFrameHash({ ...decodeFrameHash("", "session-stage"), variants: { picked: "p2" } })
      const services = Layer.succeed(GalleryBridge, {
        incomingSync: Stream.empty,
        hashChanges: Stream.empty,
        currentHash: Effect.succeed(hash),
        emitSync: (payload) => Ref.update(told, (all) => [...all, payload])
      }).pipe(Layer.provideMerge(TestHost.layer()))
      const context = yield* Layer.build(TellGallery.layer.pipe(Layer.provideMerge(services)))
      const play = yield* HtmlPlay.make(FramePageNoDeps, { hash }).pipe(Effect.provideContext(context))
      const change = { variants: { reading: "whole" } }
      play.root.send(FrameMessage.ChangedExhibit({ change }))
      yield* TestHost.settle.pipe(Effect.provideContext(context))
      expect(play.root.model()?.variants).toEqual({ picked: "p2", reading: "whole" })
      expect(yield* Ref.get(told)).toEqual([{ kind: "tutor-gallery-sync", exhibit: "session-stage", ...change }])
    }).pipe(Effect.scoped)
  )
})

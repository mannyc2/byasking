import { Native } from "@effect/ui-native"
import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { Level } from "@tutor/domain"
import { DateTime, Effect, Layer, Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { HtmlLocator, HtmlPlay } from "effect/ui/html/testing"
import { Locator, Play, TestHost } from "effect/ui/testing"
import {
  confirmDialog,
  type ConfirmDialogOptions,
  dueOf,
  errorWords,
  levelMeter,
  missingWords,
  retryButton
} from "../src/logic.ts"
import * as native from "../src/native.ts"
import * as web from "../src/web.ts"

describe("Due", () => {
  // Half past one in the morning in Athens, which is still the day before in UTC.
  const now = DateTime.makeZonedUnsafe("2026-12-18T23:30:00Z", { timeZone: "Europe/Athens" })
  const said = (parts: Partial<DateTime.DateTime.PartsForMath>) => {
    const due = dueOf({ at: DateTime.add(now, parts), now })
    return due._tag === "Later" ? "Later" : due.words
  }

  it("goes by the learner's own day", () => {
    expect([said({ hours: -1 }), said({ hours: -2 }), said({ hours: 20 }), said({ hours: 23 })]).toEqual([
      "Due now",
      "Overdue",
      "Due today",
      "Later"
    ])
    expect(dueOf({ at: null, now })).toMatchObject({ words: "No review planned" })
  })
})

describe("levels", () => {
  it("fill five steps, and say what the level means", () => {
    expect(levelMeter({ skill: "Recollection", level: Level.make(3), size: "full" })).toMatchObject({
      label: "Recollection",
      max: 5,
      value: 3,
      words: "Level 3: uses it unaided"
    })
  })

  it("count only what's still missing", () => {
    const words = (...met: ReadonlyArray<boolean>) =>
      missingWords({ to: Level.make(4), requirements: met.map((done, i) => ({ words: `${i}`, met: done })) })
    expect([words(true, true), words(true, false), words(false, false)]).toEqual([
      "Everything for level 4 is there.",
      "One thing is missing for level 4.",
      "2 things are missing for level 4."
    ])
  })
})

describe("when something goes wrong", () => {
  it("offers Try again only where it could help", () => {
    const retry = (cause: "offline" | "missing") => retryButton({ cause, what: "this course", onRetry: "again" })
    expect(retry("offline")).toMatchObject({ label: "Try again", onPress: "again" })
    expect(retry("missing")).toBeUndefined()
    expect(errorWords({ cause: "missing", what: "this course" }).title).toBe("Couldn't find this course")
  })

  it("can't confirm a loss twice, or walk away halfway", () => {
    const { confirm, dialog } = confirmDialog({
      key: "k",
      open: true,
      title: "Delete it?",
      recovery: "You can't undo this.",
      confirm: "Delete it",
      working: "Deleting",
      onConfirm: "delete",
      onClose: "close"
    })
    expect([dialog.cancel?.disabled, confirm.disabled, confirm.label]).toEqual([true, true, "Deleting"])
    // Nothing to send while it's working, and nothing closes it.
    expect([dialog.cancel?.onPress, confirm.onPress, dialog.locked]).toEqual([undefined, undefined, true])
    expect(dialog.description).toBe("You can't undo this.")
  })

  it("starts unlocked, with Cancel and the confirm both pressable", () => {
    const { confirm, dialog } = confirmDialog({
      key: "k",
      open: true,
      title: "Delete it?",
      recovery: "You can't undo this.",
      confirm: "Delete it",
      onConfirm: "delete",
      onClose: "close"
    })
    expect(dialog).toMatchObject({ locked: false, cancel: { label: "Cancel", disabled: false, onPress: "close" } })
    expect(confirm).toMatchObject({ label: "Delete it", emphasis: "danger", disabled: false, onPress: "delete" })
  })
})

const Sent = UiSchema.TaggedEnum({ Opened: {}, Closed: {}, Confirmed: {} })
type Sent = typeof Sent.Type
const page = { name: "Page", model: Schema.Array(Sent), message: Sent }
const working = (o: { readonly working?: string }): ConfirmDialogOptions<Sent> => ({
  key: "delete",
  open: true,
  title: "Delete Meno, Part 1?",
  losses: ["214 reviews"],
  recovery: "You can't undo this.",
  confirm: "Delete this course",
  ...o,
  onConfirm: Sent.Confirmed(),
  onClose: Sent.Closed()
})

describe("ConfirmDialog on the web", () => {
  const show = (o: { readonly working?: string }) =>
    HtmlPlay.make(
      Html.component(page).make({
        init: () => [],
        update: ($, message) => [...$.model, message],
        view: (h) => h.div.children(web.ConfirmDialog(h, working(o)))
      }),
      {}
    )
  const button = (name: string) => HtmlLocator.role("button", { name })

  it.effect("starts on Cancel, and says whether it can come back", () =>
    Effect.gen(function* () {
      const play = yield* show({})
      // The test host runs no mounts, so it moves no focus: the kit's mark for where it goes is what can be checked.
      yield* play.expect(button("Cancel")).toHaveAttributes({ autofocus: "" })
      yield* play.expect(button("Delete this course")).toHaveAttributes({ autofocus: false })
      const describedBy = play.root.get(HtmlLocator.role("dialog")).attrs?.["aria-describedby"] ?? ""
      yield* play.expect(Locator.text("You can't undo this.")).toHaveAttributes({ id: describedBy })
      expect(describedBy).not.toBe("")
      yield* play.click(button("Delete this course"))
      expect(play.root.model()).toEqual([Sent.Confirmed()])
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
  )

  // The test host hears no Escape, which goes the same way as a press outside: a close request the dialog drops.
  it.effect("can't be closed or pressed again while it's working", () =>
    Effect.gen(function* () {
      const play = yield* show({ working: "Deleting" })
      yield* play.click(Locator.className("p-scrim"))
      yield* play.expect(button("Cancel")).toHaveAttributes({ "aria-disabled": "true" })
      yield* play.expect(button("Deleting")).toHaveAttributes({ "aria-disabled": "true" })
      expect(play.root.model()).toEqual([])
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
  )

  it.effect("closes from the page behind when it isn't working", () =>
    Effect.gen(function* () {
      const play = yield* show({})
      yield* play.click(Locator.className("p-scrim"))
      expect(play.root.model()).toEqual([Sent.Closed()])
    }).pipe(Effect.scoped, Effect.provide(TestHost.layer()))
  )
})

describe("ConfirmDialog on iOS", () => {
  const onPhone = Effect.provide(Layer.merge(TestHost.layer(), TestDevice.layer("ios")))
  const show = (o: { readonly working?: string }) =>
    Play.make(
      Native.component(page).make({
        init: () => [],
        update: ($, message) => [...$.model, message],
        view: (h) => h.view.children(native.ConfirmDialog(h, working(o)))
      }),
      {}
    )
  const modal = Locator.make("the modal", (root) => Locator.elements(root).filter((node) => node.tag === "modal"))

  it.effect("keeps the window open when the system asks to close it while working", () =>
    Effect.gen(function* () {
      const busy = yield* show({ working: "Deleting" })
      yield* busy.fire(modal, "requestClose", {})
      yield* busy.expectIgnored()
      expect(busy.root.model()).toEqual([])
      const idle = yield* show({})
      yield* idle.fire(modal, "requestClose", {})
      expect(idle.root.model()).toEqual([Sent.Closed()])
    }).pipe(Effect.scoped, onPhone)
  )
})

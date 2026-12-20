/** The drawing on the stage: the picture, and over it the parts an answer can point at. */
import { Pressable, Row, Skeleton, Stack } from "@tutor/design-system/web"
import { TutorResponsiveFigure } from "@tutor/diagram/web"
import type { ScenePart, DiagramModel, StageContext } from "@tutor/ui/session-stage/logic"
import { stageView } from "@tutor/ui/session-stage/logic"
import { ItemMenu } from "@tutor/ui/web"
import { Component, type View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { Board, BoardPart } from "./Board.ts"

interface BoardOptions<M> extends StageContext<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly board: Board
  /** What's drawn, which is what can be pressed. */
  readonly diagram: DiagramModel
  /** The same diagram to zoom, move and walk by the keys. Left out, there's only the picture. */
  readonly live?: LiveOptions<M> | undefined
}

export interface LiveOptions<M> {
  readonly open: boolean
  readonly onToggle: (open: boolean) => M
  /** A part was dropped somewhere else, in the words the board said for it. Left out, nothing is told. */
  readonly onMove?: ((words: string) => M) | undefined
}

/** The live board's code comes with it, so it loads when it's first opened. */
const LiveBoard = Component.lazy("LiveBoard", () => import("./LiveBoard.ts").then((module) => module.LiveBoard))

/** Where a part sits, as shares of the drawing, so it stays over the part at any size. */
const placeOf = ({ scene }: Board, { height, width, x, y }: BoardPart["place"]) => {
  const share = (part: number, whole: number) => `${((part / whole) * 100).toFixed(3)}%`
  return {
    position: "absolute" as const,
    left: share(x, scene.width),
    top: share(y, scene.height),
    width: share(width, scene.width),
    height: share(height, scene.height),
    borderRadius: "var(--r-2)"
  }
}

/** Selected is a solid ink ring, outside whatever outline the part's signal draws (decision 18). */
const ring = { boxShadow: "0 0 0 3px var(--n-surface), 0 0 0 5px var(--n-text)" }

/** A drawing is as dark as the page. It follows `data-theme="dark"` by itself; our tokens set `color-scheme` for every theme. */
const THEMED = ".ed-root,.ed-board{color-scheme:inherit!important}"

/**
 * What can be pressed, in the drawing's order. The beat's own nodes say who made them and why. A part of any other
 * type is the tutor's, who drew the whole.
 */
export const pressable = ({ parts }: Board, { nodes, spec }: DiagramModel): ReadonlyArray<ScenePart> =>
  spec === undefined ? nodes : parts.map(({ id, text }) => ({ id, text, madeBy: "tutor" as const }))

/**
 * The drawing, and while an answer is wanted a button over each of its parts. A part's menu has no room on the drawing,
 * so it comes under it for the part that's picked.
 */
export const BoardView = <M>(h: Html.H<M>, o: BoardOptions<M>): View.Content<M, never> => {
  const { board, diagram, key, live, ...stage } = o
  const view = stageView(key, stage, [])
  const places = new Map(board.parts.map(({ id, place }) => [id, placeOf(board, place)]))
  const parts = pressable(board, diagram).map((part) => view.part(part))
  const picked = parts.find(({ node }) => node.selected === true)
  const { onPress } = stage
  const answering = stage.state === "answering" && onPress !== undefined
  const exploring = live?.open === true
  return Stack(h, { gap: 3 }).children(
    h.div
      .key(`${key}:board`)
      // The drawing takes the width it's given and has none of its own, so this has to give it one.
      .style({
        position: "relative",
        width: "100%",
        maxWidth: `${board.scene.width * board.scene.fit.scale}px`,
        margin: "0 auto"
      })
      .children(
        h.el("style").children(THEMED),
        exploring
          ? LiveBoard(h, {
              key: `${key}:live`,
              props: { type: board.type, model: board.model, signals: diagram.signals, label: diagram.label },
              fallback: () => Skeleton(h, { height: board.scene.height }),
              onEmit: {
                Picked: ({ part }) => {
                  if (!answering) return undefined
                  const found =
                    part === null ? undefined : parts.find(({ id }) => id === part || `nodes/${id}` === part)
                  return onPress(found?.id ?? null)
                },
                Moved: ({ words }) => live.onMove?.(words)
              }
            })
          : TutorResponsiveFigure(h, { forms: [{ from: 0, scene: board.scene }], label: diagram.label }),
        !exploring &&
          parts.map(({ id, node }) => {
            const place = places.get(id)
            if (place === undefined) return false
            return node.onPress === undefined
              ? node.selected === true && h.div.key(id).style({ ...place, ...ring })
              : h.button
                  .key(id)
                  .attrs({
                    type: "button",
                    "aria-label": node.label,
                    "aria-pressed": node.selected === true ? "true" : "false"
                  })
                  .style({
                    ...place,
                    ...(node.selected === true ? ring : {}),
                    background: "none",
                    border: "0",
                    padding: "0",
                    cursor: "pointer"
                  })
                  .on("click", node.onPress)
          })
      ),
    picked?.menu !== undefined &&
      ItemMenu(h, picked.menu, Row(h, { justify: "center" }).children(picked.menu.name)).key(`${key}:picked`),
    live !== undefined &&
      Row(h, { justify: "center" }).children(
        Pressable(h, {
          label: live.open ? "Back to the picture" : "Zoom and move it",
          size: "small",
          emphasis: "bare",
          onPress: live.onToggle(!live.open)
        })
      )
  )
}

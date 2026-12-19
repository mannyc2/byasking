import { Schema } from "effect"

export const SurfaceId = Schema.Literals(["web-desktop", "mcp-inline", "terminal", "web-phone", "ios"])
export type SurfaceId = typeof SurfaceId.Type

export const ViewportId = Schema.Literals(["phone", "mcp", "tablet", "desktop", "fluid"])
export type ViewportId = typeof ViewportId.Type

export const CvdMode = Schema.Literals(["none", "greyscale", "deuteranopia", "protanopia", "tritanopia"])
export type CvdMode = typeof CvdMode.Type

export const GalleryMode = Schema.Literals(["inspector", "variants", "viewports", "surfaces"])
export type GalleryMode = typeof GalleryMode.Type

export const ThemeName = Schema.Literals(["light", "dark"])
export type ThemeName = typeof ThemeName.Type

export interface SurfaceSpec {
  readonly id: SurfaceId
  readonly name: string
  readonly host: string
  readonly detail: string
  readonly width: number
  readonly height: number
  readonly slot: "tile" | "tall"
}

const DEFAULT_SURFACE: SurfaceSpec = {
  id: "web-desktop",
  name: "Web",
  host: "Chromium",
  detail: "Desktop 1024px",
  width: 1024,
  height: 768,
  slot: "tile"
}

export const SURFACES: ReadonlyArray<SurfaceSpec> = [
  DEFAULT_SURFACE,
  {
    id: "mcp-inline",
    name: "MCP App",
    host: "claude.ai",
    detail: "Inline 540px",
    width: 540,
    height: 730,
    slot: "tile"
  },
  {
    id: "terminal",
    name: "Terminal",
    host: "OpenTUI",
    detail: "80 columns",
    width: 660,
    height: 440,
    slot: "tile"
  },
  {
    id: "web-phone",
    name: "Web",
    host: "Mobile browser",
    detail: "Phone 390px",
    width: 390,
    height: 844,
    slot: "tile"
  },
  {
    id: "ios",
    name: "iOS",
    host: "Effect Native",
    detail: "iPhone 390pt",
    width: 390,
    height: 844,
    slot: "tall"
  }
]

export interface ViewportPreset {
  readonly id: ViewportId
  readonly label: string
  readonly width: number | null
  readonly height: number
  readonly note: string
}

const DEFAULT_VIEWPORT: ViewportPreset = {
  id: "desktop",
  label: "Desktop",
  width: 1120,
  height: 768,
  note: "1120px full browser"
}

export const VIEWPORTS: ReadonlyArray<ViewportPreset> = [
  { id: "phone", label: "Phone", width: 390, height: 844, note: "390px mobile layout" },
  { id: "mcp", label: "MCP inline", width: 540, height: 730, note: "540px inline frame" },
  { id: "tablet", label: "Tablet", width: 768, height: 780, note: "768px narrow browser" },
  DEFAULT_VIEWPORT,
  { id: "fluid", label: "Fluid", width: null, height: 740, note: "Full container width" }
]

export const viewportById = (id: ViewportId): ViewportPreset => VIEWPORTS.find((v) => v.id === id) ?? DEFAULT_VIEWPORT

export const MULTI_VIEWPORTS: ReadonlyArray<ViewportId> = ["phone", "mcp", "desktop"]

export interface CvdSpec {
  readonly id: CvdMode
  readonly label: string
}

export const CVD_MODES: ReadonlyArray<CvdSpec> = [
  { id: "none", label: "Full colour" },
  { id: "greyscale", label: "Greyscale" },
  { id: "deuteranopia", label: "Deuteranopia" },
  { id: "protanopia", label: "Protanopia" },
  { id: "tritanopia", label: "Tritanopia" }
]

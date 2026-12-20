/**
 * The ways in to one learner's store, as the landing page shows them: Claude Code, claude.ai, the terminal, the
 * iPhone and the browser. Each says what to do in a few steps, with the one thing to copy where there is one.
 */
import type { Fact } from "@tutor/design-system/options"
import { connectText } from "@tutor/ui/logic"
import { Schema } from "effect"

export const Surface = Schema.Literals(["claude-code", "claude-ai", "terminal", "ios", "browser"])
export type Surface = typeof Surface.Type

export const SURFACE_TABS: ReadonlyArray<{ readonly value: Surface; readonly label: string }> = [
  { value: "claude-code", label: "Claude Code" },
  { value: "claude-ai", label: "claude.ai" },
  { value: "terminal", label: "Terminal" },
  { value: "ios", label: "iPhone" },
  { value: "browser", label: "In the browser" }
]

/** The tutor's address for agents, on the site the page was loaded from. */
export const mcpAddress = (origin: string): string => `${origin}/mcp`

/** The site's host, as short as it can be said: "tutor.example". */
export const hostOf = (origin: string): string => origin.replace(/^https?:\/\//, "")

export interface SurfaceGuide {
  /** One sentence on what this way is. */
  readonly lead: string
  readonly steps: ReadonlyArray<string>
  /** The one thing to copy, if there is one. */
  readonly copy?: { readonly label: string; readonly text: string } | undefined
  readonly facts: ReadonlyArray<Fact<string>>
}

/** The Claude Code config for a personal token instead of signing in, as it goes in `.mcp.json`. */
export const tokenConfig = (address: string): ReadonlyArray<string> => [
  "{",
  '  "mcpServers": {',
  '    "tutor": {',
  '      "type": "http",',
  `      "url": "${address}",`,
  '      "headers": { "Authorization": "Bearer stp_1_g_…" }',
  "    }",
  "  }",
  "}"
]

/** The code `byasking` shows to sign the terminal in, for the preview. A real one is new each time. */
export const SAMPLE_DEVICE_CODE = "WDJB-MJHT"

export const guideFor = (surface: Surface, origin: string): SurfaceGuide => {
  const address = mcpAddress(origin)
  switch (surface) {
    case "claude-code":
      return {
        lead: "Add the tutor to Claude Code as an MCP server. Claude teaches in your terminal, and each check lands in your store.",
        steps: [
          "Run this in a terminal.",
          "Type /mcp in Claude Code, and sign in.",
          "Ask Claude to teach you something."
        ],
        copy: { label: "Add the tutor to Claude Code", text: connectText({ way: "claude_code", address }) },
        facts: [
          { label: "Protocol", value: "MCP 2026-07-28, stateless" },
          { label: "Signing in", value: "OAuth 2.1, or a personal stp_ token from Settings" }
        ]
      }
    case "claude-ai":
      return {
        lead: "Add one custom connector. claude.ai signs you in with OAuth, so the address is all there is to paste.",
        steps: [
          "Open Settings in claude.ai, then Connectors.",
          "Add a custom connector with this address.",
          "Sign in, and allow it."
        ],
        copy: { label: "The tutor's address", text: connectText({ way: "claude_ai", address }) },
        facts: [
          { label: "Signing in", value: "OAuth 2.1 with PKCE" },
          { label: "Access", value: "Each scope asked for by name, and revoked in Settings" }
        ]
      }
    case "terminal":
      return {
        lead: "byasking is the tutor in a terminal, run by the keyboard, with the same reviews and levels.",
        steps: [
          "Run byasking.",
          `It shows a code. Type it at ${hostOf(origin)}/device while signed in.`,
          "Start the review it says is due."
        ],
        copy: { label: "Open the tutor in a terminal", text: "byasking" },
        facts: [
          { label: "Built with", value: "OpenTUI and Effect UI" },
          { label: "Signing in", value: "A device code, so no password is typed in the terminal" }
        ]
      }
    case "ios":
      return {
        lead: "The iPhone app is native, drawn by Effect Native with the system's own tabs, sheets and menus.",
        steps: [
          "Open the app, and tap Sign in.",
          "The link in the email opens the app, signed in.",
          "Your courses and reviews are there."
        ],
        facts: [
          { label: "Built with", value: "Effect Native on UIKit" },
          { label: "Signing in", value: "A magic link that opens the app" }
        ]
      }
    case "browser":
      return {
        lead: "No agent at hand? The tutor teaches on this site's stage, as the lesson above does.",
        steps: [
          "Sign in.",
          "Add your Anthropic key in Settings, or take the hosted plan.",
          "Open a course, and press Start."
        ],
        facts: [
          { label: "Your own key", value: "Free. It's kept encrypted, and you pay Anthropic for what you use." },
          { label: "Hosted", value: "Our model, with a monthly budget you can see before each session" }
        ]
      }
  }
}

/** What `byasking` shows the first time, before it's signed in: where to go, and the code to type there. */
export const terminalSignIn = (origin: string): ReadonlyArray<string> => [
  "byasking",
  "",
  "To sign in, go to",
  `  ${hostOf(origin)}/device`,
  "and type this code:",
  `  ${SAMPLE_DEVICE_CODE}`,
  "",
  "Waiting for the code"
]

/** Its first screen once signed in. Each key is in its own place, beside what it does. */
export const TERMINAL_TODAY: ReadonlyArray<string> = [
  "Today",
  "2 reviews are due, and 1 is overdue.",
  "",
  "[Enter]  Start review",
  "[c]      Courses",
  "[?]      Keys"
]

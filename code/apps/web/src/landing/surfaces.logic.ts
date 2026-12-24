/**
 * The ways in to one learner's record, as the landing page shows them: Claude Code, claude.ai, the terminal, the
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

/** The code `byasking` shows to sign the terminal in, for the preview. A real one is new each time. */
export const SAMPLE_DEVICE_CODE = "WDJB-MJHT"

export const guideFor = (surface: Surface, origin: string): SurfaceGuide => {
  const address = mcpAddress(origin)
  switch (surface) {
    case "claude-code":
      return {
        lead: "Add the tutor to Claude Code, and Claude teaches you in your terminal. What you show you know is kept in your account.",
        steps: [
          "Run this in a terminal.",
          "Type /mcp in Claude Code, and sign in.",
          "Ask Claude to teach you something."
        ],
        copy: { label: "Add the tutor to Claude Code", text: connectText({ way: "claude_code", address }) },
        facts: [{ label: "What it costs", value: "Nothing here. It runs on the Claude plan you have." }]
      }
    case "claude-ai":
      return {
        lead: "Add the tutor to claude.ai once, and ask for a lesson in any chat. The address is all there is to paste.",
        steps: [
          "Open Settings in claude.ai, then Connectors.",
          "Add a custom connector with this address.",
          "Sign in, and allow it."
        ],
        copy: { label: "The tutor's address", text: connectText({ way: "claude_ai", address }) },
        facts: [{ label: "What it can do", value: "Only what you allow. Take it back in Settings at any time." }]
      }
    case "terminal":
      return {
        lead: "byasking is the tutor in a terminal, worked by the keyboard, with the same courses and reviews.",
        steps: [
          "Run byasking.",
          `It shows a code. Type it at ${hostOf(origin)}/device while signed in.`,
          "Start the review it says is due."
        ],
        copy: { label: "Open the tutor in a terminal", text: "byasking" },
        facts: [{ label: "Signing in", value: "A short code, so nothing secret is typed in the terminal" }]
      }
    case "ios":
      return {
        lead: "The same courses and reviews on your phone, in an app made for it.",
        steps: [
          "Open the app, and tap Sign in.",
          "The link in the email opens the app, signed in.",
          "Your courses and reviews are there."
        ],
        facts: [{ label: "Signing in", value: "A link in your email. There's no password." }]
      }
    case "browser":
      return {
        lead: "No Claude of your own? The tutor teaches on this site, as in the lesson above.",
        steps: ["Sign in.", "Pick a course, or say what you want to learn.", "Press Start. Your first lesson is free."],
        facts: [
          { label: "After that", value: "Take the Hosted plan, with a monthly budget you can see before each session" },
          { label: "Or your own key", value: "Free here. You pay Anthropic for what you use." }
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

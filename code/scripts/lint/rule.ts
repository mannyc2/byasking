/** What a rule of the repo's own lint is, and what it's told about the file it reads. */
import type ts from "typescript"
import { sep } from "node:path"

export interface Finding {
  readonly rule: string
  readonly file: string
  readonly line: number
  readonly message: string
}

/** The file being read, by its path from the repo root, and the package it's in. */
export interface SourceInfo {
  readonly file: string
  readonly pkg: string
  readonly isTest: boolean
}

export type Report = (rule: string, node: ts.Node, message: string) => void

/** Looks at one node of the file. Undefined for a file the rule has nothing to say about. */
export type Visit = (node: ts.Node) => void
export type Rule = (info: SourceInfo, report: Report, source: ts.SourceFile) => Visit | undefined

export const posixPath = (file: string) => file.split(sep).join("/")

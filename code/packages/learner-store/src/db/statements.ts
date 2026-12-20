import { Array as Arr } from "effect"
import { type Column, getColumns, type SQL, sql, type Table } from "drizzle-orm"

/** Durable Object SQLite refuses a statement with more bound values than this ("too many SQL variables"). */
export const MAX_BOUND_VALUES = 100

/** Splits rows into inserts that stay under {@link MAX_BOUND_VALUES}, counting one value for every column of the table. */
export const insertsOf = <Row>(table: Table, rows: ReadonlyArray<Row>): ReadonlyArray<Arr.NonEmptyArray<Row>> =>
  Arr.chunksOf(rows, Math.max(1, Math.floor(MAX_BOUND_VALUES / Object.keys(getColumns(table)).length)))

/** `column IN (...)` with the whole list as one bound value, so its length doesn't count against the cap. */
export const isOneOf = (column: Column, values: ReadonlyArray<string | number>): SQL =>
  sql`${column} IN (SELECT value FROM json_each(${JSON.stringify(values)}))`

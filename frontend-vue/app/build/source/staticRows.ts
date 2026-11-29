import {
	type ColumnFilterState,
	type GridState,
	isReservedFilterField,
} from '../composables/useDataBrowserGrid'
import type { TableSummary } from '../composables/useDatabaseSchemas'
import { cellText } from '../data/cellValues'
import type { ColumnsResponse, ListResponse } from '../data/gridData'
import { primaryKeyIndexField } from '../utils/fieldTypes'
import {
	type CellRow,
	type CellValue,
	isBigInt,
	isBoolean,
	isNumber,
	isObject,
	isText,
} from '../utils/values'

/** An object whose members are cells. */
export interface RawRow {
	[column: string]: RawCell
}

/**
 * A cell a caller's row may hold: JSON data, or a date or a bigint, which
 * read as text.
 */
export type RawCell =
	| string
	| number
	| boolean
	| bigint
	| Date
	| null
	| undefined
	| RawCell[]
	| RawRow

/** The rows a static source holds, by table name. */
export type StaticRows = Record<string, RawRow[]>

/** What one page of rows asks of a table: the grid state without its column widths. */
export type PageQuery = Omit<GridState, 'columnWidths'>

interface SampledColumns {
	columns: string[]
	types: Record<string, string>
}

/** A number as the grid writes it, the one a numeric filter accepts. */
const DECIMAL_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i

function toCellAt(value: RawCell, path: Set<RawCell[] | RawRow>): CellValue {
	if (value === null || isText(value) || isBoolean(value)) return value
	if (isNumber(value)) return Number.isFinite(value) ? value : null
	if (isBigInt(value)) return value.toString()
	if (value instanceof Date)
		return Number.isNaN(value.getTime()) ? null : value.toISOString()
	if (!isObject(value) || path.has(value)) return undefined
	path.add(value)
	try {
		if (Array.isArray(value))
			return value.map((member) => toCellAt(member, path) ?? null)
		return Object.fromEntries(
			Object.entries(value).flatMap(([key, member]): [string, CellValue][] => {
				const cell = toCellAt(member, path)
				return cell === undefined ? [] : [[key, cell]]
			}),
		)
	} finally {
		path.delete(value)
	}
}

/**
 * A value as the grid holds a cell, JSON data all the way down: a date reads
 * as its ISO text, a bigint as text, a number JSON cannot write as null. A
 * value with no JSON form (undefined, a cycle) reads as undefined, which a
 * row leaves out and a list holds as null.
 */
export function toCellValue(value: RawCell): CellValue {
	return toCellAt(value, new Set())
}

/** The rows of one table, parsed once into the cells the grid shows. */
export function parseRows(rows: StaticRows, table: string): CellRow[] {
	const own = Object.hasOwn(rows, table) ? rows[table] : undefined
	if (!Array.isArray(own)) return []
	return own.map((row) =>
		Object.fromEntries(
			Object.entries(row).flatMap(([key, cell]): [string, CellValue][] => {
				const parsed = toCellValue(cell)
				return parsed === undefined ? [] : [[key, parsed]]
			}),
		),
	)
}

function typeOfCell(cell: CellValue): string {
	if (cell === null || cell === undefined) return 'null'
	if (Array.isArray(cell)) return 'array'
	if (isText(cell)) return 'string'
	if (isNumber(cell)) return 'number'
	if (isBoolean(cell)) return 'boolean'
	return 'object'
}

/**
 * The columns the rows show, in the order they first appear, with the coarse
 * type of each as the browse API samples it: the first type a cell holds,
 * a later one replacing a null.
 */
export function sampleColumns(rows: CellRow[]): SampledColumns {
	const types = new Map<string, string>()
	for (const row of rows) {
		for (const [column, cell] of Object.entries(row)) {
			const type = typeOfCell(cell)
			const known = types.get(column)
			if (known === undefined || (known === 'null' && type !== 'null'))
				types.set(column, type)
		}
	}
	return { columns: [...types.keys()], types: Object.fromEntries(types) }
}

/**
 * The column that identifies a row: the table's primary-key index when it
 * has one, else `_id` when the table has that column, else `id`.
 */
export function primaryKeyOf(
	table: TableSummary | undefined,
	columns: string[],
): string {
	const known = columns.length > 0 ? columns : Object.keys(table?.fields ?? {})
	return (
		primaryKeyIndexField(table?.indexes ?? {}) ??
		(known.includes('_id') ? '_id' : 'id')
	)
}

/** The columns response of a table's rows, as the browse API answers it. */
export function columnsOfRows(
	rows: CellRow[],
	table: TableSummary | undefined,
): ColumnsResponse {
	const { columns, types } = sampleColumns(rows)
	return { columns, types, primaryKey: primaryKeyOf(table, columns) }
}

function activeFilters(
	filters: Record<string, ColumnFilterState>,
): [string, ColumnFilterState][] {
	return Object.entries(filters).filter(
		([field, filter]) => filter.value && !isReservedFilterField(field),
	)
}

function numberOf(text: string): number | null {
	const trimmed = text.trim()
	const wanted = Number(trimmed)
	return DECIMAL_NUMBER.test(trimmed) && Number.isFinite(wanted) ? wanted : null
}

function passesFilter(
	cell: CellValue,
	{ mode, value }: ColumnFilterState,
	type: string | undefined,
): boolean {
	if (type === 'number') return isNumber(cell) && cell === numberOf(value)
	const text = cellText(cell)
	return mode === 'is'
		? text === value
		: text.toLowerCase().includes(value.toLowerCase())
}

function isEmptyCell(cell: CellValue): boolean {
	return cell === null || cell === undefined
}

function compareCells(left: CellValue, right: CellValue): number {
	if (isEmptyCell(left) || isEmptyCell(right))
		return Number(!isEmptyCell(left)) - Number(!isEmptyCell(right))
	if (isNumber(left) && isNumber(right)) return left - right
	if (isBoolean(left) && isBoolean(right)) return Number(left) - Number(right)
	const [a, b] = [cellText(left), cellText(right)]
	return a < b ? -1 : a > b ? 1 : 0
}

function sorted(
	rows: CellRow[],
	meta: ColumnsResponse,
	{ sortKey, sortDirection }: PageQuery,
): CellRow[] {
	const key = sortKey ?? meta.primaryKey
	if (key === null || !meta.columns.includes(key)) return rows
	const direction = sortKey !== null && sortDirection === 'desc' ? -1 : 1
	return [...rows].sort(
		(left, right) => direction * compareCells(left[key], right[key]),
	)
}

/**
 * One page of rows, as the browse API answers a list read: the search (any
 * cell's text contains it, without regard to case) and the column filters
 * narrow the rows, the sort orders them (the primary key ascending when none
 * is picked), and the page cuts them. `total` counts the rows that match.
 */
export function pageOfRows(
	rows: CellRow[],
	meta: ColumnsResponse,
	query: PageQuery,
): ListResponse {
	const filters = activeFilters(query.filters)
	const needle = query.search.toLowerCase()
	const matching = rows.filter(
		(row) =>
			filters.every(([field, filter]) =>
				passesFilter(
					row[field],
					filter,
					Object.hasOwn(meta.types, field) ? meta.types[field] : undefined,
				),
			) &&
			(needle === '' ||
				Object.values(row).some((cell) =>
					cellText(cell).toLowerCase().includes(needle),
				)),
	)
	const offset = Math.max(0, query.page) * query.pageSize
	return {
		results: sorted(matching, meta, query).slice(
			offset,
			offset + query.pageSize,
		),
		total: matching.length,
		primaryKey: meta.primaryKey,
	}
}

import { describe, expect, it } from 'vitest'
import type { TableSummary } from '../app/build/composables/useDatabaseSchemas'
import { gridDataOf } from '../app/build/data/gridData'
import {
	columnsOfRows,
	type PageQuery,
	pageOfRows,
	parseRows,
	type RawRow,
	toCellValue,
} from '../app/build/source/staticRows'

const QUERY: PageQuery = {
	page: 0,
	pageSize: 50,
	sortKey: null,
	sortDirection: 'asc',
	search: '',
	filters: {},
}

const table = (overrides: Partial<TableSummary> = {}): TableSummary => ({
	name: 'things',
	fields: {},
	indexes: {},
	relations: [],
	...overrides,
})

const rowsOf = (...rows: RawRow[]) => parseRows({ things: rows }, 'things')

function page(
	rows: RawRow[],
	query: Partial<PageQuery> = {},
	summary?: TableSummary,
) {
	const parsed = rowsOf(...rows)
	return pageOfRows(parsed, columnsOfRows(parsed, summary), {
		...QUERY,
		...query,
	})
}

const idsOf = (rows: RawRow[], query: Partial<PageQuery>) =>
	page(rows, query).results.map((row) => row.id)

describe('static rows: the columns', () => {
	it('lists the keys of the rows in the order they first appear, which a sorted list or the first row alone gets wrong', () => {
		const meta = columnsOfRows(
			rowsOf({ b: 1, a: 2 }, { c: 3, a: 4 }),
			undefined,
		)
		expect(meta.columns).toEqual(['b', 'a', 'c'])
	})

	it('types a column by the first cell that is not null, which the first row alone gets wrong', () => {
		const meta = columnsOfRows(
			rowsOf(
				{ a: null, b: 'x', c: [1], d: { e: 1 }, f: null },
				{ a: 3, b: 4, f: null },
			),
			undefined,
		)
		expect(meta.types).toEqual({
			a: 'number',
			b: 'string',
			c: 'array',
			d: 'object',
			f: 'null',
		})
	})

	it('falls back to the declared fields of a table without rows', () => {
		const summary = table({ fields: { sku: { kind: 'string' } } })
		const meta = columnsOfRows([], summary)
		const grid = gridDataOf(pageOfRows([], meta, QUERY), meta, summary)
		expect(grid.columns.map((column) => column.name)).toEqual(['sku'])
	})
})

describe('static rows: the primary key', () => {
	it('takes the field of the primary-key index before any column called _id, which a fixed _id gets wrong', () => {
		const meta = columnsOfRows(
			rowsOf({ _id: 'x', sku: 'a' }),
			table({ indexes: { pk: { fields: ['sku'] } } }),
		)
		expect(meta.primaryKey).toBe('sku')
	})

	it('takes _id when the rows have one, and id when they have not', () => {
		expect(columnsOfRows(rowsOf({ _id: 1, id: 2 }), undefined).primaryKey).toBe(
			'_id',
		)
		expect(columnsOfRows(rowsOf({ id: 2 }), undefined).primaryKey).toBe('id')
		expect(columnsOfRows(rowsOf({ code: 2 }), undefined).primaryKey).toBe('id')
	})

	it('marks the primary key in the columns the grid shows', () => {
		const rows = rowsOf({ id: 1, name: 'a' })
		const meta = columnsOfRows(rows, undefined)
		const grid = gridDataOf(pageOfRows(rows, meta, QUERY), meta, undefined)
		expect(grid.columns.filter((column) => column.isPrimaryKey)).toEqual([
			{ name: 'id', type: 'number', isPrimaryKey: true },
		])
	})
})

describe('static rows: cells', () => {
	it('reads a value as JSON data: a date as its ISO text, a bigint as text, a number JSON cannot write as null', () => {
		expect(toCellValue(new Date('2026-10-09T14:30:00Z'))).toBe(
			'2026-10-09T14:30:00.000Z',
		)
		expect(toCellValue(new Date('nope'))).toBeNull()
		expect(toCellValue(10n)).toBe('10')
		expect(toCellValue(Number.NaN)).toBeNull()
		expect(toCellValue([new Date('2026-10-09T14:30:00Z')])).toEqual([
			'2026-10-09T14:30:00.000Z',
		])
	})

	it('leaves out what JSON has no form for, and holds it as null in a list', () => {
		const inner = { name: 'loop' }
		const loop = Object.assign(inner, { self: inner })
		expect(
			rowsOf({
				kept: 1,
				gone: undefined,
				list: [1, undefined],
				nested: { a: 1, b: undefined },
				loop,
			}),
		).toEqual([
			{
				kept: 1,
				list: [1, null],
				nested: { a: 1 },
				loop: { name: 'loop' },
			},
		])
	})

	it('keeps a key called __proto__ as a cell, which an assignment to a plain object loses', () => {
		const [row] = parseRows(
			{
				things: [
					Object.fromEntries([
						['__proto__', 1],
						['id', 2],
					]),
				],
			},
			'things',
		)
		expect(Object.keys(row ?? {})).toEqual(['__proto__', 'id'])
	})

	it('holds no rows for a table the source does not name, whatever its name', () => {
		expect(parseRows({ things: [{ id: 1 }] }, 'other')).toEqual([])
		expect(parseRows({}, 'constructor')).toEqual([])
	})
})

const PEOPLE = [
	{ id: 1, name: 'Ada', city: 'London', vip: true, tags: ['math'] },
	{ id: 2, name: 'grace', city: 'New York', vip: false, tags: [] },
	{ id: 10, name: 'Linus', city: 'Helsinki', vip: false, tags: ['os', 'git'] },
]

describe('static rows: search', () => {
	it('matches any cell without regard to case', () => {
		expect(idsOf(PEOPLE, { search: 'ADA' })).toEqual([1])
		expect(idsOf(PEOPLE, { search: 'new y' })).toEqual([2])
	})

	it('reads numbers, booleans and structured cells as the grid shows them, which a search of text cells alone gets wrong', () => {
		expect(idsOf(PEOPLE, { search: '10' })).toEqual([10])
		expect(idsOf(PEOPLE, { search: 'true' })).toEqual([1])
		expect(idsOf(PEOPLE, { search: '"git"' })).toEqual([10])
	})
})

describe('static rows: column filters', () => {
	it('matches the whole cell for is, and a part of it, without regard to case, for contains', () => {
		const is = (value: string) =>
			idsOf(PEOPLE, { filters: { name: { mode: 'is', value } } })
		expect(is('Ada')).toEqual([1])
		expect(is('ada')).toEqual([])
		expect(is('Ad')).toEqual([])
		expect(
			idsOf(PEOPLE, { filters: { city: { mode: 'contains', value: 'HEL' } } }),
		).toEqual([10])
	})

	it('compares a number column as a number, which a comparison of text gets wrong', () => {
		const rows = [{ id: 1 }, { id: 10 }, { id: 12 }]
		expect(
			idsOf(rows, { filters: { id: { mode: 'contains', value: '1' } } }),
		).toEqual([1])
		expect(
			idsOf(rows, { filters: { id: { mode: 'is', value: '10.0' } } }),
		).toEqual([10])
		expect(
			idsOf(rows, { filters: { id: { mode: 'is', value: '0x1' } } }),
		).toEqual([])
	})

	it('ignores an empty filter and one on a column the selection reserves', () => {
		expect(
			idsOf(PEOPLE, {
				filters: {
					name: { mode: 'is', value: '' },
					schema: { mode: 'is', value: 'nowhere' },
				},
			}),
		).toEqual([1, 2, 10])
	})

	it('holds every filter and the search to the same row', () => {
		expect(
			idsOf(PEOPLE, {
				search: 'o',
				filters: { vip: { mode: 'is', value: 'false' } },
			}),
		).toEqual([2, 10])
	})
})

describe('static rows: sort and page', () => {
	const rows = [
		{ id: 3, name: 'c', score: 5 },
		{ id: 1, name: 'a', score: null },
		{ id: 2, name: 'b', score: 9 },
	]

	it('orders by the primary key, ascending whatever the direction, when no sort is picked', () => {
		expect(idsOf(rows, {})).toEqual([1, 2, 3])
		expect(idsOf(rows, { sortDirection: 'desc' })).toEqual([1, 2, 3])
	})

	it('sorts by the key picked, an empty cell first when ascending', () => {
		expect(idsOf(rows, { sortKey: 'score' })).toEqual([1, 3, 2])
		expect(idsOf(rows, { sortKey: 'score', sortDirection: 'desc' })).toEqual([
			2, 3, 1,
		])
		expect(idsOf(rows, { sortKey: 'name', sortDirection: 'desc' })).toEqual([
			3, 2, 1,
		])
	})

	it('leaves the rows as they are for a sort key that is no column', () => {
		expect(idsOf(rows, { sortKey: 'nope' })).toEqual([3, 1, 2])
	})

	it('cuts the page and counts every row that matches, which a count of the page gets wrong', () => {
		const second = page(rows, { page: 1, pageSize: 2 })
		expect(second.results.map((row) => row.id)).toEqual([3])
		expect(second.total).toBe(3)
		const none = page(rows, { search: 'zzz' })
		expect({ rows: none.results, total: none.total }).toEqual({
			rows: [],
			total: 0,
		})
	})

	it('answers the primary key with the page, as the browse API does', () => {
		expect(page(rows).primaryKey).toBe('id')
	})
})

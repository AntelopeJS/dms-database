import { describe, expect, it, vi } from 'vitest'
import { nextTick, toRaw, watch } from 'vue'
import SchemaDiagram from '../app/components/SchemaDiagram.vue'
import {
	connectionsBackend,
	connectionsState,
	OWN,
} from './fixtures/connections'
import { diagramCanvas } from './fixtures/diagramCanvas'
import { present } from './fixtures/present'
import { browserMount, type JsonValue } from './fixtures/serverRender'

const ORDERS = 'shop::orders'
const CUSTOMERS = 'shop::customers'
const NOTE = 'note::restock'
const ARROW = 'shop::orders::customer->shop::customers'

const table = (name: string, pointsAt?: string) => ({
	name,
	fields: { _id: { kind: 'string' }, customer: { kind: 'string' } },
	indexes: {},
	relations: pointsAt
		? [
				{
					fromField: 'customer',
					toSchema: 'shop',
					toTable: pointsAt,
					toField: '_id',
					many: false,
				},
			]
		: [],
})

const TABLES = [
	table('orders', 'customers'),
	table('customers'),
	table('invoices', 'companies'),
	table('companies'),
]
const LARGE_SCHEMA = [
	...TABLES,
	...Array.from({ length: 40 }, (_, i) => table(`log_${i}`, 'companies')),
]

const ANSWERS = new Map<string, JsonValue>([
	[
		'/api/database/diagram/layout/shop',
		{ positions: { orders: { x: 0, y: 0 }, customers: { x: 600, y: 0 } } },
	],
	[
		'/api/database/diagram/notes',
		{
			items: [
				{
					id: 'restock',
					schemaName: 'shop',
					text: 'restock',
					x: 0,
					y: 400,
					width: 220,
					height: 140,
					color: null,
				},
			],
		},
	],
])

async function openDiagram(tables = TABLES) {
	const schemas = [{ id: 'shop', options: {}, instances: [], tables }]
	const canvas = diagramCanvas()
	const page = browserMount(
		SchemaDiagram,
		connectionsBackend(connectionsState(OWN), {
			others: ({ url }) =>
				url === '/api/database/schemas'
					? { schemas }
					: (ANSWERS.get(url) ?? {}),
		}),
		{},
		{ components: { DmsFlowCanvas: canvas.component } },
	)
	await page.shown
	await vi.waitFor(() =>
		expect(canvas.flow().nodes.value).toHaveLength(tables.length + 1),
	)
	expect(page.errors).toEqual([])

	const flow = canvas.flow()
	const redrawn = new Set<string>()
	for (const { id } of [...flow.nodes.value, ...flow.edges.value])
		watch(
			() => ({ ...(flow.findNode(id) ?? flow.findEdge(id)) }),
			() => redrawn.add(id),
			{ flush: 'sync' },
		)

	async function drop(held: string, x: number, others: string[] = []) {
		redrawn.clear()
		canvas.lookups().length = 0
		canvas.drag(held, x, others)
		await nextTick()
	}
	return {
		measure(id: string, offBy: number) {
			const node = present(flow.findNode(id), id)
			const { source, target } = structuredClone(toRaw(node).handleBounds)
			for (const handle of source ?? []) handle.y += offBy
			node.handleBounds = { source, target }
		},
		async drawsOfDrop(...dropped: Parameters<typeof drop>) {
			await drop(...dropped)
			return canvas.lookups().filter((id) => id === ORDERS).length
		},
		async redrawnByDrop(...dropped: Parameters<typeof drop>) {
			await drop(...dropped)
			return [...redrawn].sort()
		},
		async nodesOnceNoteDeleted() {
			present(flow.findNode(NOTE), NOTE).data.onDelete('restock')
			await nextTick()
			return flow.nodes.value.map(({ id }) => id)
		},
		arrowSides: () =>
			[flow.findEdge(ARROW)].map((arrow) =>
				[arrow?.sourceHandle, arrow?.targetHandle].map(
					(id) => id?.split('::')[1],
				),
			),
		litArrows: () => flow.edges.value.filter(({ data }) => data.active).length,
	}
}

describe('deleting a note of the diagram', () => {
	it('takes it off and leaves the tables', async () => {
		const diagram = await openDiagram()
		expect(await diagram.nodesOnceNoteDeleted()).toEqual(
			TABLES.map(({ name }) => `shop::${name}`),
		)
	})
})

describe('dropping on the diagram', () => {
	it('draws once when the drop selects another table, and lights its arrows', async () => {
		const diagram = await openDiagram()
		expect(diagram.litArrows()).toBe(0)
		expect(await diagram.drawsOfDrop(ORDERS, 40)).toBe(1)
		expect(diagram.litArrows()).toBe(1)
		expect(await diagram.drawsOfDrop(CUSTOMERS, 40)).toBe(1)
	})

	it('draws the arrows of the table already selected again, once', async () => {
		const diagram = await openDiagram()
		await diagram.drawsOfDrop(ORDERS, 40)
		expect(diagram.arrowSides()).toEqual([['right', 'left']])
		expect(await diagram.drawsOfDrop(ORDERS, 1200)).toBe(1)
		expect(diagram.arrowSides()).toEqual([['left', 'right']])
	})

	it('draws once when a note drops, whether or not a table was selected', async () => {
		const diagram = await openDiagram()
		expect(await diagram.drawsOfDrop(NOTE, 40)).toBe(1)
		await diagram.drawsOfDrop(ORDERS, 40)
		expect(await diagram.drawsOfDrop(NOTE, 40)).toBe(1)
		expect(diagram.litArrows()).toBe(0)
	})

	it('draws once when several nodes drop together, with the arrows of each', async () => {
		const diagram = await openDiagram()
		expect(await diagram.drawsOfDrop(NOTE, 1200, [ORDERS])).toBe(1)
		expect(diagram.arrowSides()).toEqual([['left', 'right']])
		expect(await diagram.drawsOfDrop(ORDERS, -1200, [NOTE])).toBe(1)
		expect(diagram.arrowSides()).toEqual([['right', 'left']])
	})

	it.each([
		{ size: 'small', tables: TABLES, arrows: [ARROW] },
		{ size: 'large', tables: LARGE_SCHEMA, arrows: [] },
	])(
		'draws again only what the drop moves, lights or fades, on a $size schema',
		async ({ tables, arrows }) => {
			const diagram = await openDiagram(tables)
			const linked = [CUSTOMERS, ORDERS]
			expect(await diagram.redrawnByDrop(ORDERS, 40)).toEqual(
				[...linked, ...arrows].sort(),
			)
			expect(await diagram.redrawnByDrop(ORDERS, 40)).toEqual([ORDERS])
			expect(await diagram.redrawnByDrop(CUSTOMERS, 40)).toEqual(linked)
			expect(await diagram.redrawnByDrop(NOTE, 40)).toEqual(
				[NOTE, ...linked, ...arrows].sort(),
			)
		},
	)

	it('leaves alone a table out of view that the browser measured a hair off, not one measured wrong', async () => {
		const diagram = await openDiagram(LARGE_SCHEMA)
		diagram.measure('shop::log_1', 1 / 64)
		diagram.measure('shop::log_2', 12)
		expect(await diagram.redrawnByDrop(ORDERS, 40)).toEqual(
			[CUSTOMERS, ORDERS, 'shop::log_2'].sort(),
		)
	})
})

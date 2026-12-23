import { describe, expect, it, vi } from 'vitest'
import { nextTick, watch } from 'vue'
import SchemaDiagram from '../app/components/SchemaDiagram.vue'
import {
	connectionsBackend,
	connectionsState,
	OWN,
} from './fixtures/connections'
import { diagramCanvas } from './fixtures/diagramCanvas'
import { browserMount, type JsonValue } from './fixtures/serverRender'

const ORDERS = 'shop::orders'
const CUSTOMERS = 'shop::customers'
const NOTE = 'note::restock'

const table = (name: string, relations: Record<string, string>[] = []) => ({
	name,
	fields: { _id: { kind: 'string' }, customer: { kind: 'string' } },
	indexes: {},
	relations: relations.map((relation) => ({ ...relation, many: false })),
})

const SCHEMAS = {
	schemas: [
		{
			id: 'shop',
			options: {},
			instances: [],
			tables: [
				table('orders', [
					{
						fromField: 'customer',
						toSchema: 'shop',
						toTable: 'customers',
						toField: '_id',
					},
				]),
				table('customers'),
			],
		},
	],
}

const ANSWERS = new Map<string, JsonValue>([
	['/api/database/schemas', SCHEMAS],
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

async function openDiagram() {
	const canvas = diagramCanvas()
	const page = browserMount(
		SchemaDiagram,
		connectionsBackend(connectionsState(OWN), {
			others: ({ url }) => ANSWERS.get(url) ?? {},
		}),
		{},
		{ components: { DmsFlowCanvas: canvas.component } },
	)
	await page.shown
	await vi.waitFor(() => expect(canvas.flow().nodes.value).toHaveLength(3))
	expect(page.errors).toEqual([])

	let draws = 0
	watch(canvas.flow().edges, () => draws++, { flush: 'sync' })
	return {
		async drawsOfDrop(held: string, x: number, others: string[] = []) {
			draws = 0
			canvas.drag(held, x, others)
			await nextTick()
			return draws
		},
		arrowSides: () =>
			canvas
				.flow()
				.edges.value.map(({ sourceHandle, targetHandle }) =>
					[sourceHandle, targetHandle].map((id) => id?.split('::')[1]),
				),
		litArrows: () =>
			canvas.flow().edges.value.filter(({ data }) => data.active).length,
	}
}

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
})

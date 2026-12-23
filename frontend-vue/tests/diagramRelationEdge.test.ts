import { describe, expect, it } from 'vitest'
import { Position } from '@vue-flow/core'
import type { SchemaSummary } from '../app/build/composables/useDatabaseSchemas'
import {
	buildGraph,
	EDGE_ACTIVE_COLOR,
	EDGE_COLOR,
	tableNodeId,
	type EdgeEnds,
	type GraphInput,
} from '../app/build/diagram/graph'
import { relationCurve } from '../app/build/diagram/curve'
import { relationEdges } from '../app/build/diagram/graphModel'
import DiagramRelationEdge from '../app/components/DiagramRelationEdge.vue'
import DiagramTableNode from '../app/components/DiagramTableNode.vue'
import { serverRender } from './fixtures/serverRender'

function table(name: string, to?: string): SchemaSummary['tables'][number] {
	return {
		name,
		fields: { _id: { kind: 'string' }, ref: { kind: 'string' } },
		indexes: {},
		relations: to
			? [
					{
						fromField: 'ref',
						toSchema: 's',
						toTable: to,
						toField: '_id',
						many: to === 'a',
					},
				]
			: [],
	}
}

const SCHEMA: SchemaSummary = {
	id: 's',
	options: {},
	stats: { tableCount: 3, elementCount: 0, instanceCount: 0 },
	instances: [],
	tables: [table('a'), table('b', 'a'), table('c', 'b')],
}

function graphFor(
	selectedId: string | null,
	{ positions = {}, ...options }: Partial<GraphInput> = {},
) {
	const input: GraphInput = {
		schema: SCHEMA,
		positions,
		notes: [],
		selectedId,
		focusIds: null,
		noteHandlers: {
			onTextChange: () => undefined,
			onDelete: () => undefined,
			onEditEnd: () => undefined,
		},
		onOpenSchema: () => undefined,
		routing: new Map(),
		...options,
	}
	return buildGraph(input)
}

function edgesFor(selectedId: string | null) {
	return graphFor(selectedId).edges
}

async function pathStyle(data: EdgeEnds): Promise<string> {
	const props = {
		id: 'e',
		sourceX: 0,
		sourceY: 0,
		targetX: 200,
		targetY: 80,
		sourcePosition: Position.Right,
		targetPosition: Position.Left,
		data: { ...data },
	}
	const { html } = await serverRender(DiagramRelationEdge, props)
	return /<path[^>]*class="vue-flow__edge-path"[^>]*>/.exec(html)?.[0] ?? html
}

describe('relation edges are drawn one way', () => {
	it('draws every edge as a 1px border-colour line, never animated, whatever its cardinality', async () => {
		for (const edge of edgesFor(null)) {
			expect(edge.animated).toBe(false)
			expect(edge.markerEnd.color).toBe(EDGE_COLOR)
			const style = await pathStyle(edge.data)
			expect(style).toContain(`stroke:${EDGE_COLOR}`)
			expect(style).toContain('stroke-width:1')
		}
	})

	it('lights, in primary and still 1px, only the edges of the table a click selects', async () => {
		const edges = edgesFor(tableNodeId('s', 'a'))
		const lit = edges.filter((edge) => edge.data.active)
		expect(lit.map((edge) => edge.source)).toEqual([tableNodeId('s', 'b')])
		for (const edge of edges) {
			const active = edge.data.active
			expect(edge.markerEnd.color).toBe(active ? EDGE_ACTIVE_COLOR : EDGE_COLOR)
			const style = await pathStyle(edge.data)
			expect(style).toContain(
				`stroke:${active ? EDGE_ACTIVE_COLOR : EDGE_COLOR}`,
			)
			expect(style).toContain('stroke-width:1')
		}
	})

	it('has no hover state: the stylesheet of the edge never names :hover', async () => {
		const { default: source } =
			await import('../app/components/DiagramRelationEdge.vue?raw')
		expect(source).not.toContain(':hover')
	})
})

describe('the arrows of a schema too large to draw whole', () => {
	it('start and end on points a table has both when it is drawn and when it is left out', async () => {
		const { nodes, edges } = graphFor(null, { isOffScreen: () => true })
		expect(edges).toHaveLength(2)
		for (const edge of edges) {
			const ends = [
				{ type: 'source', nodeId: edge.source, handle: edge.sourceHandle },
				{ type: 'target', nodeId: edge.target, handle: edge.targetHandle },
			] as const
			for (const { type, nodeId, handle } of ends) {
				const node = nodes.find(({ id }) => id === nodeId)
				const leftOut = node?.handleBounds?.[type]?.map(({ id }) => id)
				expect(leftOut).toContain(handle)
				const { html } = await serverRender(DiagramTableNode, {
					data: { ...node?.data },
				})
				expect(html).toContain(`data-handleid="${handle}"`)
			}
		}
	})

	it('keep the points computed for a table, whatever the canvas measures on it', () => {
		const isOffScreen = () => true
		const computed = graphFor(null, { isOffScreen }).nodes[0]?.handleBounds
		const expected = structuredClone(computed)
		if (computed) computed.source = []
		expect(graphFor(null, { isOffScreen }).nodes[0]?.handleBounds).toEqual(
			expected,
		)
	})

	it('stay the same object until their sides or their light change', () => {
		const known: Partial<GraphInput> = {
			routing: new Map(),
			relations: relationEdges(SCHEMA),
		}
		const at = (x: number, selectedId: string | null = null) =>
			graphFor(selectedId, {
				...known,
				positions: { a: { x, y: 0 }, b: { x: 0, y: 0 }, c: { x: 0, y: 400 } },
			}).edges
		const [toA, toB] = at(600)
		expect(at(700)).toEqual([toA, toB])
		expect(at(700)[0]).toBe(toA)
		expect(at(-600)[0]).not.toBe(toA)
		expect(at(-600)[1]).toBe(toB)
		expect(at(-600, tableNodeId('s', 'a'))[0]?.data.active).toBe(true)
		expect(at(-600, tableNodeId('s', 'a'))[1]).toBe(toB)
	})

	it('are placed by their whole curve, which bows out past both of its tables', () => {
		const { bounds, labelX, labelY } = relationCurve(
			{ x: 0, y: 0, position: Position.Right },
			{ x: 0, y: 1000, position: Position.Right },
		)
		expect(labelX).toBeGreaterThan(200)
		expect(bounds.x + bounds.width).toBeGreaterThanOrEqual(labelX)
		expect(bounds.x).toBeLessThanOrEqual(0)
		expect(labelY).toBe(500)
		expect(bounds).toMatchObject({ y: 0, height: 1000 })
	})
})

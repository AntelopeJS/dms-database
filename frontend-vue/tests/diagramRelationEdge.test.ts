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
import DiagramRelationEdge from '../app/components/DiagramRelationEdge.vue'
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

function edgesFor(selectedId: string | null) {
	const input: GraphInput = {
		schema: SCHEMA,
		positions: {},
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
	}
	return buildGraph(input).edges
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

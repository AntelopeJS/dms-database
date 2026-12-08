import { describe, expect, it } from 'vitest'
import type { SchemaSummary } from '../app/build/composables/useDatabaseSchemas'
import {
	buildGraph,
	type GraphInput,
	tableNodeId,
} from '../app/build/diagram/graph'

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
						many: false,
					},
				]
			: [],
	}
}

const SCHEMA: SchemaSummary = {
	id: 's',
	options: {},
	stats: { tableCount: 4, elementCount: 0, instanceCount: 0 },
	instances: [],
	tables: [table('a'), table('b', 'a'), table('c', 'b'), table('d')],
}

function dimmedEdges(selectedId: string | null): Record<string, boolean> {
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
	return Object.fromEntries(
		buildGraph(input).edges.map((edge) => [edge.source, edge.data.dimmed]),
	)
}

describe('diagram edges fade with the selection', () => {
	it('dims only the relations not attached to the selected table', () => {
		expect(dimmedEdges(tableNodeId('s', 'a'))).toEqual({
			[tableNodeId('s', 'b')]: false,
			[tableNodeId('s', 'c')]: true,
		})
	})

	it('dims nothing once the selection clears', () => {
		expect(Object.values(dimmedEdges(null))).toEqual([false, false])
	})
})

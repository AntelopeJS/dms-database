import { describe, expect, it } from 'vitest'
import { serverRender, type MountValue } from './fixtures/serverRender'
import DiagramTableNode from '../app/components/DiagramTableNode.vue'
import type { TableNodeData } from '../app/build/diagram/graph'

function node(badges?: string[]): TableNodeData {
	return {
		schemaId: 'fleet',
		tableName: 'orders',
		table: {
			name: 'orders',
			fields: { id: { kind: 'string' } },
			indexes: {},
			relations: [],
			badges,
		},
		highlighted: [],
		dimmed: false,
		selected: false,
		columns: ['id'],
		hiddenCount: 0,
		foldable: false,
		expanded: false,
		onToggleColumns: () => undefined,
	}
}

function asProp(data: TableNodeData): MountValue {
	// SAFETY: the render fixture passes the object through as the component's `data` prop without reading it.
	return data as never
}

describe('diagram table node badges', () => {
	it('draws each table label in the header, which a node that only names the table never shows', async () => {
		const page = await serverRender(
			DiagramTableNode,
			{ data: asProp(node(['Tenant', 'Audited'])) },
			{ respond: () => null },
		)
		expect(page.html.match(/data-table-badge/g)).toHaveLength(2)
		expect(page.html).toContain('Tenant')
		expect(page.html).toContain('Audited')
	})

	it('draws no label for a table without one', async () => {
		const page = await serverRender(
			DiagramTableNode,
			{ data: asProp(node()) },
			{ respond: () => null },
		)
		expect(page.html).not.toContain('data-table-badge')
	})
})
